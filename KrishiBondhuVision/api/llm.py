"""OpenAI-compatible providers shared by the REST API and Gradio Space."""
from __future__ import annotations

import json
import logging
import math
import os
import re
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from http.client import HTTPException
from threading import Lock
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None  # Never forward a provider's bearer credential to another URL.


_open = build_opener(_NoRedirect).open
_log = logging.getLogger(__name__)
_PROVIDER_ERRORS = (HTTPError, URLError, HTTPException, OSError, ValueError, KeyError, IndexError, TypeError)
UNAVAILABLE = "AI service is temporarily unavailable. Please try again shortly."
_REASONING_TAGS = ("<think>", "</think>", "<analysis>", "</analysis>")
_REASONING_TAG = re.compile("|".join(map(re.escape, _REASONING_TAGS)), re.IGNORECASE)


def unavailable_message(lang="en"):
    return ("এআই পরামর্শদাতা এই মুহূর্তে অনুপলব্ধ। একটু পরে আবার চেষ্টা করুন।"
            if lang == "bn" else UNAVAILABLE)


def _answer_chunks(chunks):
    """Hide tagged reasoning even when a provider splits tags across tokens."""
    pending = ""
    depth = 0
    for chunk in chunks:
        pending += chunk
        while pending:
            match = _REASONING_TAG.search(pending)
            if match:
                if not depth and match.start():
                    yield pending[:match.start()]
                depth = max(0, depth - 1) if match.group().startswith("</") else depth + 1
                pending = pending[match.end():]
                continue
            # Keep only a possible partial tag until the next provider token.
            keep = next((size for size in range(min(len(pending), 10), 0, -1)
                         if any(tag.startswith(pending[-size:].lower()) for tag in _REASONING_TAGS)), 0)
            text = pending[:-keep] if keep else pending
            if not depth and text:
                yield text
            pending = pending[-keep:] if keep else ""
            break
    if depth:
        raise ValueError("Incomplete provider reasoning block")
    if pending and not any(tag.startswith(pending.lower()) for tag in _REASONING_TAGS):
        yield pending


@dataclass(frozen=True)
class Provider:
    name: str
    url: str
    model: str
    api_key: str = field(default="", repr=False)
    hosted: bool = True


def _hosted(value: str, url: str) -> bool:
    value = value.strip().lower()
    if value == "auto":
        return urlsplit(url).hostname not in {"localhost", "127.0.0.1", "::1"}
    if value not in {"true", "false", "1", "0", "yes", "no"}:
        raise ValueError("Provider HOSTED must be auto, true or false")
    return value in {"true", "1", "yes"}


class LLMRouter:
    def __init__(self, providers, strategy="round_robin", timeout=30.0, cooldown=60.0):
        self.providers = tuple(providers)
        if not self.providers:
            raise ValueError("No LLM providers configured")
        if strategy not in {"round_robin", "failover"}:
            raise ValueError("ADVISE_STRATEGY must be round_robin or failover")
        if not all(math.isfinite(n) and n > 0 for n in (timeout, cooldown)):
            raise ValueError("LLM timeout and cooldown must be positive finite seconds")
        self.strategy = strategy
        self.timeout = timeout
        self.cooldown = cooldown
        self._lock = Lock()
        self._cursor = 0
        # ponytail: state is per process; use shared state if deploying many workers.
        self._unavailable_until = {}

    @classmethod
    def from_env(cls, *, default_url, default_model):
        providers = []
        names = os.environ.get("ADVISE_PROVIDERS", "primary").lower().split(",")
        seen = set()
        for name in (n.strip() for n in names):
            if not re.fullmatch(r"[a-z][a-z0-9_]*", name) or name in seen:
                raise ValueError("ADVISE_PROVIDERS must contain unique provider names")
            seen.add(name)
            prefix = "ADVISE" if name == "primary" else f"ADVISE_{name.upper()}"
            url = os.environ.get(f"{prefix}_URL", default_url if name == "primary" else "").strip().rstrip("/")
            model = os.environ.get(f"{prefix}_MODEL", default_model if name == "primary" else "").strip()
            key = os.environ.get(f"{prefix}_API_KEY", "").strip()
            if not url or not model:
                _log.warning("Skipping incomplete LLM provider %s: URL and MODEL required", name)
                continue
            endpoint = urlsplit(url)
            if (endpoint.scheme not in {"http", "https"} or not endpoint.hostname
                    or endpoint.username or endpoint.password or endpoint.query or endpoint.fragment):
                raise ValueError(f"Invalid base URL for LLM provider {name}")
            hosted = _hosted(os.environ.get(f"{prefix}_HOSTED", "auto"), url)
            if name != "primary" and hosted and not key:
                _log.warning("Skipping incomplete LLM provider %s: API_KEY required", name)
                continue
            providers.append(Provider(name, url, model, key, hosted))
        return cls(providers, strategy=os.environ.get("ADVISE_STRATEGY", "round_robin").strip().lower(),
                   timeout=float(os.environ.get("ADVISE_TIMEOUT_SECONDS", "30")),
                   cooldown=float(os.environ.get("ADVISE_COOLDOWN_SECONDS", "60")))

    def _candidates(self):
        with self._lock:
            now = time.monotonic()
            count = len(self.providers)
            start = self._cursor if self.strategy == "round_robin" else 0
            ready = [self.providers[(start + i) % count] for i in range(count)
                     if self._unavailable_until.get(self.providers[(start + i) % count].name, 0) <= now]
            if ready and self.strategy == "round_robin":
                self._cursor = (self.providers.index(ready[0]) + 1) % count
            return ready

    def _available(self, provider):
        with self._lock:
            return self._unavailable_until.get(provider.name, 0) <= time.monotonic()

    def _failed(self, provider, error):
        delay = self.cooldown
        category = type(error).__name__
        if isinstance(error, HTTPError):
            category = f"HTTP {error.code}"
            retry = error.headers.get("Retry-After", "") if error.headers else ""
            try:
                seconds = float(retry)
            except ValueError:
                try:
                    when = parsedate_to_datetime(retry)
                    seconds = (when - datetime.now(timezone.utc)).total_seconds()
                except (ValueError, TypeError, OverflowError):
                    seconds = 0
            if math.isfinite(seconds):
                delay = max(delay, seconds)
            error.close()
        with self._lock:
            self._unavailable_until[provider.name] = max(
                self._unavailable_until.get(provider.name, 0), time.monotonic() + delay)
        # Exception messages and response bodies may contain credentials or farmer data.
        _log.warning("LLM provider %s failed (%s); cooling down for %.0fs", provider.name, category, delay)

    def _request(self, provider, messages, temperature, max_tokens, stream=False):
        body = {"model": provider.model, "messages": messages,
                "temperature": temperature, "max_tokens": max_tokens}
        if stream:
            body["stream"] = True
        if not provider.hosted:
            body["messages"] = messages + [{"role": "assistant", "content": " response" if stream else "</think>"}]
            body["continue_assistant_turn"] = True
        headers = {"Content-Type": "application/json", "User-Agent": "KrishiBondhu/1.0"}
        if provider.api_key:
            headers["Authorization"] = f"Bearer {provider.api_key}"
        return Request(f"{provider.url}/chat/completions", data=json.dumps(body).encode(), headers=headers)

    def complete(self, messages, temperature=0.3, max_tokens=1024, validate=None):
        for provider in self._candidates():
            if not self._available(provider):
                continue
            try:
                req = self._request(provider, messages, temperature, max_tokens)
                with _open(req, timeout=self.timeout) as response:
                    data = json.loads(response.read())
                choice = data["choices"][0]
                content = choice["message"]["content"]
                if not isinstance(content, str):
                    raise ValueError("Empty provider reply")
                content = "".join(_answer_chunks([content])).strip()
                if not content or choice.get("finish_reason") == "length":
                    raise ValueError("Empty or truncated provider reply")
                if validate:
                    validate(content)
                choice["message"]["content"] = content
                return data
            except _PROVIDER_ERRORS as error:
                self._failed(provider, error)
        raise RuntimeError(UNAVAILABLE) from None

    def stream(self, messages, temperature=0.7, max_tokens=2048):
        """Retry before visible content only, so two providers never compose one reply."""
        for provider in self._candidates():
            if not self._available(provider):
                continue
            emitted = False
            prefix = ""
            try:
                req = self._request(provider, messages, temperature, max_tokens, stream=True)
                with _open(req, timeout=self.timeout) as response:
                    finished = False
                    def contents():
                        nonlocal finished
                        for line in response:
                            if not line.startswith(b"data:"):
                                continue
                            payload = line[5:].strip()
                            if payload == b"[DONE]":
                                finished = True
                                break
                            event = json.loads(payload)
                            if not isinstance(event, dict) or "error" in event:
                                raise ValueError("Provider stream error")
                            choices = event.get("choices") or []
                            if not choices:
                                continue  # Usage-only event or heartbeat.
                            choice = choices[0]
                            if not isinstance(choice, dict):
                                raise ValueError("Invalid provider stream choice")
                            delta = choice.get("delta") or {}
                            if not isinstance(delta, dict):
                                raise ValueError("Invalid provider stream delta")
                            content = delta.get("content")
                            if content is not None and not isinstance(content, str):
                                raise ValueError("Invalid provider stream content")
                            if content:
                                yield content
                            if choice.get("finish_reason") == "length":
                                raise ValueError("Truncated provider stream")
                            if choice.get("finish_reason") is not None:
                                finished = True
                                break
                    for content in _answer_chunks(contents()):
                        if not emitted:
                            prefix += content
                            if not prefix.strip():
                                continue
                            content = prefix.lstrip()
                        emitted = True
                        yield content
                    if not emitted or not finished:
                        raise ValueError("Empty or interrupted provider stream")
                return
            except _PROVIDER_ERRORS as error:
                self._failed(provider, error)
                if emitted:
                    raise RuntimeError(UNAVAILABLE) from None
        raise RuntimeError(UNAVAILABLE) from None

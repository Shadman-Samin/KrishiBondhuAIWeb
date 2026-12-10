"""Call live LLM APIs with synthetic prompts; never print keys or generated advice."""
import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import sys
import time

from dotenv import load_dotenv

VISION = Path(__file__).resolve().parents[1] / "KrishiBondhuVision"
sys.path.insert(0, str(VISION))
from api.llm import LLMRouter


def validate_reply(text, *, bengali=False):
    if not text.strip() or re.search(r"</?think>|</?analysis>", text, re.IGNORECASE):
        raise ValueError("Empty reply or visible reasoning")
    bangla_letters = len(re.findall(r"[\u0980-\u09ff]", text))
    if (bengali and bangla_letters < 10) or (not bengali and bangla_letters):
        raise ValueError("Unexpected reply language")
    if not bengali and not re.search(r"[A-Za-z]{3,}", text):
        raise ValueError("English reply required")


def validate_advice(text):
    advice = json.loads(text)
    if not isinstance(advice, dict) or set(advice) != {"en", "bn"}:
        raise ValueError("Exactly en and bn required")
    for lang in ("en", "bn"):
        if not isinstance(advice[lang], str):
            raise ValueError("Advice values must be strings")
        validate_reply(advice[lang], bengali=lang == "bn")


def verify(provider, configured):
    router = LLMRouter([provider], timeout=configured.timeout, cooldown=configured.cooldown)
    instruction = (
        "You are KrishiBondhu AI, a friendly agricultural assistant. Give two short sentences "
        "under 45 words about helping a vegetable garden drain after rain. "
        "Do not give pesticide names or doses. Return only the final answer. "
    )
    tests = []
    for name, bengali, stream in (("english", False, False), ("bengali", True, False),
                                  ("bilingual_json", False, False), ("bengali_stream", True, True)):
        advice = name == "bilingual_json"
        system = instruction + ("Return only a JSON object with exactly en and bn string values, "
                                "in English and Bengali respectively; no markdown fences." if advice
                                else "Reply only in Bengali script." if bengali else "Reply in English.")
        messages = [{"role": "system", "content": system},
                    {"role": "user", "content": "What should the gardener do?"}]
        started = time.monotonic()
        result = {"name": name, "max_tokens": 1024 if advice else 2048,
                  "temperature": 0.3 if advice else 0.7, "stream": stream}
        try:
            if stream:
                text = "".join(router.stream(messages, temperature=0.7, max_tokens=2048))
            else:
                reply = router.complete(messages, temperature=result["temperature"],
                                        max_tokens=result["max_tokens"],
                                        validate=validate_advice if advice else None)
                choice = reply["choices"][0]
                if choice.get("finish_reason") == "length":
                    raise ValueError("Truncated reply")
                text = choice["message"]["content"]
            if not advice:
                validate_reply(text, bengali=bengali)
            result["passed"] = True
        except Exception as error:
            result.update(passed=False, error_class=type(error).__name__)
        result["seconds"] = round(time.monotonic() - started, 3)
        tests.append(result)
        status = "PASS" if result["passed"] else "FAIL " + result["error_class"]
        print(f"{provider.name} {provider.model} {name}: {status} ({result['seconds']:.3f}s)", flush=True)
        if not result["passed"]:
            break
    return {"provider": provider.name, "model": provider.model,
            "passed": len(tests) == 4 and all(test["passed"] for test in tests), "tests": tests}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--env-file", type=Path, default=VISION / ".env",
                        help="Backend env file; existing process variables take precedence")
    parser.add_argument("--provider", action="append", help="Provider name to check; repeat to select several")
    parser.add_argument("--output", type=Path, help="Write sanitized JSON verification results")
    args = parser.parse_args()
    report = {"checked_at": datetime.now(timezone.utc).isoformat(), "providers": []}
    try:
        load_dotenv(args.env_file)
        configured = LLMRouter.from_env(default_url="http://127.0.0.1:1234/v1",
                                        default_model="qwen3.5-4b-uncensored-hauhaucs-aggressive")
        selected = set(args.provider or os.environ.get("ADVISE_PROVIDERS", "primary").lower().split(","))
        selected = {name.strip() for name in selected}
        providers = [provider for provider in configured.providers if provider.name in selected]
        if {provider.name for provider in providers} != selected:
            raise ValueError("Unknown or incomplete provider selection")
        print("Calling live APIs with synthetic prompts; up to four requests per provider.", flush=True)
        report["providers"] = [verify(provider, configured) for provider in providers]
        report["passed"] = all(provider["passed"] for provider in report["providers"])
    except Exception as error:
        report.update(passed=False, error_class=type(error).__name__)
        print("Configuration failed: " + report["error_class"], file=sys.stderr)
    if args.output:
        try:
            args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        except OSError as error:
            print("Report write failed: " + type(error).__name__, file=sys.stderr)
            return 1
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())

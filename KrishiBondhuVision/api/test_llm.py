"""Provider routing and failure recovery, without credentials or network calls."""
import io
import json
import unittest
from contextlib import ExitStack
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime
from http.client import IncompleteRead
from unittest.mock import patch
from urllib.error import HTTPError, URLError

from . import llm


MESSAGES = [{"role": "user", "content": "How should I care for this crop?"}]
PRIMARY = llm.Provider("primary", "https://primary.test/v1", "model-a", "primary-secret")
BACKUP = llm.Provider("backup", "https://backup.test/v1", "model-b", "backup-secret")


def reply(content="healthy", *, finish=None):
    return io.BytesIO(json.dumps({"choices": [{"message": {"content": content}, "finish_reason": finish}]}).encode())


def chunk(content=None, *, reasoning=None, finish=None):
    delta = {}
    if content is not None:
        delta["content"] = content
    if reasoning is not None:
        delta["reasoning"] = reasoning
    return {"choices": [{"delta": delta, "finish_reason": finish}]}


def stream(*events):
    return io.BytesIO(b"".join(
        b"data: " + (event.encode() if isinstance(event, str) else json.dumps(event).encode()) + b"\n\n"
        for event in events
    ))


def http_error(status, retry_after=None):
    headers = {} if retry_after is None else {"Retry-After": retry_after}
    return HTTPError(PRIMARY.url, status, "upstream-secret", headers, io.BytesIO(b"private body"))


class InterruptedResponse(io.BytesIO):
    """A socket can fail after the headers, before or after visible content."""

    def read(self, *args):
        raise IncompleteRead(b"", 20)

    def __next__(self):
        line = self.readline()
        if line:
            return line
        raise IncompleteRead(b"", 20)


class LLMRouterTests(unittest.TestCase):
    def setUp(self):
        patches = ExitStack()
        self.addCleanup(patches.close)
        self.clock = patches.enter_context(patch.object(llm.time, "monotonic", return_value=100.0))
        self.open = patches.enter_context(patch.object(llm, "_open"))
        self.log = patches.enter_context(patch.object(llm, "_log"))

    def router(self, **kwargs):
        return llm.LLMRouter([PRIMARY, BACKUP], **kwargs)

    def called_providers(self):
        return [call.args[0].full_url.split("/")[2] for call in self.open.call_args_list]

    def test_healthy_requests_rotate_or_keep_primary(self):
        for strategy, expected in (
            ("round_robin", ["primary.test", "backup.test"] * 2),
            ("failover", ["primary.test"] * 4),
        ):
            with self.subTest(strategy=strategy):
                self.open.reset_mock()
                self.open.side_effect = lambda *args, **kwargs: reply()
                router = self.router(strategy=strategy)
                for _ in range(4):
                    self.assertEqual(router.complete(MESSAGES)["choices"][0]["message"]["content"], "healthy")
                self.assertEqual(self.called_providers(), expected)

    def test_auth_quota_server_and_transport_errors_try_backup(self):
        for error in (
            http_error(401), http_error(403), http_error(429), http_error(500),
            http_error(502), http_error(503), URLError("private transport detail"),
            TimeoutError("private timeout detail"),
        ):
            with self.subTest(error=type(error).__name__, status=getattr(error, "code", None)):
                self.open.reset_mock()
                self.open.side_effect = [error, reply("backup works")]
                data = self.router().complete(MESSAGES)
                self.assertEqual(data["choices"][0]["message"]["content"], "backup works")
                self.assertEqual(self.called_providers(), ["primary.test", "backup.test"])

    def test_retry_after_seconds_skips_until_recovery_without_waiting(self):
        router = self.router(strategy="failover", cooldown=10)
        self.open.side_effect = [http_error(429, "120"), reply(), reply(), reply("recovered")]
        router.complete(MESSAGES)
        self.clock.return_value = 219.0
        router.complete(MESSAGES)
        self.clock.return_value = 220.0
        data = router.complete(MESSAGES)
        self.assertEqual(data["choices"][0]["message"]["content"], "recovered")
        self.assertEqual(self.called_providers(), ["primary.test", "backup.test", "backup.test", "primary.test"])

    def test_retry_after_http_date_uses_wall_time_for_delay(self):
        now = datetime(2026, 12, 10, tzinfo=timezone.utc)
        retry = format_datetime(now + timedelta(seconds=120), usegmt=True)
        router = self.router(strategy="failover", cooldown=10)
        self.open.side_effect = [http_error(429, retry), reply(), reply(), reply()]
        with patch.object(llm, "datetime") as wall_clock:
            wall_clock.now.return_value = now
            router.complete(MESSAGES)
        self.clock.return_value = 219.0
        router.complete(MESSAGES)
        self.clock.return_value = 220.0
        router.complete(MESSAGES)
        self.assertEqual(self.called_providers(), ["primary.test", "backup.test", "backup.test", "primary.test"])

    def test_malformed_empty_or_wrong_content_tries_backup(self):
        bodies = [b"not json", b"null", b"{}", b'{"choices":[]}',
                  b'{"error":{"message":"private upstream detail"}}']
        bodies += [json.dumps({"choices": [{"message": {"content": content}}]}).encode()
                   for content in (None, "", "  ", [], {})]
        for body in bodies:
            with self.subTest(body=body):
                self.open.reset_mock()
                self.open.side_effect = [io.BytesIO(body), reply("valid backup")]
                data = self.router().complete(MESSAGES)
                self.assertEqual(data["choices"][0]["message"]["content"], "valid backup")
                self.assertEqual(self.called_providers(), ["primary.test", "backup.test"])

    def test_advice_validator_rejects_missing_or_invalid_bilingual_fields(self):
        def validate(content):
            data = json.loads(content)
            if not isinstance(data, dict) or not all(isinstance(data.get(lang), str) and data[lang].strip()
                                                    for lang in ("en", "bn")):
                raise ValueError("Missing bilingual advice")

        for invalid in ("not json", "[]", '{"en":"only English"}', '{"en":"x","bn":null}'):
            with self.subTest(invalid=invalid):
                self.open.side_effect = [reply(invalid), reply('{"en":"Carefully monitor.","bn":"পর্যবেক্ষণ করুন।"}')]
                data = self.router().complete(MESSAGES, validate=validate)
                self.assertIn("পর্যবেক্ষণ", json.loads(data["choices"][0]["message"]["content"])["bn"])

    def test_completion_removes_reasoning_before_validating_and_returning_answer(self):
        content = '<THINK>private <analysis>nested</analysis> thoughts</THINK>\n{"en":"Inspect leaves.","bn":"পাতা দেখুন।"}'
        self.open.return_value = reply(content)
        validated = []
        result = self.router().complete(MESSAGES, validate=lambda text: validated.append(json.loads(text)))
        answer = result["choices"][0]["message"]["content"]
        self.assertEqual(json.loads(answer), validated[0])
        self.assertNotIn("private", answer)
        self.assertIn("পাতা দেখুন", answer)

    def test_reasoning_only_incomplete_or_truncated_completion_tries_backup(self):
        for content, finish in (("<think>private</think>", "stop"), ("<analysis>unfinished", "stop"),
                                ("A cut off answer", "length")):
            with self.subTest(content=content, finish=finish):
                self.open.reset_mock()
                self.open.side_effect = [reply(content, finish=finish), reply("Complete answer")]
                result = self.router().complete(MESSAGES)
                self.assertEqual(result["choices"][0]["message"]["content"], "Complete answer")
                self.assertEqual(self.called_providers(), ["primary.test", "backup.test"])

    def test_all_failures_are_sanitized_and_cooldown_prevents_new_requests(self):
        router = self.router()
        self.open.side_effect = [http_error(401), URLError("backup-secret farmer private data")]
        with self.assertRaisesRegex(RuntimeError, "^" + llm.UNAVAILABLE.replace(".", r"\.") + "$") as raised:
            router.complete(MESSAGES)
        diagnostics = str(raised.exception) + str(self.log.warning.call_args_list) + repr(router.providers)
        for sensitive in ("primary-secret", "backup-secret", "upstream-secret", "farmer private data", "private body"):
            self.assertNotIn(sensitive, diagnostics)
        self.open.reset_mock()
        with self.assertRaisesRegex(RuntimeError, "temporarily unavailable"):
            router.complete(MESSAGES)
        self.open.assert_not_called()

    def test_request_bodies_and_credentials_belong_to_selected_provider(self):
        local = llm.Provider("primary", "http://127.0.0.1:1234/v1", "local-model", hosted=False)
        router = llm.LLMRouter([local, BACKUP])
        original = json.loads(json.dumps(MESSAGES))
        self.open.side_effect = [TimeoutError(), reply()]
        router.complete(MESSAGES, temperature=0.4, max_tokens=123)
        first, second = [call.args[0] for call in self.open.call_args_list]
        local_body, hosted_body = json.loads(first.data), json.loads(second.data)
        self.assertEqual(local_body["messages"][-1], {"role": "assistant", "content": "</think>"})
        self.assertTrue(local_body["continue_assistant_turn"])
        self.assertIsNone(first.get_header("Authorization"))
        self.assertEqual(hosted_body, {"model": "model-b", "messages": MESSAGES, "temperature": 0.4, "max_tokens": 123})
        self.assertEqual(second.get_header("Authorization"), "Bearer backup-secret")
        self.assertEqual(MESSAGES, original)
        self.open.reset_mock()
        self.open.side_effect = [http_error(503), reply()]
        self.router().complete(MESSAGES)
        self.assertEqual([call.args[0].get_header("Authorization") for call in self.open.call_args_list],
                         ["Bearer primary-secret", "Bearer backup-secret"])
        self.assertTrue(all(call.kwargs == {"timeout": 30.0} for call in self.open.call_args_list))

    def test_stream_retries_errors_before_visible_content(self):
        for events in (
            (), ("[DONE]",), (chunk(reasoning="private reasoning"), "[DONE]"),
            ({"error": {"code": 429, "message": "upstream-secret"}},),
            (chunk(reasoning="private reasoning"), {"error": {"message": "unavailable"}}),
            ("not-json",), (chunk(content=[]),),
        ):
            with self.subTest(events=events):
                self.open.reset_mock()
                self.open.side_effect = [stream(*events), stream(chunk("backup"), "[DONE]")]
                self.assertEqual(list(self.router().stream(MESSAGES)), ["backup"])
                self.assertEqual(self.called_providers(), ["primary.test", "backup.test"])

    def test_stream_http_failure_tries_backup_with_independent_request_body(self):
        local = llm.Provider("primary", "http://127.0.0.1:1234/v1", "local", hosted=False)
        self.open.side_effect = [http_error(429), stream(chunk("backup"), "[DONE]")]
        self.assertEqual(list(llm.LLMRouter([local, BACKUP]).stream(MESSAGES)), ["backup"])
        first, second = [json.loads(call.args[0].data) for call in self.open.call_args_list]
        self.assertEqual(first["messages"][-1], {"role": "assistant", "content": " response"})
        self.assertTrue(first["continue_assistant_turn"])
        self.assertEqual(second["messages"], MESSAGES)
        self.assertNotIn("continue_assistant_turn", second)
        self.assertTrue(first["stream"] and second["stream"])

    def test_healthy_stream_filters_reasoning_and_accepts_finish_without_done(self):
        self.open.return_value = stream(chunk(reasoning="private reasoning"), {"choices": []},
                                        chunk("Hello "), chunk("farmer"), chunk(finish="stop"))
        self.assertEqual(list(self.router().stream(MESSAGES)), ["Hello ", "farmer"])
        self.assertEqual(self.called_providers(), ["primary.test"])

    def test_stream_hides_reasoning_tags_split_at_any_token_boundary(self):
        tagged = "<think>private</think><analysis>more private</analysis>পাতা দেখুন।"
        for split in range(1, len(tagged)):
            with self.subTest(split=split):
                self.open.return_value = stream(chunk(tagged[:split]), chunk(tagged[split:]), "[DONE]")
                self.assertEqual("".join(self.router().stream(MESSAGES)), "পাতা দেখুন।")

    def test_stream_retries_whitespace_reasoning_only_and_truncation_before_answer(self):
        for events in ((chunk(" \n"), chunk("<think>private</think>"), "[DONE]"),
                       (chunk("<analysis>unfinished"), "[DONE]"), (chunk(finish="length"),)):
            with self.subTest(events=events):
                self.open.reset_mock()
                self.open.side_effect = [stream(*events), stream(chunk("Backup"), "[DONE]")]
                self.assertEqual(list(self.router().stream(MESSAGES)), ["Backup"])
                self.assertEqual(self.called_providers(), ["primary.test", "backup.test"])

    def test_stream_truncation_or_unclosed_reasoning_after_answer_reports_interruption(self):
        for ending in ((chunk(finish="length"),), (chunk("<think>unfinished"), "[DONE]")):
            with self.subTest(ending=ending):
                self.open.reset_mock()
                self.open.side_effect = [stream(chunk("Inspect leaves."), *ending), stream(chunk("backup"), "[DONE]")]
                result = self.router().stream(MESSAGES)
                self.assertEqual(next(result), "Inspect leaves.")
                with self.assertRaisesRegex(RuntimeError, "temporarily unavailable"):
                    next(result)
                self.assertEqual(self.called_providers(), ["primary.test"])

    def test_finish_reason_returns_without_waiting_for_usage_done_or_socket_close(self):
        class TerminalResponse(io.BytesIO):
            read_after_finish = False

            def __iter__(self):
                for event in (chunk("Complete reply"), chunk(finish="stop")):
                    yield b"data: " + json.dumps(event).encode() + b"\n\n"
                self.read_after_finish = True
                yield b'data: {"choices":[],"usage":{"completion_tokens":2}}\n\n'
                raise TimeoutError("Provider kept its socket open")

        response = TerminalResponse()
        router = self.router()
        self.open.side_effect = [response, stream(chunk("backup"), "[DONE]")]
        self.assertEqual(list(router.stream(MESSAGES)), ["Complete reply"])
        self.assertFalse(response.read_after_finish)
        self.assertEqual(self.called_providers(), ["primary.test"])
        self.assertEqual(router._unavailable_until, {})
        self.log.warning.assert_not_called()

    def test_partial_stream_failure_or_abrupt_eof_never_mixes_providers(self):
        for ending in ((), ({"error": {"message": "upstream-secret"}},), ("not-json",)):
            with self.subTest(ending=ending):
                self.open.reset_mock()
                self.open.side_effect = [stream(chunk("partial"), *ending), stream(chunk("backup"), "[DONE]")]
                result = self.router().stream(MESSAGES)
                self.assertEqual(next(result), "partial")
                with self.assertRaisesRegex(RuntimeError, "temporarily unavailable"):
                    next(result)
                self.assertEqual(self.called_providers(), ["primary.test"])

    def test_malformed_stream_choices_or_delta_can_fail_over(self):
        for event in ({"choices": [None]}, {"choices": "invalid"}, {"choices": [{"delta": "invalid"}]}):
            with self.subTest(event=event):
                self.open.side_effect = [stream(event), stream(chunk("backup"), "[DONE]")]
                self.assertEqual(list(self.router().stream(MESSAGES)), ["backup"])

    def test_incomplete_http_reads_fail_over_before_visible_content(self):
        self.open.side_effect = [InterruptedResponse(), reply("backup")]
        self.assertEqual(self.router().complete(MESSAGES)["choices"][0]["message"]["content"], "backup")
        self.open.side_effect = [InterruptedResponse(), stream(chunk("backup"), "[DONE]")]
        self.assertEqual(list(self.router().stream(MESSAGES)), ["backup"])
        self.open.reset_mock()
        prefix = b"data: " + json.dumps(chunk("partial")).encode() + b"\n\n"
        self.open.side_effect = [InterruptedResponse(prefix), stream(chunk("backup"), "[DONE]")]
        result = self.router().stream(MESSAGES)
        self.assertEqual(next(result), "partial")
        with self.assertRaisesRegex(RuntimeError, "temporarily unavailable"):
            next(result)
        self.assertEqual(self.called_providers(), ["primary.test"])


class ProviderEnvironmentTests(unittest.TestCase):
    def from_env(self, env):
        with patch.dict(llm.os.environ, env, clear=True):
            return llm.LLMRouter.from_env(default_url="http://127.0.0.1:1234/v1", default_model="local")

    def test_defaults_preserve_single_local_provider(self):
        router = self.from_env({})
        self.assertEqual(router.providers, (llm.Provider("primary", "http://127.0.0.1:1234/v1", "local", hosted=False),))
        self.assertEqual((router.strategy, router.timeout, router.cooldown), ("round_robin", 30, 60))

    def test_existing_hosted_config_and_named_backup_have_separate_credentials(self):
        router = self.from_env({
            "ADVISE_PROVIDERS": "primary,gemini", "ADVISE_STRATEGY": "failover",
            "ADVISE_URL": "https://primary.test/v1/", "ADVISE_MODEL": "first", "ADVISE_API_KEY": "primary-secret",
            "ADVISE_GEMINI_URL": "https://backup.test/v1/", "ADVISE_GEMINI_MODEL": "second",
            "ADVISE_GEMINI_API_KEY": "backup-secret", "ADVISE_TIMEOUT_SECONDS": "12", "ADVISE_COOLDOWN_SECONDS": "90",
        })
        self.assertEqual([(p.url, p.model, p.api_key, p.hosted) for p in router.providers],
                         [(PRIMARY.url, "first", "primary-secret", True), (BACKUP.url, "second", "backup-secret", True)])
        self.assertEqual((router.strategy, router.timeout, router.cooldown), ("failover", 12, 90))

    def test_incomplete_backups_are_skipped_without_guessing_models_or_keys(self):
        for extras in ({}, {"ADVISE_BACKUP_URL": "https://backup.test/v1"},
                       {"ADVISE_BACKUP_URL": "https://backup.test/v1", "ADVISE_BACKUP_MODEL": "model"}):
            with self.subTest(extras=extras), patch.object(llm, "_log"):
                router = self.from_env({"ADVISE_PROVIDERS": "primary,backup", **extras})
                self.assertEqual([p.name for p in router.providers], ["primary"])
        with patch.object(llm, "_log"), self.assertRaisesRegex(ValueError, "No LLM providers"):
            self.from_env({"ADVISE_PROVIDERS": "backup"})

    def test_invalid_configuration_is_rejected(self):
        for env in (
            {"ADVISE_PROVIDERS": "primary,primary"}, {"ADVISE_PROVIDERS": "primary,"},
            {"ADVISE_PROVIDERS": "bad-name"}, {"ADVISE_URL": "https://user:secret@host/v1"},
            {"ADVISE_URL": "https://host/v1?api_key=secret"}, {"ADVISE_URL": "file:///private"},
            {"ADVISE_HOSTED": "maybe"}, {"ADVISE_STRATEGY": "random"},
            {"ADVISE_TIMEOUT_SECONDS": "0"}, {"ADVISE_COOLDOWN_SECONDS": "NaN"},
        ):
            with self.subTest(env=env), self.assertRaises(ValueError):
                self.from_env(env)


if __name__ == "__main__":
    unittest.main()

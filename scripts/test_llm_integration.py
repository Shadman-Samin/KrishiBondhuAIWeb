"""Offline provider fallback through the actual REST routes and Space call sites.

Run: KrishiBondhuVision/.venv/Scripts/python.exe scripts/test_llm_integration.py
"""
import ast
import io
import json
import os
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch
from urllib.error import HTTPError, URLError

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "KrishiBondhuVision"))

from fastapi.testclient import TestClient
from PIL import Image
from api.llm import LLMRouter, Provider

# Import without using a developer's live provider configuration.
with patch.dict(os.environ, {"ADVISE_PROVIDERS": "primary", "ADVISE_HOSTED": "true",
                             "ADVISE_URL": "https://primary.invalid/v1", "ADVISE_MODEL": "test",
                             "ADVISE_API_KEY": "test-primary"}):
    from api import server


def router():
    with patch.dict(os.environ, {
        "ADVISE_PROVIDERS": "primary,backup", "ADVISE_STRATEGY": "failover",
        "ADVISE_URL": "https://primary.invalid/v1", "ADVISE_MODEL": "test-primary",
        "ADVISE_API_KEY": "test-primary", "ADVISE_HOSTED": "true",
        "ADVISE_BACKUP_URL": "https://backup.invalid/v1", "ADVISE_BACKUP_MODEL": "test-backup",
        "ADVISE_BACKUP_API_KEY": "test-backup", "ADVISE_BACKUP_HOSTED": "true",
    }):
        return LLMRouter.from_env(default_url="", default_model="")


def completion(text):
    return io.BytesIO(json.dumps({"choices": [{"message": {"content": text}}]}).encode())


def stream(*events):
    return io.BytesIO(b"".join(
        b"data: " + (event.encode() if isinstance(event, str) else json.dumps(event).encode()) + b"\n\n"
        for event in events
    ))


def demo_functions(pool):
    """Load Space functions without starting Gradio or downloading vision weights."""
    path = ROOT / "space-demo/app.py"
    names = {"_llm", "_llm_stream", "_parse_advice", "_detect_and_advise", "chat"}
    tree = ast.parse(path.read_text(encoding="utf-8"))
    functions = [node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name in names]
    scope = {"json": json, "Image": Image, "_llm_router": pool, "KB": {}}
    exec(compile(ast.Module(body=functions, type_ignores=[]), str(path), "exec"), scope)
    return scope


class LLMIntegrationTests(unittest.TestCase):
    def setUp(self):
        self.pool = router()
        self.client = TestClient(server.app)
        self.addCleanup(self.client.close)
        self.messages = [{"role": "system", "content": "Keep farmer context."},
                         {"role": "user", "content": "How is my crop?"}]
        for stub in (patch.object(server, "_llm_router", self.pool),
                     patch.object(server, "_chat_messages", return_value=self.messages),
                     patch("api.rag.retrieve", return_value=[]),
                     patch("api.admin.check_rate_limit", return_value=None)):
            stub.start()
            self.addCleanup(stub.stop)

    def test_both_chat_contracts_fail_over_after_quota_error(self):
        for route, payload, result_key in (
            ("/chat", {"messages": self.messages}, "reply"),
            ("/assistant/chat", {"message": "How is my crop?", "locale": "bn"}, "text"),
        ):
            with self.subTest(route=route), patch.object(server, "_llm_router", router()), patch(
                "api.llm._open", side_effect=[
                    HTTPError("https://primary.invalid", 429, "quota", {}, io.BytesIO()),
                    completion("আক্রান্ত পাতা পরীক্ষা করুন।"),
                ],
            ) as transport:
                response = self.client.post(route, json=payload)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()[result_key], "আক্রান্ত পাতা পরীক্ষা করুন।")
                self.assertEqual(transport.call_count, 2)
                self.assertEqual(json.loads(transport.call_args.args[0].data)["messages"], self.messages)

    def test_scan_advice_retries_malformed_or_incomplete_bilingual_json(self):
        good = {"en": "Inspect affected leaves.", "bn": "আক্রান্ত পাতা পরীক্ষা করুন।"}
        for bad in ("not JSON", '{"en":"English only"}', '{"en":null,"bn":"বাংলা"}'):
            with self.subTest(bad=bad), patch.object(server, "_llm_router", router()), patch(
                "api.llm._open", side_effect=[completion(bad), completion(json.dumps(good))],
            ) as transport:
                response = self.client.post("/advise", json={"top": {"class": "rice blast", "conf": 0.8}})
                self.assertEqual(response.json(), {"advice": good})
                self.assertEqual(transport.call_count, 2)

    def test_stream_fails_over_and_exposes_only_content_with_one_done(self):
        with patch("api.llm._open", side_effect=[
            HTTPError("https://primary.invalid", 503, "offline", {}, io.BytesIO()),
            stream({"choices": [{"delta": {"reasoning": "private"}}]},
                   {"choices": [{"delta": {"content": "পাতা দেখুন"}}]}, "[DONE]"),
        ]) as transport:
            response = self.client.post("/chat/stream", json={"messages": self.messages})
        self.assertEqual(response.status_code, 200)
        self.assertIn("পাতা দেখুন", response.text)
        self.assertNotIn("private", response.text)
        self.assertNotIn("reasoning", response.text)
        self.assertEqual(response.text.count("data: [DONE]"), 1)
        self.assertTrue(response.text.endswith("data: [DONE]\n\n"))
        self.assertEqual(transport.call_count, 2)

    def test_stream_failure_preserves_partial_text_and_sanitizes_error(self):
        def interrupted(*args, **kwargs):
            yield "Inspect the leaf."
            raise RuntimeError("provider body contains secret-value")

        with patch.object(self.pool, "stream", interrupted):
            response = self.client.post("/chat/stream", json={"messages": self.messages})
        events = [line[6:] for line in response.text.splitlines() if line.startswith("data: ")]
        self.assertEqual(json.loads(events[0])["choices"][0]["delta"]["content"], "Inspect the leaf.")
        self.assertIn("temporarily unavailable", json.loads(events[1])["error"]["message"])
        self.assertEqual(events[2], "[DONE]")
        self.assertNotIn("secret-value", response.text)

    def test_agent_can_use_hosted_backup_when_local_service_is_stopped(self):
        from api.agent.loop import _node_advise

        local_pool = LLMRouter([
            Provider("primary", "http://127.0.0.1:1234/v1", "test-local", hosted=False),
            Provider("backup", "https://backup.invalid/v1", "test-backup", "test-key"),
        ], strategy="failover")
        with patch.object(server, "_llm_router", local_pool), patch.object(server, "ADVISE_HOSTED_BOOL", False), patch.object(
            server, "ADVISE_URL", "http://127.0.0.1:1234/v1",
        ), patch("api.agent.loop.socket.create_connection", side_effect=TimeoutError) as probe, patch(
            "api.llm._open", side_effect=[URLError("local offline"), completion("Inspect affected leaves.")],
        ) as transport:
            result = _node_advise({"message": "How is my crop?", "lang": "en", "facts": {}, "trace": []})
        self.assertEqual(result["response_mode"], "llm")
        self.assertEqual(result["reply"], "Inspect affected leaves.")
        self.assertEqual(transport.call_count, 2)
        probe.assert_not_called()

    def test_space_detection_keeps_three_outputs_after_invalid_first_advice(self):
        good = {"en": "Inspect affected leaves.", "bn": "আক্রান্ত পাতা পরীক্ষা করুন।"}
        demo = demo_functions(self.pool)
        boxes = SimpleNamespace(xyxy=Mock(tolist=lambda: [[0, 0, 1, 1]]),
                                cls=Mock(tolist=lambda: [0]), conf=Mock(tolist=lambda: [0.8]))
        demo["model"] = SimpleNamespace(names={0: "rice blast"}, predict=Mock(return_value=[SimpleNamespace(boxes=boxes)]))
        with patch("api.llm._open", side_effect=[completion('{"en":"English only"}'), completion(json.dumps(good))]) as transport:
            result = demo["_detect_and_advise"](Image.new("RGB", (1, 1)), "cpu")
        self.assertEqual(result, ("rice blast: 0.80", good["en"], good["bn"]))
        self.assertEqual(transport.call_count, 2)

    def test_space_chat_keeps_gradio_accumulated_text_contract(self):
        demo = demo_functions(self.pool)
        with patch("api.llm._open", side_effect=[
            HTTPError("https://primary.invalid", 429, "quota", {}, io.BytesIO()),
            stream({"choices": [{"delta": {"reasoning": "private", "content": "Inspect "}}]},
                   {"choices": [{"delta": {"content": "leaves."}}]}, "[DONE]"),
        ]):
            results = list(demo["chat"]("How is my crop?", [], "en"))
        self.assertEqual(results, ["Inspect ", "Inspect leaves."])


if __name__ == "__main__":
    unittest.main()

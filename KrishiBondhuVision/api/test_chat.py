"""Chat contracts and error handling without live providers or model weights."""
import ast
import json
import os
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from .llm import unavailable_message

with patch("dotenv.load_dotenv"), patch.dict(os.environ, {
    "ADVISE_PROVIDERS": "primary", "ADVISE_URL": "https://primary.invalid/v1",
    "ADVISE_MODEL": "test", "ADVISE_HOSTED": "true",
}):
    from . import server


class ChatTests(unittest.TestCase):
    def setUp(self):
        for stub in (patch("api.llm._open", side_effect=AssertionError("Unexpected network call")),
                     patch("api.rag.retrieve", return_value=[]),
                     patch("api.admin.check_rate_limit", return_value=None)):
            stub.start()
            self.addCleanup(stub.stop)
        self.client = TestClient(server.app)
        self.addCleanup(self.client.close)

    def test_chat_contracts_preserve_bilingual_answers(self):
        for lang, answer in (("en", "Inspect the underside of the leaf."), ("bn", "পাতার নিচের অংশ দেখুন।")):
            for route, payload, key in (
                ("/chat", {"messages": [{"role": "user", "content": "Yellow spots?"}], "lang": lang}, "reply"),
                ("/assistant/chat", {"message": "Yellow spots?", "locale": lang}, "text"),
            ):
                with self.subTest(lang=lang, route=route), patch.object(server, "_chat", return_value={
                    "choices": [{"message": {"content": answer}}],
                }):
                    response = self.client.post(route, json=payload)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()[key], answer)

    def test_provider_failure_is_explicit_localized_and_sanitized(self):
        for lang in ("en", "bn"):
            for route in ("/chat", "/assistant/chat", "/api/assistant/chat"):
                with self.subTest(lang=lang, route=route), patch.object(server, "_chat", side_effect=RuntimeError("provider-secret")):
                    response = self.client.post(route, json={
                        "messages": [{"role": "user", "content": "Help"}], "message": "Help", "lang": lang,
                    })
                self.assertEqual(response.status_code, 503)
                self.assertEqual(response.json()["detail"], unavailable_message(lang))
                self.assertNotIn("provider-secret", response.text)

    def test_empty_reply_is_an_error_and_invalid_requests_do_not_call_provider(self):
        with patch.object(server, "_chat", return_value={"choices": [{"message": {"content": " "}}]}):
            response = self.client.post("/chat", json={"messages": [{"role": "user", "content": "Help"}]})
        self.assertEqual(response.status_code, 503)
        with patch.object(server, "_chat") as chat:
            for payload in ({"messages": {}}, {"messages": [None, "bad"]},
                            {"messages": [{"role": "assistant", "content": "Old answer"}]},
                            {"messages": [{"role": "user", "content": "Help"}], "context": []}):
                with self.subTest(payload=payload):
                    self.assertEqual(self.client.post("/chat", json=payload).status_code, 422)
            chat.assert_not_called()

    def test_prompt_uses_current_question_without_treating_retrieval_as_diagnosis(self):
        history = [{"role": "user", "content": f"turn {index}"} for index in range(15)]
        history += [{"role": "user", "content": "My tomato has yellow spots. What first?"}]
        with patch("api.rag.retrieve", return_value=[{"title": "Late blight", "text": "Dark water-soaked lesions."}]):
            messages = server._chat_messages({"messages": history, "lang": "bn", "context": {"farm": {"district": "Dhaka"}}})
        prompt = messages[0]["content"]
        self.assertIn("Reply in Bengali", prompt)
        self.assertIn("not a diagnosis from a crop name", prompt)
        self.assertIn("without adding one", prompt)
        self.assertNotIn("use neutral Hello", prompt)
        self.assertEqual(messages[1:], history[-server.CHAT_MAX_MESSAGES:])
        self.assertEqual(messages[-1]["content"], history[-1]["content"])

    def test_stream_errors_keep_partial_text_and_end_once_in_both_languages(self):
        def interrupted(*args, **kwargs):
            yield "পাতা দেখুন।"
            raise RuntimeError("provider-secret")

        for lang in ("en", "bn"):
            with self.subTest(lang=lang), patch.object(server._llm_router, "stream", interrupted):
                response = self.client.post("/chat/stream", json={
                    "messages": [{"role": "user", "content": "Help"}], "lang": lang,
                })
            events = [line[6:] for line in response.text.splitlines() if line.startswith("data: ")]
            self.assertEqual(json.loads(events[0])["choices"][0]["delta"]["content"], "পাতা দেখুন।")
            self.assertEqual(json.loads(events[1])["error"]["message"], unavailable_message(lang))
            self.assertEqual(events[2:], ["[DONE]"])
            self.assertNotIn("provider-secret", response.text)


class SpaceChatTests(unittest.TestCase):
    def space_chat(self, stream):
        path = Path(__file__).resolve().parents[2] / "space-demo/app.py"
        tree = ast.parse(path.read_text("utf-8"))
        chat = next(node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == "chat")
        scope = {"_llm_stream": stream, "gr": SimpleNamespace(Error=RuntimeError),
                 "unavailable_message": unavailable_message}
        exec(compile(ast.Module(body=[chat], type_ignores=[]), str(path), "exec"), scope)
        return scope["chat"]

    def test_space_still_yields_accumulated_answer_text(self):
        chat = self.space_chat(lambda *args, **kwargs: iter(["Inspect ", "leaves."]))
        self.assertEqual(list(chat("Help", [], "en")), ["Inspect ", "Inspect leaves."])

    def test_space_failure_raises_localized_status_error_instead_of_answer_text(self):
        def interrupted(*args, **kwargs):
            yield "Inspect leaves."
            raise RuntimeError("provider-secret")

        for lang in ("en", "bn"):
            with self.subTest(lang=lang):
                result = self.space_chat(interrupted)("Help", [], lang)
                self.assertEqual(next(result), "Inspect leaves.")
                with self.assertRaises(RuntimeError) as raised:
                    next(result)
                self.assertEqual(str(raised.exception), unavailable_message(lang))


if __name__ == "__main__":
    unittest.main()

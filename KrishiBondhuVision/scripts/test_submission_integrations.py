"""Regression checks for the submission's backend integrations."""
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from api import admin, server
from api.agent import loop


class IntegrationTests(unittest.TestCase):
    def test_langgraph_preserves_question_and_context(self):
        received = []

        def advise(state):
            received.append(state.copy())
            return {"reply": "Check lesions.", "text": "Check lesions.",
                    "trace": state["trace"] + [{"node": "advise"}]}

        with patch.object(loop, "_node_advise", advise):
            result = loop._compile().invoke({
                "message": "rice blast", "lang": "bn", "context": {"crop": "rice"},
                "trace": [],
            })
        self.assertEqual(received[0].get("message"), "rice blast")
        self.assertEqual(received[0].get("context"), {"crop": "rice"})
        self.assertTrue(received[0]["chunks"])
        self.assertEqual([n["node"] for n in result["trace"]],
                         ["intent", "retrieve", "advise", "verify"])

    def test_ingest_requires_configured_admin_token(self):
        with patch.object(admin, "ADMIN_TOKEN", "test-token"):
            client = TestClient(server.app)
            self.assertEqual(client.post("/market-prices/ingest", json={"rows": []}).status_code, 403)
            response = client.post("/market-prices/ingest", json={"rows": []},
                                   headers={"X-Admin-Token": "test-token"})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["appended"], 0)


if __name__ == "__main__":
    unittest.main()

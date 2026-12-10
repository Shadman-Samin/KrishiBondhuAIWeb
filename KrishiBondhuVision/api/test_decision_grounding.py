"""Conservative bilingual numeric consistency checks for the evidence advisor."""
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from .agent.loop import _node_advise, _node_verify


class GroundingTests(unittest.TestCase):
    def test_normalises_bangla_numerals_and_decimal_forms(self):
        result = _node_verify({"text": "দাম ৬৫.০০ টাকা।", "lang": "bn",
                               "facts": {"price": 65.0, "currency": "BDT"}, "trace": []})
        self.assertEqual(result["verification"]["status"], "passed")

    def test_replaces_unknown_figures_and_dates_in_both_languages(self):
        for lang, text in (("en", "Sell for 90 on 2026-12-05."),
                           ("bn", "২০২৬-১২-০৫ তারিখে ৯০ টাকায় বিক্রি করুন।")):
            with self.subTest(lang=lang):
                result = _node_verify({"text": text, "lang": lang,
                                       "facts": {"price": 65, "reported_date": "2026-12-04"}})
                self.assertEqual(result["verification"]["status"], "numeric-claims-removed")
                self.assertNotIn("90", result["reply"])
                self.assertNotIn("৯০", result["reply"])

    def test_client_claims_and_kb_doses_are_not_verified_tool_facts(self):
        result = _node_verify({"text": "Spray 2.5 g/L.", "facts": {},
                               "context": {"dose": 2.5}, "chunks": [{"text": "2.5 g/L"}]})
        self.assertEqual(result["verification"]["status"], "numeric-claims-removed")

    def test_signs_cannot_borrow_positive_values(self):
        result = _node_verify({"text": "Temperature is -5°C.", "facts": {"temperature": 5}})
        self.assertEqual(result["verification"]["status"], "numeric-claims-removed")

    def test_prices_cannot_be_reused_as_percentages_doses_or_other_currencies(self):
        for text in ("Price rose 65%.", "Use 65 g/L.", "Price is USD 65."):
            with self.subTest(text=text):
                result = _node_verify({"text": text, "facts": {"price": 65, "currency": "BDT", "unit": None}})
                self.assertEqual(result["verification"]["status"], "numeric-claims-removed")

    def test_observation_timestamp_cannot_be_promoted_to_report_date(self):
        result = _node_verify({"text": "Reported on 2026-12-04.", "facts": {
            "source": "dam", "date": "2026-12-04", "observed_date": "2026-12-04",
            "fetched_at": "2026-12-04T00:00:00+00:00", "reported_date": None,
        }})
        self.assertEqual(result["verification"]["status"], "numeric-claims-removed")

    def test_list_numbering_is_not_mistaken_for_a_quantity(self):
        result = _node_verify({"text": "1. Inspect the leaves.\n2. Ask local extension staff.", "facts": {}})
        self.assertEqual(result["verification"]["status"], "passed")

    def test_offline_language_service_keeps_bilingual_evidence_path_available(self):
        for lang in ("en", "bn"):
            state = {"message": "market price", "lang": lang, "chunks": [], "trace": [],
                     "facts": {"market": [{"crop": "Rice", "cropBn": "ধান", "price": 50,
                                            "unit": "kg", "currency": "BDT", "source": "dataset",
                                            "reported_date": "2026-05-15"}]}}
            with self.subTest(lang=lang), patch("api.server._chat", side_effect=OSError("offline")):
                state.update(_node_advise(state))
            self.assertEqual(state["response_mode"], "evidence_fallback")
            self.assertIn("50", state["reply"])
            self.assertEqual(_node_verify(state)["verification"]["status"], "passed")

    def test_stopped_local_llm_uses_short_probe_and_skips_full_chat_call(self):
        with (patch("api.server.ADVISE_HOSTED_BOOL", False),
              patch("api.server.ADVISE_URL", "http://127.0.0.1:1234/v1"),
              patch("api.server._llm_router.providers", (SimpleNamespace(name="primary"),)),
              patch("api.agent.loop.socket.create_connection", side_effect=TimeoutError) as probe,
              patch("api.server._chat") as chat):
            result = _node_advise({"lang": "en", "trace": [], "facts": {}})
        self.assertEqual(result["response_mode"], "evidence_fallback")
        self.assertEqual(probe.call_args.kwargs["timeout"], 0.25)
        chat.assert_not_called()


if __name__ == "__main__":
    unittest.main()

"""Keep unreviewed pesticide dosing out of scan advice responses."""
import unittest

from .server import _safe_advice, _disease_result_for_top


class AdviceSafetyTests(unittest.TestCase):
    def test_numeric_dose_in_either_language_is_replaced(self):
        en, bn = _safe_advice("Use product at 2.5 g/L.", "লেবেল দেখুন")
        self.assertIn("not a confirmed diagnosis", en)
        self.assertIn("কৃষি সম্প্রসারণ", bn)

    def test_bangla_numeric_dose_is_replaced(self):
        en, bn = _safe_advice("Follow local advice.", "প্রতি লিটারে ৫ মিলি দিন।")
        self.assertIn("not a confirmed diagnosis", en)
        self.assertIn("অনুমোদিত পণ্যের লেবেল", bn)

    def test_non_dosage_guidance_is_preserved(self):
        content = ("Remove affected leaves.", "আক্রান্ত পাতা সরান।")
        self.assertEqual(_safe_advice(*content), content)

    def test_app_result_never_turns_confidence_into_severity_or_a_dose(self):
        for label in ("rice blast", "unknown crop disease"):
            result = _disease_result_for_top({"class": label, "conf": 0.99})
            self.assertEqual(result["severity"], "Needs review")
            self.assertNotIn("g/L", result["chemicalTreatment"])
            self.assertNotIn("ml/L", result["organicTreatment"])
            self.assertIn("not a confirmed diagnosis", result["chemicalTreatment"])


if __name__ == "__main__":
    unittest.main()

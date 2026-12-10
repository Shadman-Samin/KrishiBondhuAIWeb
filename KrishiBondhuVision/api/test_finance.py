"""Focused checks for the farmer economics calculation."""
import unittest

from fastapi import HTTPException
from pydantic import ValidationError

from .finance import BreakEvenRequest, calculate_break_even


class BreakEvenTests(unittest.TestCase):
    def test_uses_only_entered_costs_and_separates_gross_from_net(self):
        result = calculate_break_even(BreakEvenRequest(
            crop="Rice", expected_quantity=100, quoted_price=50,
            cultivation_costs={"seed": 500, "labour": 1000},
            transport_cost=200, selling_fees=50, handling_storage_cost=100,
            estimated_loss=150, unit="kg", currency="BDT",
        ))
        self.assertEqual(result["results"], {
            "total_cultivation_cost": 1500.0,
            "break_even_price_per_unit": 15.0,
            "gross_revenue": 5000.0,
            "gross_margin": 3500.0,
            "estimated_net_proceeds": 4500.0,
        })
        self.assertEqual(result["assumptions"]["expected_quantity"], 100)
        self.assertTrue(result["meta"]["is_estimate"])

    def test_quantity_must_be_positive(self):
        with self.assertRaises(Exception):
            BreakEvenRequest(crop="Rice", expected_quantity=0, quoted_price=10)

    def test_negative_cost_is_rejected(self):
        request = BreakEvenRequest(crop="Rice", expected_quantity=1, quoted_price=10, cultivation_costs={"labour": -1}, transport_cost=0, selling_fees=0, handling_storage_cost=0, estimated_loss=0, currency="BDT", unit="kg")
        with self.assertRaises(HTTPException):
            calculate_break_even(request)

    def test_rejects_unknown_units_and_nonfinite_costs(self):
        fields = dict(crop="Rice", expected_quantity=100, quoted_price=50,
                      transport_cost=0, selling_fees=0, handling_storage_cost=0,
                      estimated_loss=0, currency="BDT", unit="kg")
        for unit in ("truck", "acre", "BDT"):
            with self.subTest(unit=unit), self.assertRaises(ValidationError):
                BreakEvenRequest(**{**fields, "unit": unit})
        for cost in (float("nan"), float("inf")):
            with self.subTest(cost=cost), self.assertRaises(HTTPException):
                calculate_break_even(BreakEvenRequest(**fields, cultivation_costs={"seed": cost}))


if __name__ == "__main__":
    unittest.main()

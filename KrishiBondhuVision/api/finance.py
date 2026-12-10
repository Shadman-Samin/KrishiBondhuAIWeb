"""Deterministic farm economics helpers.

All values are user supplied or explicitly attributed market observations; no
default yields, costs, losses, or hidden assumptions are inserted.
"""
from __future__ import annotations

from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, field_validator

router = APIRouter(prefix="/api/v1/farm", tags=["farm-economics"])


class BreakEvenRequest(BaseModel):
    crop: str = Field(min_length=1, max_length=120)
    expected_quantity: float = Field(gt=0, allow_inf_nan=False)
    quoted_price: float = Field(gt=0, allow_inf_nan=False)
    cultivation_costs: dict[str, float] = Field(default_factory=dict)
    transport_cost: float = Field(ge=0, allow_inf_nan=False)
    selling_fees: float = Field(ge=0, allow_inf_nan=False)
    handling_storage_cost: float = Field(ge=0, allow_inf_nan=False)
    estimated_loss: float = Field(ge=0, allow_inf_nan=False)
    currency: str = Field(min_length=1, max_length=8)
    unit: str = Field(min_length=1, max_length=24)

    @field_validator("crop")
    @classmethod
    def nonblank_crop(cls, value):
        if not value.strip():
            raise ValueError("crop cannot be blank")
        return value.strip()

    @field_validator("unit")
    @classmethod
    def valid_unit(cls, value):
        unit = value.strip().casefold()
        if unit not in {"kg", "g", "tonne", "quintal", "maund", "piece", "dozen", "litre"}:
            raise ValueError("unsupported quantity unit; quantity and quoted price must use the same unit")
        return unit

    @field_validator("currency")
    @classmethod
    def valid_currency(cls, value):
        if value.strip().upper() != "BDT":
            raise ValueError("this planner supports BDT only")
        return "BDT"


def _money(value: Decimal) -> float:
    return float(value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def calculate_break_even(payload: BreakEvenRequest) -> dict[str, Any]:
    try:
        costs = {str(k): Decimal(str(v)) for k, v in payload.cultivation_costs.items()}
        if any(not v.is_finite() for v in costs.values()):
            raise ValueError("cultivation costs must be finite numbers")
        if any(v < 0 for v in costs.values()):
            raise ValueError("cultivation costs cannot be negative")
        quantity = Decimal(str(payload.expected_quantity))
        price = Decimal(str(payload.quoted_price))
        transport = Decimal(str(payload.transport_cost))
        fees = Decimal(str(payload.selling_fees))
        handling = Decimal(str(payload.handling_storage_cost))
        loss = Decimal(str(payload.estimated_loss))
        amounts = (quantity, price, transport, fees, handling, loss)
        if any(not amount.is_finite() for amount in amounts):
            raise ValueError("all amounts must be finite numbers")
        total_cost = sum(costs.values(), Decimal("0"))
        gross_revenue = quantity * price
        net_proceeds = gross_revenue - transport - fees - handling - loss
        break_even_price = total_cost / quantity
        return {
            "crop": payload.crop,
            "currency": payload.currency,
            "unit": payload.unit,
            "results": {
                "total_cultivation_cost": _money(total_cost),
                "break_even_price_per_unit": _money(break_even_price),
                "gross_revenue": _money(gross_revenue),
                "gross_margin": _money(gross_revenue - total_cost),
                "estimated_net_proceeds": _money(net_proceeds),
            },
            "assumptions": {
                "expected_quantity": float(quantity),
                "quoted_price": float(price),
                "cultivation_costs": {k: _money(v) for k, v in costs.items()},
                "transport_cost": _money(transport),
                "selling_fees": _money(fees),
                "handling_storage_cost": _money(handling),
                "estimated_loss": _money(loss),
            },
            "meta": {"is_estimate": True, "source": "user_input", "message": "Estimate based only on supplied assumptions; market prices and costs can change."},
        }
    except (InvalidOperation, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/break-even")
def break_even(payload: BreakEvenRequest):
    return calculate_break_even(payload)

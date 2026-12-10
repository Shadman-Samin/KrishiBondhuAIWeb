"""Three isolated, development-only, read-only MCP services (stdio only)."""
import argparse
import ast
import csv
from datetime import date
from decimal import Decimal
import json
from pathlib import Path
from typing import Literal
from urllib.request import Request, urlopen

from mcp.server.mcpserver import MCPServer
from mcp.types import ToolAnnotations

ROOT = Path(__file__).resolve().parents[1]
KB = ROOT / "KrishiBondhuVision/api/rag/store.py"
SNAPSHOT = ROOT / "submission/evidence/data/csv-snapshot-03/duckdb-readback.csv"
WEATHER_URL = (
    "https://api.open-meteo.com/v1/forecast?latitude=23.8103&longitude=90.4125"
    "&current=temperature_2m,relative_humidity_2m,precipitation,weather_code"
    "&timezone=Asia%2FDhaka&forecast_days=1"
)


def lookup_agronomy_card(card: Literal["rice_blast", "late_blight", "general"]) -> dict:
    """Read one existing curated agronomy card; not diagnosis or generated advice."""
    if card not in {"rice_blast", "late_blight", "general"}:
        raise ValueError("Only rice_blast, late_blight, general are allowed")
    # Read literal cards without executing API imports or initializing databases.
    tree = ast.parse(KB.read_text(encoding="utf-8"))
    docs = next(ast.literal_eval(node.value) for node in tree.body
                if isinstance(node, ast.Assign)
                and any(isinstance(t, ast.Name) and t.id == "_DOCS" for t in node.targets))
    result = next(dict(doc) for doc in docs if doc["id"] == card)
    return {**result, "source": "KrishiBondhuVision/api/rag/store.py::_DOCS",
            "local_only": True,
            "disclaimer": "Curated reference only; verify treatments with local extension and product labels."}


def get_dhaka_weather() -> dict:
    """Fetch real Open-Meteo current weather at fixed Dhaka coordinates; no fallback."""
    request = Request(WEATHER_URL, headers={"User-Agent": "KrishiBondhu-MCP-workbench/1.0"})
    with urlopen(request, timeout=20) as response:
        payload = json.loads(response.read(262144))
    current = payload.get("current", {})
    fields = ("temperature_2m", "relative_humidity_2m", "precipitation", "weather_code")
    if not current.get("time") or any(current.get(field) is None for field in fields):
        raise ValueError("Open-Meteo response lacks required current weather fields")
    for field in fields:
        if not Decimal(str(current[field])).is_finite():
            raise ValueError("Open-Meteo returned nonfinite weather data")
    return {"source": "Open-Meteo", "request_url": WEATHER_URL, "location": "Dhaka, Bangladesh",
            "requested_coordinates": {"latitude": 23.8103, "longitude": 90.4125},
            "timezone": payload.get("timezone"), "current": current,
            "current_units": payload.get("current_units"), "local_only": True,
            "disclaimer": "Development-only public weather lookup; not a production integration or warning service."}


def summarize_price_snapshot() -> dict:
    """Aggregate the fixed local warehouse readback, retaining crop/unit/date/source groups."""
    groups = {}
    row_count = 0
    with SNAPSHOT.open(newline="", encoding="utf-8") as handle:
        for row in csv.DictReader(handle):
            key = tuple(row[field].strip() for field in ("crop", "unit", "date", "source"))
            if not all(key):
                raise ValueError("Snapshot lacks crop, unit, date, or source")
            date.fromisoformat(key[2])
            price = Decimal(row["price"])
            if not price.is_finite() or price < 0:
                raise ValueError("Snapshot contains invalid price")
            groups.setdefault(key, []).append(price)
            row_count += 1
    if not row_count:
        raise ValueError("Snapshot is empty; no warehouse summary available")
    summaries = []
    for key, prices in sorted(groups.items()):
        summaries.append({**dict(zip(("crop", "unit", "date", "source"), key)),
                          "count": len(prices), "min_price": float(min(prices)),
                          "max_price": float(max(prices)),
                          "mean_price": float(sum(prices) / len(prices))})
    return {"snapshot": str(SNAPSHOT.relative_to(ROOT)).replace("\\", "/"),
            "row_count": row_count, "group_count": len(summaries), "groups": summaries,
            "local_only": True,
            "disclaimer": "Fixed CSV DuckDB readback aggregate, not live market data or an SQL service."}


SERVICES = {
    "agronomy": ("krishibondhu-agronomy-workbench", lookup_agronomy_card),
    "weather": ("krishibondhu-weather-workbench", get_dhaka_weather),
    "warehouse": ("krishibondhu-warehouse-workbench", summarize_price_snapshot),
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("service", choices=SERVICES)
    choice = parser.parse_args().service
    name, function = SERVICES[choice]
    server = MCPServer(name, version="1.0.0", instructions=__doc__)
    server.tool(annotations=ToolAnnotations(readOnlyHint=True, destructiveHint=False,
                                           idempotentHint=True, openWorldHint=choice == "weather"))(function)
    server.run(transport="stdio")


if __name__ == "__main__":
    main()

"""One local LLM extraction probe; not production market ingestion."""
import json
from pathlib import Path

import requests


def validate(row, expected):
    if row != expected:
        raise ValueError("Extraction changed or omitted source values")
    return row


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[2]
    snapshot = json.loads((root / "KrishiBondhuWeb/src/data/market-prices.json").read_text(encoding="utf-8-sig"))
    rows = snapshot if isinstance(snapshot, list) else snapshot.get("prices", snapshot.get("rows", []))
    source = rows[0]
    expected = {"crop": source["crop"], "price": source["price"]}
    try:
        validate({"crop": expected["crop"], "price": -1}, expected)
        raise AssertionError("Invalid extraction accepted")
    except ValueError:
        pass
    text = f"The recorded price for {expected['crop']} is {expected['price']}. This is a dated dataset sample, not today's live quote."
    response = requests.post(
        "http://127.0.0.1:11434/api/generate",
        json={"model": "qwen2.5:0.5b", "stream": False,
              "prompt": "Extract exactly the crop and price from this text as JSON. " + text,
              "format": {"type": "object", "properties": {"crop": {"type": "string"}, "price": {"type": "number"}}, "required": ["crop", "price"]},
              "options": {"temperature": 0, "num_predict": 80}}, timeout=60,
    )
    response.raise_for_status()
    actual = validate(json.loads(response.json()["response"]), expected)
    evidence = {"scope": "local LLM extraction of dated dataset sample; not production", "model": "qwen2.5:0.5b", "input": text, "expected": expected, "actual": actual, "success": True}
    (root / "submission/evidence/local-extraction.json").write_text(json.dumps(evidence, indent=2), encoding="utf-8")
    print(json.dumps(evidence))

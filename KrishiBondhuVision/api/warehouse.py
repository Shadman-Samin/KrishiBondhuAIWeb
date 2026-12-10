"""Optional DuckDB storage for separate, provenance-preserving market series."""
from __future__ import annotations

import hashlib
import json
import math
from datetime import date, timedelta
from pathlib import Path
from threading import RLock

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = ROOT / "data" / "market.duckdb"
_conn = None
_lock = RLock()
SERIES_FIELDS = ("market", "district", "upazila", "unit", "price_type", "grade",
                 "currency", "granularity", "is_estimated")


def _normalise(row):
    try:
        crop = str(row.get("crop") or "").strip()
        source = str(row.get("source") or "").strip().casefold()
        day = date.fromisoformat(str(row.get("reported_date") or row.get("date") or row.get("observed_date"))).isoformat()
        reported = date.fromisoformat(str(row["reported_date"])).isoformat() if row.get("reported_date") else None
        price = float(row["price"])
        if not crop or not source or not math.isfinite(price) or price <= 0:
            return None
        record = {**row, "crop": crop, "source": source, "date": day, "price": price,
                  "reported_date": reported}
        for field in SERIES_FIELDS:
            value = row.get(field)
            record[field] = value.strip() if isinstance(value, str) else value
        identity = [source, crop.casefold(), reported or day,
                    *[str(record[field]).casefold() if record[field] is not None else None for field in SERIES_FIELDS]]
        key = hashlib.sha256(json.dumps(identity, ensure_ascii=False).encode()).hexdigest()
        return key, crop, day, price, source, json.dumps(record, ensure_ascii=False, allow_nan=False)
    except (AttributeError, KeyError, TypeError, ValueError):
        return None


def _c():
    global _conn
    with _lock:
        if _conn is None:
            import duckdb

            DB_PATH.parent.mkdir(parents=True, exist_ok=True)
            conn = duckdb.connect(str(DB_PATH))
            conn.execute("CREATE TABLE IF NOT EXISTS market_observations("
                         "id VARCHAR PRIMARY KEY, crop VARCHAR, day DATE, price DOUBLE, "
                         "source VARCHAR, record JSON)")
            # Keep the original table intact; unknown legacy dimensions stay unknown.
            legacy = conn.execute("SELECT COUNT(*) FROM information_schema.tables "
                                  "WHERE table_name = 'market_history'").fetchone()[0]
            if legacy:
                for crop, day, price, source in conn.execute("SELECT crop, day, price, source FROM market_history").fetchall():
                    record = _normalise({"crop": crop, "date": str(day), "price": price, "source": source,
                                         "currency": "BDT" if source == "dam" else None,
                                         "granularity": "daily", "is_estimated": False})
                    if record:
                        conn.execute("INSERT OR IGNORE INTO market_observations VALUES (?, ?, ?, ?, ?, ?)", record)
            _conn = conn
        return _conn


def append_rows(rows) -> int:
    """Upsert observations by source, date and every supported series dimension."""
    clean = [record for row in rows or [] if (record := _normalise(row))]
    if not clean:
        return 0
    try:
        with _lock:
            _c().executemany("INSERT OR REPLACE INTO market_observations VALUES (?, ?, ?, ?, ?, ?)", clean)
        return len(clean)
    except Exception:
        return 0


def filter_history_records(rows, source: str = "dam", **series):
    """Validate dates/prices and preserve provenance; never relabel unknown sources."""
    canonical = []
    for row in rows or []:
        try:
            row_source = str(row["source"]).strip().casefold()
            day = date.fromisoformat(str(row["date"])).isoformat()
            price = float(row["price"])
            if row_source != source.casefold() or not math.isfinite(price) or price <= 0:
                continue
            if any(str(row.get(field) if row.get(field) is not None else "").casefold() != str(value if value is not None else "").casefold()
                   for field, value in series.items() if field in SERIES_FIELDS):
                continue
            canonical.append({**row, "date": day, "price": price, "source": row_source})
        except (AttributeError, KeyError, TypeError, ValueError):
            continue
    return sorted(canonical, key=lambda point: point["date"])


def history_records(crop: str, days: int = 30, source: str = "dam", **series):
    """Read observations without averaging or joining incompatible series."""
    try:
        with _lock:
            rows = _c().execute("SELECT record FROM market_observations "
                                "WHERE LOWER(crop) = ? AND source = ? ORDER BY day",
                                [crop.casefold(), source.casefold()]).fetchall()
        records = filter_history_records([json.loads(row[0]) for row in rows], source, **series)
        # A range is a calendar window ending at the last available observation.
        cutoff = date.fromisoformat(records[-1]["date"]) - timedelta(days=max(1, int(days)) - 1) if records else None
        return [record for record in records if date.fromisoformat(record["date"]) >= cutoff]
    except Exception:
        return []


def history(crop: str, days: int = 30):
    rows = history_records(crop, days, "dam", market=None, district=None, upazila=None,
                           unit=None, price_type=None, grade=None)
    return [{"date": row["date"], "price": row["price"]} for row in rows]


def forecast(crop: str, days: int = 7):
    """Forecasts stay unavailable until chronological baseline evaluation exists."""
    return {"crop": crop, "model": None, "points": [], "slope": None,
            "status": "unevaluated", "reason": "No validated forecast/backtest is available. Use observed history and the break-even planner."}

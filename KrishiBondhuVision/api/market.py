"""Daily official market prices from the Department of Agricultural Marketing (DAM).

Fetches the national price marquee from market.dam.gov.bd, keeps observed history
separate from the dated reference snapshot shipped with the web app, and preserves
the last successful quotations for offline use. The marquee supplies no verified
publication date or unit; fetching it today does not establish either field.

ponytail: second live feed (a community tracker / TCB) died and the gov open-data
portal is flaky — this is DAM-only for now. Add a second fetcher here when a
reachable independent live source resurfaces.
"""
import json
import hashlib
import html as html_lib
import math
import os
import re
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from threading import Lock
from urllib.request import Request, build_opener

DAM_BASE = "https://market.dam.gov.bd"
ROOT = Path(__file__).resolve().parent.parent
HISTORY_FILE = ROOT / "market_history.json"
SNAPSHOT_FILE = ROOT / "data" / "market_last_good.json"
STATIC_CANDIDATES = [
    Path(os.environ["MARKET_STATIC_FILE"]) if os.environ.get("MARKET_STATIC_FILE") else None,
    ROOT / "data" / "market-prices.json",
    ROOT.parent / "KrishiBondhuWeb" / "src" / "data" / "market-prices.json",
]
STATIC_FILE = next((p for p in STATIC_CANDIDATES if p and p.is_file()), STATIC_CANDIDATES[1])

_UA = "KrishiBondhu/1.0 (+competition demo)"
_opener = build_opener()
LIVE_CACHE_SECONDS = 15 * 60
FALLBACK_RETRY_SECONDS = 5 * 60

_cache = {"day": None, "data": None, "ok": False, "live": False, "retry_at": 0.0}
_last_good = {"data": None}
_price_lock = Lock()


def _get(url, timeout=5):
    return _opener.open(Request(url, headers={"User-Agent": _UA}), timeout=timeout).read()


def _fetch_page(lang):
    return _get(f"{DAM_BASE}/?L={lang}").decode("utf-8", "ignore")


def _parse_sticker(html):
    """Parse the homepage price marquee: commodity, min-max, change%.

    Generated server-side — no session/CSRF needed.
    """
    rows = []
    pat = re.compile(
        r'<span class="stockbox"><a href="#[^"]*">([^<]+)</a>:&nbsp;\s*'
        r'([\d.]+)\s*-\s*([\d.]+)\s*<span[^>]*>\s*([^<]*)</span>'
    )
    for m in pat.finditer(html):
        name = m.group(1).strip()
        try:
            lo, hi = float(m.group(2)), float(m.group(3))
        except ValueError:
            continue
        if not all(math.isfinite(value) for value in (lo, hi)) or lo <= 0 or hi < lo:
            continue
        change = html_lib.unescape(m.group(4))
        sign = -1 if "▼" in change else 1
        pct = re.search(r"([\d.]+)%", change)
        rows.append(
            {
                "crop": name,
                "price": round((lo + hi) / 2, 2),
                "min": lo,
                "max": hi,
                "change_pct": round(sign * float(pct.group(1)), 2) if pct else 0.0,
            }
        )
    return rows


def _pair_bn(rows, bn_html):
    """Attach Bangla commodity names from the Bengali page (same order on both)."""
    bn = [m.group(1).strip() for m in re.finditer(
        r'<span class="stockbox"><a href="#[^"]*">([^<]+)</a>:&nbsp;\s*[\d.]+', bn_html
    )]
    if len(bn) != len(rows):
        return
    for row, name in zip(rows, bn):
        row["cropBn"] = name


def fetch_dam():
    en = _fetch_page("E")
    rows = _parse_sticker(en)
    try:
        _pair_bn(rows, _fetch_page("B"))
    except Exception:
        pass  # English quotations remain usable if only the translation fails.
    fetched = datetime.now(timezone.utc)
    today = fetched.astimezone(timezone(timedelta(hours=6))).date().isoformat()
    for r in rows:
        r.update(cropBn=r.get("cropBn", r["crop"]), date=today, observed_date=today, fetched_at=fetched.isoformat(), unit=None, source="dam", reported_date=None, source_url=DAM_BASE, price_type=None,
                 currency="BDT", granularity="daily", is_estimated=False,
                 parser_version="dam-marquee-v1", raw_payload_sha256=hashlib.sha256(en.encode()).hexdigest())
    return rows


def get_history(crop, days=30):
    return [{"date": point["date"], "price": point["price"]}
            for point in get_history_records(crop, days, source="dam", market=None,
                                               district=None, upazila=None, unit=None,
                                               price_type=None, grade=None)]


def get_history_records(crop, days=30, source="dam", **series):
    """Provenance-preserving history for v1; legacy routes use get_history."""
    from .warehouse import filter_history_records

    if source.casefold() == "dataset":
        records = filter_history_records([row for row in _static_rows()
                                         if row["crop"].casefold() == crop.casefold()], source, **series)
        cutoff = date.fromisoformat(records[-1]["date"]) - timedelta(days=max(1, int(days)) - 1) if records else None
        return [record for record in records if date.fromisoformat(record["date"]) >= cutoff]
    try:
        from .warehouse import history_records as _warehouse_history_records

        records = _warehouse_history_records(crop, days, source=source, **series)
    except Exception:
        records = []
    if records:
        return records

    # The JSON ring is written only by live DAM fetches. It has no unit field,
    # so v1 reports unit as unknown rather than borrowing one from another feed.
    if source.casefold() != "dam":
        return []
    try:
        history = json.loads(HISTORY_FILE.read_text("utf-8")) if HISTORY_FILE.is_file() else {}
        by_date = history.get(crop, {})
        records = [{"date": day, "price": float(price), "source": "dam"}
                   for day, price in by_date.items()]
    except (OSError, TypeError, ValueError, json.JSONDecodeError):
        records = []
    records = filter_history_records(records, source, **series)
    cutoff = date.fromisoformat(records[-1]["date"]) - timedelta(days=max(1, int(days)) - 1) if records else None
    return [record for record in records if date.fromisoformat(record["date"]) >= cutoff]


def _save_history(history):
    HISTORY_FILE.write_text(
        json.dumps(history, ensure_ascii=False, indent=1), encoding="utf-8"
    )

def _static_rows():
    """Keep every fallback quotation's original market, unit and source date."""
    if not STATIC_FILE.is_file():
        return []
    try:
        data = json.loads(STATIC_FILE.read_text("utf-8-sig"))
    except Exception:
        return []
    rows = []
    for rec in data:
        if not isinstance(rec, dict):
            continue
        crop = str(rec.get("crop") or "").strip()
        if not crop or "price" not in rec:
            continue
        try:
            price = float(rec["price"])
        except (TypeError, ValueError):
            continue
        if not math.isfinite(price) or price <= 0:
            continue
        rows.append({**rec, "crop": crop, "cropBn": rec.get("cropBn") or crop,
                     "price": price, "min": price, "max": price, "change_pct": 0.0,
                     "unit": str(rec["unit"]).lower() if rec.get("unit") else None,
                     "source": "dataset", "source_url": rec.get("source_url"),
                     "reported_date": rec.get("date") or None, "fetched_at": None,
                     "currency": "BDT", "granularity": "daily", "is_estimated": False,
                     "is_fallback": True})
    rows.sort(key=lambda r: (r["crop"], str(r.get("market") or ""), str(r.get("date") or "")))
    return rows


def _saved_snapshot():
    try:
        rows = json.loads(SNAPSHOT_FILE.read_text("utf-8"))
        return [row for row in rows if isinstance(row, dict) and row.get("source") == "dam"
                and row.get("crop") and math.isfinite(float(row["price"])) and float(row["price"]) > 0]
    except (OSError, KeyError, TypeError, ValueError):
        return []


def get_prices():
    """Today's national prices, cached for the day. Returns (rows, fresh).

    Never raises: if the DAM site is unreachable (it often is), fall back to the
    last successful fetch, then to the shipped dataset, then to an empty list.
    """
    with _price_lock:
        return _get_prices()


def _get_prices():
    day = datetime.now(timezone(timedelta(hours=6))).date().isoformat()
    # A fallback is a temporary answer, not a daily lock. Retry the official
    # source after a short cooldown so a transient DAM outage does not pin the
    # UI to an old snapshot until midnight.
    if (
        _cache.get("day") == day
        and _cache.get("ok")
        and time.monotonic() < _cache.get("retry_at", 0)
    ):
        return _cache["data"], False

    rows = []
    try:
        rows = fetch_dam()
    except Exception:
        rows = []

    fetched_live = bool(rows)
    if not rows:
        rows = [dict(r, is_fallback=True) for r in (_last_good["data"] or _saved_snapshot() or _static_rows())]

    if fetched_live and rows and rows[0].get("source") == "dam":
        history = {}
        if HISTORY_FILE.is_file():
            try:
                history = json.loads(HISTORY_FILE.read_text("utf-8"))
            except Exception:
                history = {}
        for r in rows:
            history.setdefault(r["crop"], {})[r["date"]] = r["price"]
        try:
            _save_history(history)
        except OSError:
            pass
        try:
            from .warehouse import append_rows as _wh_append

            _wh_append(rows)
        except Exception:
            pass
        _last_good["data"] = rows
        try:
            SNAPSHOT_FILE.parent.mkdir(parents=True, exist_ok=True)
            temporary = SNAPSHOT_FILE.with_suffix(".tmp")
            temporary.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
            temporary.replace(SNAPSHOT_FILE)
        except OSError:
            pass

    _cache["day"], _cache["data"], _cache["ok"] = day, rows, bool(rows)
    _cache["live"] = fetched_live
    _cache["retry_at"] = time.monotonic() + (
        LIVE_CACHE_SECONDS if fetched_live else FALLBACK_RETRY_SECONDS
    )
    return rows, True

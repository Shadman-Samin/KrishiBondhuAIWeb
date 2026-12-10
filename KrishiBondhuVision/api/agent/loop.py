"""Decision loop as a LangGraph StateGraph: intent -> retrieve -> advise -> verify.

Falls back to the procedural implementation if langgraph is unavailable.
All LLM calls reuse api.server._chat so the hosted/local backend choice stays in
one place.
"""
from __future__ import annotations
import json
import re
import socket
import unicodedata
from decimal import Decimal
from time import perf_counter
from typing import TypedDict
from urllib.parse import urlsplit


class AgentState(TypedDict, total=False):
    message: str
    lang: str
    context: dict
    intent: str
    chunks: list
    trace: list
    reply: str | None
    text: str
    facts: dict
    verification: dict
    response_mode: str


def _intent(message: str) -> str:
    m = message.lower()
    if any(k in m for k in ("price", "bazar", "market", "বাজার", "দাম")):
        return "market"
    if any(k in m for k in ("disease", "blast", "blight", "spot", "রোগ", "ছত্রাক", "spray", "পাতা")):
        return "disease"
    if any(k in m for k in ("weather", "rain", "আবহাওয়া", "বৃষ্টি")):
        return "weather"
    return "general"


def _market_words(value: object) -> list[str]:
    # ponytail: simple commodity plurals; add an alias vocabulary for broader crop names.
    text = unicodedata.normalize("NFKC", str(value)).casefold()
    words = re.findall(r"[a-z0-9\u0980-\u09ff]+", text)
    for index, word in enumerate(words):
        if word in {"chilies", "chillies"}:
            words[index] = word[:-2]
        elif word.endswith("ies") and len(word) > 4:
            words[index] = word[:-3] + "y"
        elif word.endswith(("oes", "ches", "shes", "sses", "xes", "zes")):
            words[index] = word[:-2]
        elif word.endswith("s") and not word.endswith(("ss", "us")) and len(word) > 3:
            words[index] = word[:-1]
    return words


def _market_matches(row: dict, message: str) -> bool:
    """Match a commodity phrase, preserving multiword crop distinctions."""
    query = _market_words(message)
    for key in ("crop", "cropBn"):
        # DAM appends source/grade qualifiers; they are not commodity names.
        label = re.sub(r"\s*\([^)]*\)|[-–]\s*(?:local|imported|fine|medium|coarse|দেশী|দেশি|আমদানিকৃত|সরু|মাঝারি|মোটা)\s*$",
                       "", str(row.get(key) or ""), flags=re.I)
        name = _market_words(label)
        for start in range(len(query) - len(name) + 1):
            if name and all(word == found or (re.search(r"[\u0980-\u09ff]", word)
                           and found in (word + "র", word + "ের"))
                           for word, found in zip(name, query[start:])):
                return True
    return False


def _node_intent(state: dict) -> dict:
    started = perf_counter()
    intent = _intent(state.get("message") or "")
    trace = state.get("trace", []) + [{"node": "intent", "output": intent, "latency_ms": round((perf_counter() - started) * 1000, 2)}]
    return {"intent": intent, "trace": trace}


def _node_retrieve(state: dict) -> dict:
    from ..rag import retrieve as _retrieve

    started = perf_counter()
    message = state.get("message") or ""
    chunks = _retrieve(message, top_k=2)
    trace = state.get("trace", []) + [
        {"node": "retrieve", "output": [c["doc"] for c in chunks],
         "source": "curated project knowledge base", "source_url": None,
         "reported_date": None, "latency_ms": round((perf_counter() - started) * 1000, 2)}
    ]
    facts = {}
    started = perf_counter()
    if state.get("intent") == "market":
        from ..market import get_prices, DAM_BASE

        rows, _ = get_prices()
        selected = [row for row in rows if _market_matches(row, message)]
        facts["market"] = selected[:12]
        trace.append({"node": "market", "output": f"{len(selected)} matching quotations; select a supported commodity if none match.",
                      "source": sorted({row["source"] for row in selected}), "source_url": DAM_BASE,
                      "reported_date": selected[0].get("reported_date") if selected else None,
                      "facts": selected[:12],
                      "latency_ms": round((perf_counter() - started) * 1000, 2)})
    elif state.get("intent") == "weather":
        from .. import server as _srv

        context = state.get("context") or {}
        farmer = context.get("farmer") or {}
        district = farmer.get("district") if isinstance(farmer, dict) else None
        if not district:
            farm = context.get("farm") or {}
            district = farm.get("district") if isinstance(farm, dict) else None
        if district and _srv._weather_district_key(str(district)) in _srv._WEATHER_DISTRICT_LOOKUP:
            weather = _srv.weather_forecast_compat(str(district), state.get("lang") or "en")
            if not weather.get("_note"):
                facts["weather"] = weather
        trace.append({"node": "weather", "output": "Forecast retrieved." if facts else "Verified district forecast unavailable.",
                      "source": "OpenWeather" if facts else None, "source_url": "https://openweathermap.org/forecast5" if facts else None,
                      "reported_date": None, "latency_ms": round((perf_counter() - started) * 1000, 2)})
    return {"chunks": chunks, "facts": facts, "trace": trace}


def _evidence_fallback(state):
    bn = state.get("lang") == "bn"
    lines = ["ভাষা সেবা অনুপলব্ধ। এটি তথ্যের নির্ধারিত সারাংশ; এআই পরামর্শ নয়।" if bn else
             "Language service unavailable. This is a deterministic evidence summary, not AI advice."]
    facts = state.get("facts") or {}
    for row in (facts.get("market") or [])[:3]:
        name = row.get("cropBn") if bn else row.get("crop")
        unit = row.get("unit") or ("একক অজানা" if bn else "unit unknown")
        reported = row.get("reported_date") or ("প্রকাশের তারিখ অজানা" if bn else "report date unknown")
        lines.append(f"{name}: {row.get('currency') or ''} {row['price']} / {unit}; {reported}; {row.get('source')}.")
    weather = facts.get("weather")
    if weather:
        lines.append((f"পূর্বাভাস: সর্বোচ্চ {weather['todayHigh']}°C, সর্বনিম্ন {weather['todayLow']}°C; OpenWeather।" if bn else
                      f"Forecast: high {weather['todayHigh']}°C, low {weather['todayLow']}°C; OpenWeather."))
    titles = list(dict.fromkeys(chunk["title"] for chunk in state.get("chunks") or []))
    if titles:
        lines.append(("প্রকল্পের জ্ঞানভাণ্ডারের তথ্যসূত্র: " if bn else "Project knowledge-base references: ") + ", ".join(titles) + ".")
    lines.append("রোগের নিশ্চিত নির্ণয় বা বিক্রির পূর্বাভাস দেওয়া হয়নি। প্রয়োজনে স্থানীয় কৃষি কর্মকর্তার পরামর্শ নিন।" if bn else
                 "No confirmed diagnosis or selling forecast is available. Ask local extension staff when review is needed.")
    return "\n".join(lines)


def _node_advise(state: dict) -> dict:
    from .. import server as _srv

    started = perf_counter()
    chunks = state.get("chunks") or []
    ctx = dict(state.get("context") or {})
    if chunks:
        ctx["rag_passages"] = [{"title": c["title"], "text": c["text"]} for c in chunks]
    ctx["verified_tool_facts"] = state.get("facts") or {}
    adapted = {
        "messages": [{"role": "user", "content": state.get("message") or ""}],
        "lang": state.get("lang") or "en",
        "context": ctx,
    }
    trace = state.get("trace", [])
    try:
        endpoint = urlsplit(_srv.ADVISE_URL)
        if (len(_srv._llm_router.providers) == 1 and _srv._llm_router.providers[0].name == "primary"
                and not _srv.ADVISE_HOSTED_BOOL and endpoint.hostname in {"localhost", "127.0.0.1", "::1"}):
            # A stopped local service should reach the evidence fallback quickly.
            with socket.create_connection((endpoint.hostname, endpoint.port or 80), timeout=0.25):
                pass
        messages = _srv._chat_messages(adapted)
        messages[0]["content"] += (
            "\nFor numeric claims, use only verified_tool_facts or explicit user assumptions. "
            "Preserve units, source date and missing fields. A fetched date is not a report date. "
            "Never infer price units or an agronomic dose. If facts are absent, state what is unknown."
        )
        reply = _srv._chat(messages, temperature=0.3, max_tokens=1024)
        text = (reply.get("choices", [{}])[0].get("message", {}).get("content") or "").strip()
        if not text:
            raise ValueError("empty explanation")
    except Exception:
        text = _evidence_fallback(state)
        trace = trace + [{"node": "advise", "output": "Language service unavailable; deterministic evidence summary.",
                          "latency_ms": round((perf_counter() - started) * 1000, 2)}]
        return {"reply": text, "text": text, "trace": trace, "response_mode": "evidence_fallback"}
    trace = trace + [{"node": "advise", "output": "Explanation generated.", "latency_ms": round((perf_counter() - started) * 1000, 2)}]
    return {"reply": text, "text": text, "trace": trace, "response_mode": "llm"}


_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")


def _numeric_tokens(text):
    text = str(text).translate(_DIGITS).replace("−", "-")
    text = re.sub(r"(?m)^\s*\d+[.)]\s+", "", text)
    tokens = re.findall(r"\d{4}-\d{2}-\d{2}|(?<![\w.])[-+]?\d+(?:,\d{3})*(?:\.\d+)?(?!\w)", text)
    return {token if re.fullmatch(r"\d{4}-\d{2}-\d{2}", token)
            else str(Decimal(token.replace(",", "")).normalize()) for token in tokens}


def _unmatched_unit_claims(text, facts):
    aliases = {"টাকা": "bdt", "tk": "bdt", "৳": "bdt", "$": "usd",
               "কেজি": "kg", "গ্রাম": "g", "লিটার": "l", "litre": "l",
               "শতাংশ": "%", "°c": "c"}
    allowed = set()

    def unit_name(value):
        value = str(value).strip().casefold()
        return aliases.get(value, value)

    def collect(value):
        if isinstance(value, list):
            for item in value:
                collect(item)
        elif isinstance(value, dict):
            for key, amount in value.items():
                if isinstance(amount, (int, float)) and not isinstance(amount, bool):
                    token = next(iter(_numeric_tokens(str(amount))), None)
                    units = []
                    if key in {"price", "min", "max", "price_min", "price_mid", "price_max"}:
                        if value.get("currency"):
                            units.append(unit_name(value["currency"]))
                        if value.get("unit"):
                            units.append("per:" + unit_name(value["unit"]))
                    if key in {"temp", "temperature", "todayHigh", "todayLow", "high", "low"}:
                        units.append("c")
                    if key in {"humidity", "rainChance", "change_pct"}:
                        units.append("%")
                    allowed.update((token, unit) for unit in units)
                collect(amount)

    collect(facts)
    text = str(text).translate(_DIGITS).replace("−", "-")
    number = r"[-+]?\d+(?:,\d{3})*(?:\.\d+)?"
    unit = r"g\s*/\s*l|mg\s*/\s*l|ml\s*/\s*l|°c|°f|kg|mg|ml|g|litre|l|tonne|acre|bdt|usd|tk|টাকা|কেজি|গ্রাম|লিটার|শতাংশ|%"
    claims = []
    for match in re.finditer(fr"({number})\s*(/|per\s+)?({unit})(?!\w)", text, re.I):
        token = next(iter(_numeric_tokens(match[1])), None)
        claims.append((token, ("per:" if match[2] else "") + unit_name(match[3])))
    for match in re.finditer(fr"(৳|\$|bdt|usd|tk|টাকা)\s*({number})", text, re.I):
        token = next(iter(_numeric_tokens(match[2])), None)
        claims.append((token, unit_name(match[1])))
    return [f"{token} {unit}" for token, unit in claims if (token, unit) not in allowed]


def _grounding_facts(value):
    if isinstance(value, list):
        return [_grounding_facts(item) for item in value]
    if isinstance(value, dict):
        return {key: _grounding_facts(item) for key, item in value.items()
                if key not in {"fetched_at", "observed_date", "raw_payload_sha256", "parser_version"}
                and not (key == "date" and value.get("source") == "dam" and not value.get("reported_date"))}
    return value


def _node_verify(state: dict) -> dict:
    started = perf_counter()
    text = state.get("text") or ""
    # Only service facts ground numbers. Client context remains user input, not
    # independent evidence; KB prose is not a verified dosing prescription.
    facts = _grounding_facts(state.get("facts") or {})
    evidence = json.dumps(facts, ensure_ascii=False)
    unsupported = sorted(_numeric_tokens(text) - _numeric_tokens(evidence))
    unsupported.extend(_unmatched_unit_claims(text, facts))
    status = "empty" if not text else "numeric-claims-removed" if unsupported else "passed"
    if unsupported:
        text = ("আমি উত্তরের সংখ্যাগুলো তথ্যসূত্রের সঙ্গে যাচাই করতে পারিনি। সঠিক পরিমাণ, একক ও তথ্যের তারিখ নিশ্চিত করে আবার জিজ্ঞেস করুন।"
                if state.get("lang") == "bn" else
                "I could not verify the figures against the available evidence. Confirm the quantity, unit and source date before making a decision.")
    verification = {"status": status, "method": "numeric-token-consistency",
                    "unsupported_claims": unsupported,
                    "limitation": "Checks numeral/date and supported unit consistency only; does not certify meaning, diagnosis or source accuracy."}
    trace = state.get("trace", []) + [
        {"node": "verify", "output": "pass" if status == "passed" else status,
         "latency_ms": round((perf_counter() - started) * 1000, 2), "verification": verification}
    ]
    return {"reply": text or None, "verification": verification, "trace": trace}


_app = None


def _compile():
    from langgraph.graph import END, START, StateGraph

    g = StateGraph(AgentState)
    g.add_node("intent", _node_intent)
    g.add_node("retrieve", _node_retrieve)
    g.add_node("advise", _node_advise)
    g.add_node("verify", _node_verify)
    g.add_edge(START, "intent")
    g.add_edge("intent", "retrieve")
    g.add_edge("retrieve", "advise")
    g.add_edge("advise", "verify")
    g.add_edge("verify", END)
    return g.compile()


def _run_procedural(message: str, lang: str, context: dict | None) -> dict:
    state = {
        "message": message,
        "lang": lang,
        "context": context or {},
        "trace": [],
    }
    state.update(_node_intent(state))
    state.update(_node_retrieve(state))
    state.update(_node_advise(state))
    state.update(_node_verify(state))
    return {key: state.get(key) for key in ("reply", "trace", "verification", "facts", "response_mode")}


def run_agent(message: str, lang: str = "en", context: dict | None = None):
    """Run intent -> retrieve -> advise -> verify. Returns {reply, trace}."""
    global _app
    try:
        if _app is None:
            _app = _compile()
        state = _app.invoke(
            {"message": message, "lang": lang, "context": context or {}, "trace": []}
        )
        return {key: state.get(key) for key in ("reply", "trace", "verification", "facts", "response_mode")}
    except Exception:
        return _run_procedural(message, lang, context)

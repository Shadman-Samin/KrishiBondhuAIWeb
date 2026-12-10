"""Lexical retrieval with variable-length chunks and optional Chroma/Kuzu stores."""
import math
import re
from collections import Counter

TECHNIQUES = [
    "naive_rag",
    "vector_db",  # Chroma stores lexical TF-IDF vectors, not learned embeddings.
    "contextual_rag",
    "variable_chunking",
    "graph_rag",
]

_TOKEN = re.compile(r"[a-zA-Z\u0980-\u09FF]+")

_DOC_CONTEXT = {
    "rice_blast": "Rice blast (Magnaporthe oryzae) — fungal disease of rice; leaf lesions; treat with neem oil or Tricyclazole.",
    "late_blight": "Late blight (Phytophthora infestans) — devastating tomato/potato disease; needs Mancozeb/Metalaxyl.",
    "general": "General crop hygiene: clean seed, balanced fertilizer, drainage, monitoring.",
}

# Seed KB mirrors the curated cards in api/server.py::_DISEASE_KB plus a
# general-hygiene fallback doc. Chunk boundaries follow sections and word budgets.
_DOCS = [
    {
        "id": "rice_blast",
        "title": "Rice Blast",
        "text": (
            "Rice Blast is caused by Magnaporthe oryzae. Severity Moderate. "
            "Organic treatment: spray neem oil solution (5 ml/L) on affected leaves every 5-7 days. "
            "Remove and burn heavily infected plants. "
            "Chemical treatment: apply Tricyclazole 75 WP (0.6 g/L) within 3 days. "
            "Repeat after 10-12 days if lesions persist. "
            "Prevention: use resistant varieties, avoid excess nitrogen, keep field free of standing water at night."
        ),
    },
    {
        "id": "late_blight",
        "title": "Late Blight (Tomato/Potato)",
        "text": (
            "Late Blight is caused by Phytophthora infestans. Severity High. "
            "Organic treatment: Bordeaux mixture (1%). Garlic extract spray. "
            "Remove and destroy infected plants immediately. "
            "Chemical treatment: Mancozeb 75% WP (2.5g/L) or Metalaxyl + Mancozeb (2g/L). Spray every 7-10 days. "
            "Prevention: use certified seed. Ensure good air circulation. Avoid overhead irrigation."
        ),
    },
    {
        "id": "general",
        "title": "General Crop Hygiene",
        "text": (
            "Use clean seed, balanced fertilizer, and good field hygiene. "
            "Remove affected leaves and spray neem oil (5 ml/L) every 5-7 days. "
            "Consult local extension for targeted fungicide for the specific crop. "
            "Maintain regular monitoring. Clear drainage channels before monsoon."
        ),
    },
]

# Light entity graph: crop -> diseases -> treatments (multi-hop).
_GRAPH = {
    "rice": {"diseases": ["rice_blast"], "related": ["general"]},
    "tomato": {"diseases": ["late_blight"], "related": ["general"]},
    "potato": {"diseases": ["late_blight"], "related": ["general"]},
    "rice_blast": {"crops": ["rice"], "treatments": ["neem oil", "Tricyclazole 75 WP"], "related": ["general"]},
    "late_blight": {
        "crops": ["tomato", "potato"],
        "treatments": ["Bordeaux mixture", "Mancozeb", "Metalaxyl + Mancozeb"],
        "related": ["general"],
    },
}


def _tokens(s: str):
    return _TOKEN.findall(s.lower())


def _sentences(text: str):
    parts = re.split(r"(?<=[.!?])\s+", text.strip())
    return [p.strip() for p in parts if p.strip()]


def chunk_text(text: str, max_words: int = 48):
    """Group complete sentences by word budget and explicit treatment sections."""
    if max_words < 1:
        raise ValueError("max_words must be positive")
    chunks, current = [], []
    for sentence in _sentences(text):
        words = sentence.split()
        section = re.match(r"^(Organic treatment|Chemical treatment|Prevention):", sentence)
        if current and (section or len(current) + len(words) > max_words):
            chunks.append(" ".join(current))
            current = []
        while len(words) > max_words:
            chunks.append(" ".join(words[:max_words]))
            words = words[max_words:]
        current.extend(words)
    if current:
        chunks.append(" ".join(current))
    return chunks


def deduplicate_passages(passages):
    """Remove same-source lexical duplicates; retain distinct numbers/doses."""
    seen, result = set(), []
    for passage in passages:
        key = (passage.get("doc"), re.sub(r"[^\w]+", " ", passage["text"].casefold()).strip())
        if key not in seen:
            seen.add(key)
            result.append(passage)
    return result


def _build_index():
    """Variable-length chunks with manually authored document-level context."""
    chunks = []
    for doc in _DOCS:
        ctx = _DOC_CONTEXT.get(doc["id"], "")
        for window in chunk_text(doc["text"]):
            chunks.append(
                {
                    "doc": doc["id"],
                    "title": doc["title"],
                    # Manual document context enriches lexical indexing.
                    "context": ctx,
                    "text": window,
                    "full": f"[{doc['title']} | Context: {ctx}] {window}",
                }
            )
    # TF-IDF over chunk full-texts.
    df = Counter()
    tf_list = []
    for c in chunks:
        toks = _tokens(c["full"])
        tf = Counter(toks)
        tf_list.append(tf)
        for t in set(toks):
            df[t] += 1
    n = len(chunks)
    idf = {t: math.log((n + 1) / (d + 1)) + 1.0 for t, d in df.items()}
    vecs = []
    for tf in tf_list:
        total = sum(tf.values()) or 1
        vecs.append({t: (c / total) * idf.get(t, 1.0) for t, c in tf.items()})
    return chunks, vecs, idf


_CHUNKS, _VECS, _IDF = _build_index()

_VS = None
_VS_FAILED = False
_GRAPH_DB = None
_GRAPH_TRIED = False


def _vs():
    """Use Python TF-IDF by default; optional Chroma requires explicit opt-in."""
    global _VS, _VS_FAILED
    import os

    # Chroma stores the same lexical vectors; its cold import measured 13s on
    # the demo host, so it must not block the default request path.
    if os.environ.get("RAG_VECTOR_STORE", "python").casefold() != "chroma":
        return None
    if _VS is None and not _VS_FAILED:
        try:
            from .vector_store import VectorStore

            _VS = VectorStore(_CHUNKS, _IDF)
        except Exception:
            _VS_FAILED = True
    return _VS


def _graph_db():
    """Lazy Kuzu graph DB seeded from _GRAPH (falls back to dict)."""
    global _GRAPH_DB, _GRAPH_TRIED
    if not _GRAPH_TRIED:
        _GRAPH_TRIED = True
        try:
            from .. import graph as _g

            _GRAPH_DB = _g if _g.ensure(_GRAPH) else None
        except Exception:
            _GRAPH_DB = None
    return _GRAPH_DB


def _entity_names(query: str):
    q = (query or "").lower()
    return [e for e in _GRAPH if e.replace("_", " ") in q or e in q]


def _query_vec(q: str):
    tf = Counter(_tokens(q))
    total = sum(tf.values()) or 1
    return {t: (c / total) * _IDF.get(t, math.log(len(_CHUNKS) + 1) + 1.0) for t, c in tf.items()}


def _cosine(a: dict, b: dict) -> float:
    if not a or not b:
        return 0.0
    dot = sum(v * b.get(k, 0.0) for k, v in a.items())
    na = math.sqrt(sum(v * v for v in a.values()))
    nb = math.sqrt(sum(v * v for v in b.values()))
    return dot / (na * nb) if na and nb else 0.0


def _graph_boost(query: str, doc_id: str) -> float:
    """+0.15 if a graph neighbour of a query-mentioned entity matches the chunk doc."""
    names = _entity_names(query)
    if not names:
        return 0.0
    gdb = _graph_db()
    if gdb is not None:
        return 0.15 if doc_id in gdb.docs_for_entities(names) else 0.0
    boost = 0.0
    for entity, node in _GRAPH.items():
        if entity.replace("_", " ") in query.lower() or entity in query.lower():
            related_docs = set(node.get("diseases", []) + node.get("related", []))
            if doc_id in related_docs:
                boost += 0.15
    return boost


def retrieve(query: str, top_k: int = 2):
    """Return top_k chunks as {title, text, context, score, doc} dicts."""
    if not query or not query.strip():
        return []
    scored = []
    vs = _vs()
    if vs is not None:
        try:
            scored = [
                (h["score"] + _graph_boost(query, _CHUNKS[h["idx"]]["doc"]), _CHUNKS[h["idx"]])
                for h in vs.query(query, top_k * 3)
            ]
        except Exception:
            scored = []
    if not scored:
        qv = _query_vec(query)
        for c, v in zip(_CHUNKS, _VECS):
            s = _cosine(qv, v) + _graph_boost(query, c["doc"])
            scored.append((s, c))
    scored.sort(key=lambda x: x[0], reverse=True)
    out = []
    for s, c in scored:
        if s <= 0:
            continue
        out.append(
            {"doc": c["doc"], "title": c["title"], "text": c["text"],
             "context": c["context"], "score": round(s, 4)}
        )
    return deduplicate_passages(out)[: max(1, top_k)]


def get_graph_neighbors(entity: str):
    """Multi-hop neighbours for an entity (crop/disease), for disclosure + tracing."""
    gdb = _graph_db()
    if gdb is not None:
        try:
            out = gdb.neighbors(entity)
            if any(out.get(k) for k in ("diseases", "crops", "treatments", "related")):
                return out
        except Exception:
            pass
    key = entity.lower().strip().replace(" ", "_")
    node = _GRAPH.get(key, {})
    return {
        "entity": entity,
        "diseases": node.get("diseases", []),
        "crops": node.get("crops", []),
        "treatments": node.get("treatments", []),
        "related": node.get("related", []),
    }

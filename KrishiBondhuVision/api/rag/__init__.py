"""KrishiBondhu lexical retrieval over the in-repo disease knowledge base.

Techniques implemented (disclosed honestly for submission):
- Naive RAG: retrieve-then-generate; chunks injected as silent context.
- Variable chunking: rule-based treatment headings and sentence word budgets,
  not learned semantic boundaries.
- Contextual RAG (Anthropic-style): each chunk is prepended with a short
  document-level context summary before scoring/generation.
- TF-IDF cosine vector store: optional embedded Chroma with Python fallback,
  not learned embeddings.
- Graph RAG (light): crop -> disease -> treatment entity graph extracted
  from the KB; multi-hop neighbours boost retrieval + are cited.

Same-source lexical duplicates are removed before selecting passages.
"""
from .store import retrieve, get_graph_neighbors, TECHNIQUES

__all__ = ["retrieve", "get_graph_neighbors", "TECHNIQUES"]

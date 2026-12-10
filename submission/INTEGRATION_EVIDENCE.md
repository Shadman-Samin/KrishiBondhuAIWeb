# Nov 20 Integration Evidence

Scope: additive REST/local backend integrations; the Vercel web still uses the separate Gradio demo Space.

- DuckDB: local history upsert/read exercised. The n8n API-snapshot execution returned status success and appended 22 (upserts, not necessarily 22 new unique records).
- Chroma: local rice-blast query returned rice_blast passages after the pydantic compatibility downgrade. Stored vectors are normalized lexical TF-IDF, not learned embeddings.
- Kuzu: local crop/disease/treatment neighbor and reachable-document queries exercised. The graph is manually curated, not automatically extracted.
- scikit-learn: local synthetic history produced a LinearRegression slope of 1.15. Live forecast endpoint returned HTTP 200 with empty points because the new warehouse lacks three observations for the tested crop; JSON history does not automatically seed the warehouse.
- LangGraph: a live probe exposed state replacement (missing question, empty retrieval). A typed state schema fixes it; scripts/test_submission_integrations.py now checks preserved question/context and nonempty retrieval. Verification remains an empty/echo check, not factual validation.
- n8n: docs/n8n-dam-scrape.local.json was imported and executed locally. It delegates DAM parsing to GET /market-prices and writes via POST /market-prices/ingest. No scheduled production workflow exists.
- Ollama: Qwen 2.5 0.5B, Llama 3.2 1B and DeepSeek-R1 1.5B ran locally. Qwen served a FastAPI chat reply. DeepSeek produced reasoning without a final response in the probe.
- MCP: scripts/mcp_used.py initialized Fetch, Filesystem and Git servers and invoked fetch, read_file and git_status. Development-time use only.
- Deployment: API Space reached RUNNING with HF commit f3aed57988e3dac821a70f80b15f8f35b3e28eae after pinning pydantic 2.12.5 and kubernetes 31.0.0. Live /agent/run returned rice_blast passages and intent/retrieve/advise/verify traces; an unauthenticated POST /market-prices/ingest returned HTTP 403. The live forecast route returned HTTP 200 with empty points, correctly reflecting insufficient warehouse observations.

Do not infer production use of Ollama/n8n, learned embeddings, semantic chunking, validated forecasting accuracy, or adaptive Agentic RAG from these checks.

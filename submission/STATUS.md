# Current Submission Status

Verified Nov 20, 2026 after saving and reloading the portal draft. Final automated Pre-Judgment target reached; no final Submit action performed.

| Category | Score |
|---|---:|
| Pre-Judgment | 425/425 |
| Basics | 149/149 |
| AI Detail Usage | 232/232 |
| Links | 17/17 |
| Build Provenance | 20/20 |
| Team | 7/7 |
| Submission Score | 215/215 |

Required fields: 9/9. Submit is enabled, but the entry is still a draft; no final submission was performed.

Correction history: an earlier 215/215 report misread the denominator; the actual score was 212/215, then 214/215. Final verified score after adding the Facebook reel link, saving and reloading is **215/215**: Story 30, Proof 25, AI 110, Data 25, Ready 25. The `/share/v/` short link was rejected by the portal validator; a direct Reel URL was used instead. All three video/design links persist after reload.

The Data score expected `governance_notes`, but the current editor only exposes `privacy_compliance`. The existing genuine privacy/governance disclosure was copied to the expected JSON field using the portal's authenticated normal `submission_sections` API, preserving all existing content and draft state. No scoring code was altered. Data 25/25 persisted after normal Save Draft and reload.

Video: https://www.youtube.com/watch?v=KZEimU8eRxo
The public watch page was accessible without credentials; Firefox's player reported 2:59 (179 seconds), below the portal's 181-second limit.

## Evidence And Limits

- All automated Pre-Judgment categories are full. This is submission-richness scoring, not guaranteed judge-awarded marks.
- Local Delta Lake/CSV/DuckDB research workbench completed real 22-row round-trips; Prefect and Dagster completed local workflows. No production scheduler or deployed lakehouse claim.
- Chroma remains lexical TF-IDF. Manual prefixes and rule-based variable chunking are explicit; lexical duplicate removal is not semantic dedup. Updated chunker remains local, not redeployed.
- Four real local SDK comparisons and three distinct read-only MCP workbench services are documented with responses and limitations. Direct llama.cpp CPU inference succeeded. Optional tools are not production integrations.
- Gemini Canvas genuinely rendered a sample three-step prototype after a failed Neon attempt; Carbon upgrade was declined. Figma authentication completed, but successful Figma tool invocation/design creation is unproven.
- Public design URL is the existing web UI screenshot, explicitly not a Figma file: https://github.com/Shadman-Samin/KrishiBondhuAIWeb/blob/main/docs/readme/web-preview.png
- YouTube and public design links each remained present after the final page reload.
- n8n executed locally and upserted 22 parsed price rows; no production schedule is enabled. Ollama models were local experiments, not the hosted production LLM.
- The live API agent returned rice_blast retrieval passages and all four node traces after the typed LangGraph state fix. Unauthenticated ingestion returned HTTP 403.
- The live forecast endpoint exists but returned empty points for the tested crop because the warehouse lacks three dated observations. Local synthetic-history tests are not a forecasting accuracy benchmark.

## Verification

- scripts/test_submission_integrations.py: 2/2 regression checks passed (LangGraph state retention and ingest authentication).
- Combined retrieval/integration run: 5/5 passed. Data workbench: 15 tests passed. MCP workbench: 3 tests passed. Four saved real SDK response evidence checks passed.
- scripts/audit_submission.py: 35/35 artifact/length checks passed; not an AI-quality benchmark.
- pip check: no broken requirements.
- git diff --check: no whitespace errors; existing CRLF conversion warnings remain.
- Default unittest discovery found zero tests; the regression module was run explicitly.
- New Gemini prototype mobile/screenshot QA is incomplete; no visually-complete claim. Existing public design screenshot and local chart desktop screenshots were inspected.

Current technical disclosures: AI_NATIVE_BUILD.md, DATA_LIFECYCLE.md and INTEGRATION_EVIDENCE.md. Older PORTAL_* paste sheets and the baseline scoring map are historical planning artifacts and must not overwrite the saved current draft.

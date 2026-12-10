# Scoring Map — exact portal labels (International AI Builders Congress)

Historical baseline planning map. Current saved scores and disclosures are in STATUS.md and INTEGRATION_EVIDENCE.md; do not apply the old tick/skip recommendations below to the current draft.

Domain **AgriSphere AI** · Challenge **Crop Guardian** · Team **PentaFarmers**
Pre-Judgment **425**: Basics 149 · AI Detail Usage 232 · Links 17 · Build Provenance 20 · Team 7.
Submission Score **215**: Story 30 · Proof 25 · AI-Native Build 110 · Data Lifecycle 25 · Ready 25.
Live baseline (2026-11-20): Pre-Judgment 38/425 (Basics 28, AI Detail 0, Links 3, Team 7);
Submission Score 58/215 (Story 30/30, Proof 11, AI-Native 0/110, Data 0/25, Ready 17).

**Rule:** tick only what code/probes prove. Free-text blocks: `PORTAL_AI_DETAIL.md`.
No score is promised. Two paths stay distinct: web = Gradio Space; RAG/agent/SSE = REST/local.

---

## Basics — 149 (fill text)

Paste `Project_Name.txt`, `Elevator_Pitch.txt`, `Public_Summary.txt`,
`Problem_Statement.txt`, `Solution_Description.txt`, `Data_and_AI_Provenance.txt`,
`Tooling_and_IDE.txt`. Domain **AgriSphere AI**, challenge **Crop Guardian**.
**Missing required right now: Data & AI Provenance, Tooling & IDE, YouTube Video.**

## AI Detail Usage — 232

### Prompt Usage (+10) — text
Fill from `PORTAL_AI_DETAIL.md`. System-first, strict `{en,bn}`, silent context, guardrail
rules, temperature by task. No separate versioning system.

### Token Optimization (+10) — text + checkboxes
Tick **Sliding-window / context trimming** only.
Skip: Graphify, Caveman, Codeburn, LLMLingua, LongLLMLingua, Anthropic/OpenAI/Gemini/DeepSeek
caching, semantic dedup, rolling summary, JSON-mode-as-provider-feature, cheap-model routing,
batching, KV-cache reuse, speculative decoding.
Text: `PORTAL_AI_DETAIL.md`.

### LLMs / Models Used (+15; +3 each, max 5)
Tick **Claude, ChatGPT, Gemini, Qwen**; **Add → GLM** = 15.
Skip Kimi, DeepSeek, Llama, Mistral, Grok (no evidence).
How/why text: `PORTAL_AI_DETAIL.md`.

### Retrieval & RAG (+12; +3 each, max 4)
Tick **Naive RAG only** (+3), with the details field disclosing sparse TF-IDF, not embeddings.
Skip Vector DB, Contextual RAG, Variable/Semantic Chunking, Late Chunking, Graph RAG,
Knowledge Graph, Hybrid Search, Rerankers, Agentic RAG, Self-RAG, CRAG, Query Rewriting/HyDE.
Details text: `PORTAL_AI_DETAIL.md`.

### MCP (+20)
Tick "We built and/or used MCP servers / clients in this build".
Built: `krishibondhu-market` (3 read-only tools; Stdio + experimental SSE; stdlib only) and the
Gradio Space MCP enablement. Shared `/market-prices` data path. External Fetch/competition-KB
servers are team-reported only — not claimed.

### Open Source Tools & Libraries (+8) — text
YOLO/PyTorch, FastAPI/Starlette, Gradio/@gradio/client, TanStack/React/Tailwind/shadcn,
Recharts, HF Hub/Spaces, OpenWeather. No third-party MCP SDK claim.

### Agent Frameworks & Orchestration (+7) — text
Custom loop: keyword intent → TF-IDF retrieve → advise → verify, node trace, one verify pass,
no retry, double retrieval. No LangGraph/CrewAI/AutoGen/OpenAI Agents SDK.

### Fine-tuning / Adaptation (+5) — text
Continued-trained YOLO11x only. No LoRA/QLoRA/distillation/LLM weight updates.

### Evaluation & Quality (+7) — text
`eval_accuracy.py` 22/36 = 61.1%; mAP50 0.699 separate; scripted probes; `/admin/stats`.
No LLM-as-judge/RAGAS/human panel; audit 35/35 is formatting only.

### Guardrails, Safety & Privacy (+6) — text
Rate limits (native routes only, no Retry-After), shared-token admin gate, prompt safety rules,
no app-managed archive, browser + framework temp storage disclosed, CORS default `*`.

### Frontend AI / Visual App Builders (+1 each, max 5)
Tick **Lovable**. **Cursor Composer / Agent** only if the team confirms Cursor use.

### Workflow Automation (+1 each, max 4; n8n +2)
Tick nothing — n8n is an inactive template, not wired into the stack.

### Local / On-device LLMs (runtime +1; Ollama +2; models +2 each, max 8)
Runtime: **LM Studio** (+1). Model: **Add → Qwen 3.5 4B** (+2). Skip Ollama and other models.

### Agentic Frameworks Used
Tick nothing; custom loop is described in Agent Frameworks & Orchestration.

### AI Development Lifecycle (AI-DLC)
Tick **AGENTS.md spec** only. Skip AWS Kiro, BMAD, Spec-Kit, Cursor Rules + PRD, Cline Memory
Bank, Aider, Windsurf, Claude Skills. Process notes: `PORTAL_AI_DETAIL.md`.

### Build a Live /docs Module
Leave unselected — no shipped frontend `/docs` page matching the brief.

### Anything else about your AI usage?
Fill from `PORTAL_AI_DETAIL.md`.

---

## Links — 17

Paste after Save Draft: web app, demo Space, GitHub, HF model card, API `/health`, API `/docs`.
**YouTube is required to submit** — blank until a real incognito-tested URL exists.

## Build Provenance — 20 (Pre-Judgment) / 135 (Submission part)

- Data Lifecycle (25): `DATA_LIFECYCLE.md` (+ `docs/SUBMISSION_NOTES.md` §9–§11).
- AI-Native Build (110): `AI_NATIVE_BUILD.md` + `PORTAL_AI_DETAIL.md` blocks.
- Prompt Library: `PROMPT_LIBRARY.md` (≥1 template; already shows 2).
- Proof/Ready: `PROOF_AND_ACCESS.md`, 6 probed links.

## Team — 7/7

Six members, NRB 1/1, female marker 1/1. Verify before submit.

---

## Honest tick / skip summary

**Tick:** Naive RAG; Claude/ChatGPT/Gemini/Qwen/GLM; context trimming; Lovable; LM Studio +
Qwen 3.5 4B; built MCP (2); AGENTS.md; custom agent text; YOLO adaptation; eval scripts;
guardrails.
**Skip:** Contextual/Semantic/Graph/Agentic RAG, vector DB, learned embeddings, rerankers,
Hybrid/Late/Self/CRAG/HyDE, LangGraph/CrewAI/AutoGen/Agents SDK, LangSmith/Phoenix, LoRA,
Ollama, few-shot, rolling summary, cheap-model router, provider caching, web streaming,
multi-role RBAC, active n8n, vector/graph/lakehouse stores, external MCP "used", Firebase.

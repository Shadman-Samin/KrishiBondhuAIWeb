# AI-Native Build — scoring notes and selection guide

Use this to fill the optional AI-detail fields. **Tick only what the code actually does.** "Skip" means leave unticked unless you can point to the cited source; none of these notes promise a score. The portal's option names are not fully known, so each recommendation is keyed to a capability, not to a guessed label.

## 1. Prompt Usage — tick confidently

- **System-first role grounding.** Every LLM call opens with a system message fixing identity (`KrishiBondhu AI`, never the base model), audience (Bangladeshi farmers), language label and output contract. Sources: `space-demo/app.py:71-77`, `space-demo/app.py:145-150`, `KrishiBondhuVision/api/server.py:415-424`, `api/server.py:469-500`.
- **Structured output / JSON mode.** Advise prompts require exactly `{"en","bn"}`, no fences, with a KB fallback on malformed JSON.
- **Silent retrieval context.** REST/local chat and advise inject retrieved passages as background the model must use but never quote back (`api/server.py:409-411`, `:462-464`).
- **Few-shot behaviour encoded as rules** rather than examples: greeting mirroring, garden-vs-field scoping, safe-dose refusal, gated easter egg (`api/server.py:475-499`).
- **Temperature routed by task**: 0.3 advise, 0.5 agent, 0.7 chat (verify exact values against current `api/server.py` before pasting).
- Prompts are versioned as practice in `docs/MASTER_PROMPT.md` (historical bootstrap artifact) and `AGENTS.md` (persistent rules).

## 2. Token Optimization — tick confidently, with caveats

- **Sliding-window / context trimming**: history capped at `CHAT_MAX_MESSAGES = 12` (`api/server.py:444`), detections truncated to top-3 (`space-demo/app.py:69`), RAG injects at most 2 passages (`api/server.py:460`).
- **Structured outputs / JSON mode** (as above) shortens and validates advise replies.
- **Selected, compact context**: district weather + top-5 prices are selected and formatted client-side in `space-client.ts` (there is no LLM summarizer); one Space chat call instead of many round trips.
- **Caching**: daily market cache and short-TTL weather, GZip on the REST API.
- **Skip "Rolling summary memory"** — there is no conversation summarizer; history is truncated, not summarized.
- **"Cheap-model routing"** — skip unless the option means simply *env-switched model selection*. We switch hosted/local via `ADVISE_HOSTED`/`ADVISE_URL`; there is no automatic cost-based router.
- `/health` returns counts only (no inference), but it **does trigger the model loader**, so the first call after restart waits for the weights. Do not describe it as "free" or instant.

## 3. LLMs / Models — tick team-reported

Build-time assistants reported by the team: ChatGPT/Codex, Claude, Gemini, GLM, Qwen, Muse Spark. Runtime: a Groq-hosted open model (production) and Qwen 3.5 4B in LM Studio (dev). On Nov 20, Ollama ran qwen2.5:0.5b, llama3.2:1b and deepseek-r1:1.5b locally; the FastAPI chat path returned a reply through Ollama's OpenAI-compatible API using Qwen. DeepSeek produced reasoning but no final response in the probe; do not present it as a reliable chat backend.

**How/why (free text):** "Spec-first with MASTER_PROMPT; chat models generated and refactored modules; changes were gated by scripted accuracy, JSON-contract, SSE and identity probes. A small local model keeps development affordable and private; a hosted model is used for production reliability. Persona is fixed as KrishiBondhu AI in the system prompt on both paths."

## 4. Retrieval & RAG — tick conservatively, research/local path only

Implemented locally: lexical TF-IDF vectors over bounded variable-length sentence groups of three manually prefixed English seed documents. Treatment/prevention headings and a word budget define boundaries, not a learned semantic model. Chroma stores normalized lexical TF-IDF vectors; Kuzu supplies curated graph boosts. Python fallbacks remain. Same-source lexical deduplication retains different numeric doses. The updated chunker has not yet been redeployed to the API Space.

- Describe naive retrieval, manual contextual prefixes, rule-based variable chunking and graph-assisted retrieval with the limitations above. Skip learned semantic chunking and adaptive Agentic RAG.
- Vector database is now implemented with Chroma. Skip learned-embedding claims: the vectors remain lexical TF-IDF.
- **Important scope note:** RAG lives in the REST/local FastAPI backend, **not** in the production Gradio Space used by the web. Do not claim the public web retrieval-augments scans. Bangla retrieval is not benchmarked; the repo's rice-blast check is a scripted probe, not a current benchmark result.

## 5. MCP Usage — tick confidently

We built the market server, Gradio demo MCP, and three distinct read-only local workbench services for agronomy, Dhaka weather and archived prices. Actual stdio initialize/list/call evidence is in MCP_WORKBENCH.md. Fetch, Filesystem and Git were separately used for development. Workbench services are not deployed product dependencies. The competition-KB server still has no corroborating evidence.

## 6. Open Source Tools & Libraries

Ultralytics YOLO + PyTorch (vision), FastAPI (REST), TanStack Start + React 19 + Tailwind 4 (web), Gradio and `@gradio/client` (Space + client, including its built-in MCP support), Hugging Face Hub/Spaces (hosting + weights), Recharts (charts). The standalone `mcp-server/` is stdlib-only — do not claim a third-party MCP SDK. Describe each role; no license claim for the upstream public training dataset (source not fully reconstructed).

## 7. Agent Frameworks & Orchestration

The REST agent uses a fixed typed LangGraph chain. Separate real local comparisons exercised Pydantic-AI, OpenAI Agents SDK, DSPy Predict and one-agent CrewAI against Ollama; see AGENT_WORKBENCH.md. No production multiagent system, DSPy training or validated safe output is claimed. All four small-model outputs violated a no-dose prompt, recorded unchanged.

## 8. Fine-tuning / Adaptation — tick the detector only

Continued-training a YOLO11x detector into 116 crop-disease classes is genuine domain adaptation (checkpoint `jktk_x.pt`, metadata in `AGENTS.md` and the model card). LLM behaviour is adapted with system instructions + a curated KB, not weight updates. **Skip LoRA/PEFT** and do not imply an LLM was fine-tuned.

## 9. Evaluation & Quality — tick, then qualify

`scripts/eval_accuracy.py` (top-1 with coverage-gap accounting), `stage_eval.py` and `test_yolo.py` gate model swaps; scripted probes cover RAG retrieval, JSON contract, SSE `[DONE]`, identity leak and easter-egg gating; `/admin/stats` tracks per-endpoint token estimates. Published result: **22/36 = 61.1% top-1** on a small, corn-heavy, web-sourced set; model-card validation **mAP50 0.699** is a different metric. `audit_submission.py` = 35/35 only checks char floors and artifact presence — **not AI quality**. Do not claim field accuracy, 95%, BARI validation, or a Bangla RAG benchmark.

## 10. Guardrails, Safety & Privacy — tick with precise wording

Per-IP rate limits (30/min, HTTP 429; **no `Retry-After` header**) on native REST `/predict`, `/chat`, `/chat/stream`, `/agent/run` — compatibility routes and the Gradio Space are **not** covered. Uploads are read into memory (framework multipart handling can use spooled temp files); there is no application-managed server archive of images or chat. Admin routes use a shared `X-Admin-Token` gate, **not** multi-role RBAC. Prompt rules forbid invented pesticide doses for garden plants and base-model disclosure, but output is not hard-validated. Secrets only in host secret stores. CORS is configurable but the public demo uses the permissive default (`*`). Browser `localStorage` chat and `IndexedDB` scan images **do** exist — do not claim "no personal data anywhere" or legal compliance certification.

## 11. Frontend AI / Workflow / Local LLM

- **Lovable** — tick confidently (Vercel project is Lovable-connected). Cursor Composer only if confirmed by the team.
- Workflow automation: docs/n8n-dam-scrape.local.json was imported into local n8n and executed via CLI. It called GET /market-prices then POST /market-prices/ingest, upserting 22 rows. The old direct-HTML template produced zero ingested rows and was not evidence of working ingestion. No production schedule is enabled.
- Local runtimes: LM Studio and Ollama were both used. Ollama models and limitations are recorded above; they are local experiments, not the hosted production models.
- Direct llama.cpp CPU GGUF inference also succeeded, exit 0 and 32 generated tokens; LLAMA_CPP_EVIDENCE.md records the command and version.
- Local Prefect and Dagster both completed source-dated CSV/Delta/DuckDB workflows; neither has a production schedule. Superpowers planning, test-first work and verification skills were invoked in this session.
- **AI-DLC** — tick an "AGENTS.md spec / repo rules" option. Skip "Cursor Rules + PRD workflow" unless actually used. Process: spec-first prompts → persistent `AGENTS.md` → docs-first features → eval gates → evidence-first claims.

## 12. "Anything else about your AI usage?" (free text)

"Additive honesty: every published accuracy/feature claim maps to a measured number or a documented fallback, and the submission copies live in the repo so judges can diff marketing against reality. The demo survives free-tier failure modes on purpose: CPU fallback restores detection when ZeroGPU quota is exhausted, and a dated static market dataset is labelled as such when the government feed is unreachable. Research-only capabilities (RAG, agent loop, streaming, history charts) are described as such and are not attributed to the public web path."

## Selection summary

| Confidently tick | Tick with caveat / verify option text | Skip |
|---|---|---|
| System-first prompting, JSON mode, context trimming, REST RAG, Chroma, Kuzu, LangGraph, MCP (two built / three locally used), YOLO adaptation, eval scripts, Lovable, LM Studio, Ollama, AGENTS.md | Manual contextual prefixes, graph-assisted retrieval, n8n (executed locally, not scheduled), environment-switched model choice | Learned embeddings, semantic chunking, adaptive Agentic RAG, LoRA/PEFT, scheduled production n8n/cron, LangSmith/Phoenix, Bangla RAG benchmark, field-accuracy/95% claims |

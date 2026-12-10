# Portal AI Detail — copy-paste blocks (exact portal sections)

Historical pre-integration paste blocks. Superseded by STATUS.md, AI_NATIVE_BUILD.md and INTEGRATION_EVIDENCE.md. Do not paste obsolete runtime/storage claims below into the current saved draft.

Paste each block into the matching field. Tick list is in `SCORING_MAP.md`.
Honest set only: no Contextual/Semantic/Graph/Agentic RAG, no vector DB, no LangGraph,
no LoRA, no active n8n, no Ollama, no external MCP servers "used".
Scope: production web = Gradio Space; RAG/agent/SSE = REST/local FastAPI.

---

## LLMs / Models Used — tick list (+3 each, max 15)

Tick: **Claude**, **ChatGPT**, **Gemini**, **Qwen**; **Add** → `GLM`.
That is five = 15 points. Do **not** tick Kimi or DeepSeek (no run evidence).

### How & why did you use these LLMs? (+5)

```
ChatGPT/Codex, Claude, Gemini, GLM and Qwen were build-time assistants for spec refinement,
code generation and refactoring; every change was gated by scripted accuracy, JSON-contract,
SSE and identity probes. Runtime: a Groq-hosted open model via an OpenAI-compatible API in
production, and Qwen 3.5 4B in LM Studio locally. The persona is fixed as KrishiBondhu AI,
never the base model. A small local model keeps development cheap and private; the hosted
model gives production reliability.
```

---

## Prompt Usage (+10)

```
System-first role grounding on every call: identity fixed as KrishiBondhu AI, audience
Bangladeshi farmers, explicit language, and an output contract (advise = strict {en,bn} JSON,
no fences). In the REST/local backend, retrieved passages and the curated disease card are
injected as silent context the model must use but not quote back; the public Gradio web path
uses the curated card only. Guardrail rules encode greeting mirroring, garden-vs-field
scoping, safe-dose refusal for garden plants, and a gated developer easter egg. Temperature
is routed by task (0.3 advise / 0.5 agent / 0.7 chat). Prompt assets are runtime code plus
docs/MASTER_PROMPT.md (historical spec) and AGENTS.md (persistent repo rules); there is no
separate prompt-versioning system. Prompt coaching, not hard enforcement.
```

---

## Token Optimization (+10)

### Checkboxes
Tick only **Sliding-window / context trimming**.
Skip the rest (no Graphify/Caveman/Codeburn/LLMLingua caches, no rolling summary, no
cheap-model router, no batching, no KV-cache reuse, no speculative decoding). JSON is
prompt-enforced, so **do not tick "Structured outputs / JSON mode"** unless you accept
describing it as prompt-only.

### Text

```
History is trimmed to 12 messages in REST and to the last six messages (400 characters each)
on the Space path; detections are truncated to top-3; RAG injects at most 2 passages; advise
output is capped with max_tokens and a strict JSON contract; district weather and top-5 prices
are selected and formatted client-side (no LLM summarizer); market rows are cached daily and
weather about 10 minutes; GZip cuts transport bytes, not LLM tokens. No provider prompt
caching, LLMLingua, semantic dedup, rolling summary, cheap-model router, request batching,
KV-cache reuse or speculative decoding. Hosted-vs-local model choice is an environment switch,
not automatic cost routing.
```

---

## Retrieval & RAG (+3 each, max 12)

Tick only **Naive RAG (chunk + embed + retrieve)** and disclose the sparse index in the
details field. Do **not** tick Vector Database, Contextual RAG, Semantic Chunking, Late
Chunking, Graph RAG, Knowledge Graph, Hybrid Search, Rerankers, Agentic RAG, Self-RAG, CRAG
or Query Rewriting/HyDE.

### RAG architecture details (+5)

```
Data: three curated English agronomy seed documents mirrored from the disease knowledge base.
Chunking: overlapping two-sentence windows with manually curated document-level prefixes.
Index: sparse TF-IDF cosine built in memory — lexical vectors, not learned embeddings and not
a vector database. Retrieval: top-2 passages injected silently into /advise and /chat in the
REST/local backend, plus a lightweight crop-to-disease keyword association boost. No graph
database, reranker, hybrid dense search or late chunking. Bangla retrieval is not benchmarked
and can return no passages. The production Gradio web path does not run retrieval.
```

---

## MCP (+20)

Tick **"We built and/or used MCP servers / clients in this build"**.

```
Built 1: krishibondhu-market v1.0.0 (mcp-server/server.py) — read-only tools
get_market_prices, get_price_history, get_health; Stdio JSON-RPC 2.0 plus an experimental SSE
path (GET /sse, POST /messages); Python stdlib only, no third-party MCP SDK; BACKEND_URL
scopes the target backend. Built 2: the public Gradio demo Space is MCP-enabled via
demo.launch(mcp_server=True), exposing its predict/chat/market endpoints over Gradio's MCP
surface. Reuse: the market tools and the REST backend share one /market-prices path, so MCP
and in-process callers see the same live → last-good → dated-dataset fallback. Client/host:
Claude/VS Code MCP host in development. Tools are read-only (no writes, PII or secrets).
External Fetch/competition-KB servers are team-reported only and are not claimed here.
```

---

## Open Source Tools & Libraries (+8)

```
Ultralytics YOLO + PyTorch (detector training and inference), FastAPI/Starlette (REST, SSE,
middleware), Gradio + @gradio/client (Space UI and web adapter), TanStack Start + React 19 +
Vite + Tailwind 4 + Radix/shadcn (web), Recharts (price charts), Hugging Face Hub/Spaces
(weights and hosting), OpenWeather API. The standalone MCP server uses the Python standard
library only. No license claim is made for the upstream public training dataset.
```

---

## Agent Frameworks & Orchestration (+7)

```
Custom orchestration, no framework. api/agent/loop.py runs deterministic keyword intent →
TF-IDF retrieve (top-2) → advise through the shared chat backend → verify (empty/echo check),
returning a node trace from POST /agent/run. One verify pass, no retry; retrieval also runs
inside _chat_messages() during advice assembly. No LangGraph, CrewAI, AutoGen, OpenAI Agents
SDK or other agent framework. Market data comes from the REST backend, not from an MCP tool
call inside the loop.
```

---

## Fine-tuning / Adaptation (+5)

```
Domain adaptation = continued-training a YOLO11x detector (jktk_x.pt, 116 crop-disease
classes) in Google Colab: resumed from our May-2026 backup, 100 epochs, batch 64, imgsz 640,
AdamW lr 0.001, AMP, mosaic/mixup 0.2/copy-paste 0.2/RandAugment. Recorded validation:
mAP50 0.699, mAP50-95 0.686, precision 0.635, recall 0.682. No LoRA/QLoRA, no LLM weight
updates, no distillation and no embedding fine-tuning; LLM behaviour is adapted with system
instructions plus a curated bilingual knowledge base.
```

---

## Evaluation & Quality Measurement (+7)

```
scripts/eval_accuracy.py measures top-1 with explicit coverage-gap accounting: 22/36 = 61.1%
on a small, corn-heavy, web-sourced set at conf 0.25 (banana sigatoka excluded as
out-of-vocabulary). stage_eval.py and test_yolo.py gate model swaps. Scripted probes cover
rice-blast retrieval, the JSON advice contract, SSE [DONE], identity leakage, easter-egg
gating and submission character floors. /admin/stats reports per-endpoint counters and
character-based token estimates. No LLM-as-judge, RAGAS or human panel; audit_submission
35/35 checks formatting and artifacts, not AI quality.
```

---

## Guardrails, Safety & Privacy (+6)

```
Per-IP rate limits (30/min, HTTP 429, no Retry-After) on native /predict, /chat,
/chat/stream and /agent/run; compatibility routes and the Gradio Space are not covered.
Admin routes use a shared X-Admin-Token gate, not multi-role RBAC. Inputs: roles filtered to
user/assistant with content required; images are read in memory (framework multipart temp
spooling possible). Outputs: prompt rules forbid invented pesticide doses for garden plants,
base-model disclosure and off-topic preamble; output is not hard-validated. No
application-managed server archive of chat or uploads; browser localStorage/IndexedDB and
hosted LLM/weather providers still process data. Secrets live only in host secret stores.
CORS is configurable; the public demo uses the permissive default.
```

---

## Frontend AI / Visual App Builders (+1 each, max 5)

Tick **Lovable**. Tick **Cursor Composer / Agent** only if the team confirms Cursor was
actually used; otherwise leave it.

---

## Workflow Automation (+1 each, max 4, n8n bonus +2)

Tick **nothing**. The n8n file is an inactive, import-ready template with no scheduler and a
placeholder endpoint — it is not wired into the AI stack.

---

## Local / On-device LLMs

Runtimes: tick **LM Studio** (+1). Do **not** tick Ollama (runbook only).
Models: **Add** → `Qwen 3.5 4B` (+2). Do not tick others.

```
LM Studio serves an OpenAI-compatible endpoint locally for the full dev path with Qwen 3.5 4B;
production swaps to a Groq-hosted model through the same API shape (environment switch, no
code change). Ollama appears only in a runbook and was never run for this project.
```

---

## Agentic Frameworks Used

Tick **nothing**. The custom loop is described under Agent Frameworks & Orchestration.

---

## AI Development Lifecycle (AI-DLC)

Tick **AGENTS.md spec** only. Do not tick AWS Kiro, BMAD, Spec-Kit, Cursor Rules + PRD,
Cline Memory Bank, Aider, Windsurf or Claude Skills.

### Process notes

```
Spec-first, evidence-gated: docs/ specs precede code; AGENTS.md is the persistent rule set any
agent resumes from; features are docs-first; MASTER_PROMPT.md is the historical one-prompt
definition with approve gates; eval scripts and probes gate claims; submission copies live in
the repo so judges can diff marketing against code. No formal AWS Kiro, BMAD, Spec-Kit, Cline
or Cursor-Rules workflow is claimed — only AGENTS.md conventions.
```

---

## Build a Live /docs Module

Leave **unselected**. We have a live API `/docs` (Swagger) but no shipped frontend `/docs`
page matching the pitch-deck + whitepaper + dashboard brief, so ticking "Yes" would overclaim.

---

## Anything else about your AI usage?

```
Additive honesty: every published accuracy or feature claim maps to a measured number or a
documented fallback. The demo survives free-tier failure modes on purpose: CPU fallback when
ZeroGPU quota is exhausted, and a dated static market dataset labelled as such when the
government feed is unreachable. RAG, the agent loop and SSE are REST/local capabilities and
are not attributed to the public web path. No login, no web voice, no vector DB, no LangGraph,
no LoRA and no active n8n are claimed.
```

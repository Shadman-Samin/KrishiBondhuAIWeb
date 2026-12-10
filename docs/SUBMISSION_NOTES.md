# Submission Notes — KrishiBondhu AI (PentaFarmers)
Copy each section into the matching portal text field. Every section clears its
minimum (verified by `KrishiBondhuVision/scripts/audit_submission.py`).

---

## 1. Prompt Strategy Text (5 pts)

System-first prompting with role grounding: every LLM call opens with a system message
that fixes identity ("KrishiBondhu AI", never the base model), audience (Bangladeshi
farmers), language (English/Bengali label), and output contract (advise = strict
`{"en","bn"}` JSON, no fences). In the REST/local backend, `_chat_messages()` and `/advise`
inject top-2 TF-IDF-retrieved passages as silent background context the model must use but
never quote back; the public Gradio web path uses a curated disease card instead. Retrieval
uses overlapping two-sentence windows with manually curated document prefixes and a keyword
crop→disease boost — not learned embeddings or a graph database. The agent loop runs
intent → retrieve → advise → verify nodes with a trace (deterministic nodes, not a
chain-of-thought prompt),
and temperature is routed by task (0.3 advise for consistency, 0.5 agent, 0.7 chat for
warmth). Few-shot behaviour is encoded as rules, not examples: greeting mirroring
(salam→salam, hi→hi), garden-vs-field scoping (never assume rice farmer), safe-dose
refusal for garden plants, and the Shadman Samin easter egg gated behind direct asks
only. History is capped at 12 messages in REST (the Space uses the last six messages at
400 characters each) and the local path uses `continue_assistant_turn`
with a forced assistant turn so small models stream reliably; the hosted path drops
the hack and uses standard OpenAI-compatible calls.

## 2. Token Optimization Notes (≥50 chars)

History capped at 12 messages; detections truncated to top-3; RAG injects max 2
passages; district weather + top-5 prices are selected and formatted client-side in
`space-client.ts` before they reach the model (no LLM summarizer); GZip middleware (500B
floor, transport bytes not LLM tokens);
advice temps low to shorten outputs; market/weather responses cached (daily / 10-min TTL);
`/health` returns counts only (no inference) — note it still calls the model loader, so the
first call after a restart waits for the weights instead of answering instantly.

## 3. AI-DLC Process Notes (≥100 chars)

We follow a spec-first, evidence-gated lifecycle: feature specs in `docs/` (MASTER_PROMPT,
SUBMISSION_NOTES, ACCESS_NOTE) precede code; repo conventions in `AGENTS.md` act as persistent
rules for any coding agent (single-origin API, lazy model load, inert API key, lint exceptions);
`scripts/` holds eval harnesses (`eval_accuracy.py`, `stage_eval.py`) run before merging model
changes; `MASTER_PROMPT.md` is the one-prompt historical system definition with approve-gated
execution; verification is evidence-first (TestClient checks on `/health`, `/admin/*`, RAG
retrieval, MCP stdio) before any completion claim. `AGENTS.md` + README carry the context an
agent needs to resume — no dedicated PRD, Spec-Kit, Cursor-Rules or Cline workflow is claimed.

## 4. Agent / Orchestration Notes (≥80 chars)

`api/agent/loop.py` runs a bounded decision loop: intent node classifies the turn by keyword
rules (market/disease/weather/general), retrieve node calls the RAG store (top-2 + keyword
boost), advise node reuses the shared `_chat()` backend (hosted/local), verify node rejects
empty/echo replies. The trace (node outputs) returns with every `POST /agent/run` response.
The MCP market server and the REST backend share the same `/market-prices` data path, but the
in-process agent does not call an MCP tool. There is one verify pass and no retry;
`_chat_messages()` retrieves again during advice assembly, so retrieval happens twice per run.

## 5. Fine-Tuning / Adaptation Notes (≥80 chars)

Our vision backbone is a domain-adapted YOLO model (`jktk_x.pt`, 116 crop-disease
classes, conf=0.25, imgsz=640) trained/curated for Bangladeshi crops — the detection
vocabulary is the product's core adaptation, evaluated by `scripts/eval_accuracy.py`
(including documented coverage gaps, e.g. banana sigatoka). LLM behaviour is adapted
via system-instruction tuning (identity, bilingual contracts, greeting and scoping
rules in `_chat_messages()`) rather than weight updates, plus a curated bilingual
knowledge base (`_DISEASE_KB`, RAG seed docs) that grounds outputs without retraining.
No LLM weight updates are made or planned; adaptation is prompt- and knowledge-base based.

## 6. Evaluation & Quality Methods (≥80 chars)

`scripts/eval_accuracy.py` measures YOLO top-1 accuracy with explicit coverage-gap
accounting; `stage_eval.py` + `test_yolo.py` gate model swaps. LLM quality is checked
by scripted probes: RAG retrieval precision (rice-blast query must hit `rice_blast`
chunks — a scripted probe, not a current benchmark result), identity-leak probes (model must say KrishiBondhu AI),
easter-egg gating probes (no unprompted reveal), JSON-contract validation on `/advise`
replies, and SSE stream completion (`[DONE]`) checks. `/admin/stats` token counters
track cost per endpoint; FastAPI TestClient smoke-tests `/health`, `/admin/*`, and
route registration before every milestone claim.

## 7. Guardrails / Safety / Privacy (≥80 chars)

Input: uploads are read into memory per request (framework multipart handling can use
spooled temp files; no application-managed archive); chat history filtered to user/assistant
roles with content required; per-IP rate limits (30/min, HTTP 429, no `Retry-After` header)
on native `/predict`, `/chat`, `/chat/stream`, `/agent/run` only. Output: system prompt
forbids inventing pesticide doses for garden plants (safe general guidance only), forbids
base-model disclosure, gates personal details behind playful refusal, and confines answers
to the asked question — prompt coaching, not hard output validation.
PII: no user accounts stored, no server-side chat archive (browser `localStorage` and
`IndexedDB` are used), admin endpoints gated by a shared `X-Admin-Token` (not multi-role
RBAC), secrets in env/Space Secrets only.
CORS: configurable via `CORS_ORIGINS`; the public demo runs with the permissive
default (`*`) so any client — web or the separately maintained Flutter app — can call it.

## 8. Tunneling Usage Notes (≥80 chars)

Dev/public-preview path: `ngrok http 8000 --domain=surgery-glowworm-lumpish.ngrok-free.dev`
via `start-dev.bat` (single origin through FastAPI :8000; free-tier ~1 Mbps + interstitial
expected). Production (competition demo) retires tunnels: frontend on Vercel plus two
Hugging Face Spaces — a **Gradio demo** (web's AI backend) and a **FastAPI REST** Space
(app integrators) — with hosted LLM for advice/chat, model hot-pluggably auto-downloaded,
and GPU with automatic CPU fallback under free-tier quota limits; free-tier behaviour is
handled in the UI with wake-up/retry/fallback messaging. Tunnel notes stay truthful:
ngrok = dev only; cloud hosts = judging.

## 9. Data Quality Measures (≥80 chars)

DAM market scrape (`api/market.py`) merges bilingual `?L=E`/`?L=B` marquees by row
order with regex parsing, daily cache + rolling `market_history.json` snapshots, and a
three-step degradation when the source is unreachable — last-good in-memory rows, then
the shipped dated dataset, then an empty list. This is best-effort, not a "never 500s"
guarantee: `_save_history()` sits outside the scrape exception handler. Validation:
rows require crop + numeric price + unit; malformed rows drop; history snapshots can
include last-good rows as well as live scrapes; the history endpoint validates crop/days
params. YOLO eval
scripts exclude out-of-vocabulary classes explicitly instead of silently scoring them.
RAG seed docs mirror the curated `_DISEASE_KB` so retrieval and API advice can never
contradict.

## 10. Privacy & Compliance Notes (≥80 chars)

No accounts, no application-managed server-side chat archive, no tracking cookies;
district/weather context is per-request and never logged with identity (audit log stores
path + status + IP only, 500-event ring). Uploaded crop images are processed in-memory;
framework temp spooling and browser `localStorage`/`IndexedDB` persistence still apply.
Secrets (`ADVISE_API_KEY`, `OPENWEATHER_API_KEY`, `ADMIN_TOKEN`) live in `.env` (local,
gitignored) or host Secret stores, never in code or logs. Bengali farmer advisories
include safe-use wording; chemical recommendations defer to local extension officers
where dosage is uncertain.

## 11. Lineage & Observability Notes (≥80 chars)

Every request passes audit middleware (method + path + status into a 500-event ring,
`GET /admin/audit`); counters per endpoint and token-usage estimates (chars/4) served
by `GET /admin/stats`. Agent runs return node traces (`POST /agent/run` → intent,
retrieve docs, advise length, verify verdict). Data lineage: DAM scrape → daily cache
→ history snapshots → API rows → RAG/chat context, each stage timestamped
(`updated_at`, snapshot dates). GZip + request logs aid latency triage; no LangSmith,
Phoenix or dedicated tracing/monitoring integration is present. Availability story: both Spaces run predict/detect on GPU with automatic CPU
fallback (quota-safe), and market prices degrade to the shipped dated dataset instead of
failing — no third-party uptime monitor is configured.

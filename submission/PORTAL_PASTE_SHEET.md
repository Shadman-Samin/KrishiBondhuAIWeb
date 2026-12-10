# Portal Paste Sheet — KrishiBondhu AI (PentaFarmers)

Historical paste checklist. See STATUS.md for the current saved draft, video URL and completion state; do not overwrite the draft with obsolete claims below.

Live portal (2026-11-20): **6/9 required (67%)**, pre-judgment **128/425 (30%)**,
submission **123/215**. **Missing required: Data & AI Provenance, Tooling & IDE, YouTube.**
Draft only — nothing submitted.

Domain **AgriSphere AI** · Challenge **Crop Guardian** · Team 6/6, NRB 1/1, female 1/1.
Exact scoring breakdown: `PORTAL_CRITERIA.md`.

## 1. Story — 30/30 already

Only two fields are missing. Paste body only (no heading/fence):

| Portal field | File | Chars |
|---|---|---:|
| **Data & AI Provenance** (required) | `Data_and_AI_Provenance.txt` | 2788 |
| **Tooling & IDE** (required) | `Tooling_and_IDE.txt` | 759 |

If the pitch still holds the old 651-char text, replace with `Elevator_Pitch.txt` (224).

## 2. AI Detail Usage — 90/232, ~100 pts left

Copy blocks from `PORTAL_AI_DETAIL.md`; remaining ticks/text in `PORTAL_AI_REMAINING.md`.

Already done: prompt (10), tokens (10), LLMs (15), how/why (5), RAG 4 techniques (12),
variable chunking (3), RAG details (5), token tools (6).

Still open: MCP extras (~10), OSS (11), agent (9), fine-tune (7), eval (10), guardrails (9),
frontend (5+2), local (5+2), AI-DLC (8+4), other (1). Skip agentic frameworks, Ollama,
Contextual/Graph RAG, workflow/n8n.

## 3. Data Lifecycle — 0/25 submission + ~80 Basics

Use `PORTAL_DATA_LIFECYCLE.md` verbatim: 5 sources, 3 acquisition methods, 4 formats,
Cache/KV, Recharts, 3 insight types, ngrok, and every text field.

## 4. Build Provenance — 0/20

| Item | Do |
|---|---|
| Tooling & IDE (required, 3) | `Tooling_and_IDE.txt` |
| MCP usage (2) | `mcp-server/MCP.md` summary |
| Prompt Library (5) | paste one template from `PROMPT_LIBRARY.md` |
| IDE/editor (1) | VS Code / Cursor / OpenCode / Claude Code |
| Frameworks (1) | TanStack Start, FastAPI, Gradio, Ultralytics |
| Deployment (1) | Vercel + HF Spaces |
| Context/memory (2) | AGENTS.md + repo READMEs |
| MCP servers (2) | `krishibondhu-market`, Gradio Space |
| MCP tools (2) | 3 read-only market tools |
| MCP permissions (1) | read-only |

## 5. Links — 3/17

Already: GitHub (2), demo (1). Add:
1. `https://hodoly163-krishibondhu-api.hf.space/health` — API health
2. `https://hodoly163-krishibondhu-api.hf.space/docs` — Swagger
3. `https://huggingface.co/hodoly163/krishibondhu-jktk` — model card

Other-links cap is 3. Figma: none, skip.

## 6. YouTube — REQUIRED, hard blocker

No submit without it. Record from `docs/YOUTUBE_SCRIPT.md`, test in incognito, paste real URL.
No placeholder.

## 7. Final checks

- [ ] All 7 Story fields, incl. the two required ones.
- [ ] Data Lifecycle filled; counts stay 0 until Save Draft.
- [ ] AI Detail texts added; no inflated labels.
- [ ] 3 other links added.
- [ ] YouTube real.
- [ ] No secret/token/private URL.
- [ ] No banned claim: 95%, vector DB, lakehouse, LangGraph, LoRA, active n8n, Ollama,
      never-500s, Retry-After, RBAC, Contextual/Graph/Agentic RAG, LangSmith/Phoenix,
      Firebase, web voice.
- [ ] Human clicks Submit.

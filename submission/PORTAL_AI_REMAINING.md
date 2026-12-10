# AI Detail — remaining blocks (paste-ready)

Historical planning artifact. Current saved scores and implemented integrations are recorded in STATUS.md and INTEGRATION_EVIDENCE.md; do not reapply the old remaining-work list below.

Companion to `PORTAL_AI_DETAIL.md` (already-used blocks). Ticks are exact; text is truthful.

## Ticks

| Section | Tick |
|---|---|
| Frontend builders | **Lovable** |
| Local LLM runtimes | **LM Studio** |
| Local models | **Add → Qwen 3.5 4B** |
| MCP transports | **Stdio** + **SSE (legacy/experimental)** |
| MCP servers built | add a **2nd** entry (Gradio Space) |
| AI-DLC frameworks | **AGENTS.md spec** |
| MCP permissions | **Read-only** |
| Agentic frameworks | none |
| Ollama / n8n / Contextual RAG / Graph RAG | none |

## Second MCP server entry

```
Name: krishibondhu-demo
Transport: Gradio / HTTP (demo.launch(mcp_server=True))
Tools: vision predict, chat
```

## MCP clients / hosts

```
Any MCP-capable stdio client can attach; the server is tested over stdio JSON-RPC and a
partial legacy SSE endpoint. No production host is wired in.
```

## MCP reuse / architecture

```
Reuses the same FastAPI market functions and fallback chain (live DAM -> last-good -> dated
dataset); no duplicated scraping logic. Two servers: krishibondhu-market (Stdio, 3 read-only
tools) and the Gradio Space MCP.
```

## Open source tools

```
Ultralytics YOLO/PyTorch (YOLO11x, AGPL-3.0), FastAPI/Starlette, Gradio + @gradio/client,
TanStack Start + React 19 + Vite + Tailwind 4 + Radix/shadcn, Recharts, Hugging Face
Hub/Spaces, Python-stdlib MCP server, Groq OpenAI-compatible API. No LangChain/LangGraph or
agent framework is used.
```

## Agent framework / loop

```
Custom Python loop, not LangGraph/CrewAI/AutoGen: intent classification -> one retrieval pass
-> advise -> one verify pass, returning the node trace. Bounded to one retrieve + one verify,
no retry. Not an autonomous multi-agent system.
```

## Fine-tuning

```
YOLO11x fine-tuned on 116 classes (89 public base + 27 Roboflow terratrendtest/planttest),
100 epochs, imgsz 640, AdamW, AMP, mosaic/mixup. No LLM fine-tuning, LoRA or PEFT.
```

## Evaluation

```
36-image top-1 benchmark: 22/36 = 61.1% at conf=0.25; validation mAP50 0.699,
mAP50-95 0.686, P 0.635, R 0.682. Out-of-vocabulary classes are excluded, not scored.
No LLM eval harness or RAG benchmark.
```

## Guardrails

```
Bilingual prompt rules (identity never disclosed; <=150-word answers on Space; safe-general
pesticide guidance); advice JSON parsed with knowledge-base fallback; market three-step
fallback; 30/min per-IP rate limit with HTTP 429; shared-token admin gate; audit ring.
No content moderation or PII filter.
```

## Frontend builder note

```
Lovable scaffolded the TanStack Start web app; structure, bilingual copy and the Space adapter
were edited in VS Code/Cursor/OpenCode/Claude Code.
```

## Local hardware / quantization

```
LM Studio on a Windows PC with an NVIDIA GPU; Qwen 3.5 4B served at 127.0.0.1:1234 in
OpenAI-compatible mode. Quantization not pinned. The Space uses hosted Groq; local mode is
dev-only.
```

## AI-DLC process notes

```
AGENTS.md + repo READMEs act as the spec and context; the agent loop is
intent -> retrieve -> advise -> verify; prompts are versioned in PROMPT_LIBRARY.md;
verification is script-based (audit_submission.py, eval_accuracy.py) plus live probes.
Not a formal AI-DLC/SDLC toolchain.
```

## Anything else

```
Satellite analysis and soil-lab testing are roadmap only; market prices are national retail,
not district buyer/seller matching; Bangla RAG is unbenchmarked.
```

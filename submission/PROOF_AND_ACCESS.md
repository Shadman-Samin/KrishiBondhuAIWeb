# Proof & Access — KrishiBondhu AI (PentaFarmers)

All links below are public. Probes were performed by the submission controller on **2026-11-20** against read-only public endpoints. They prove **availability and contract shape only — not AI quality, field accuracy or Bengali retrieval performance**.

## Live probe ledger (2026-11-20)

| Target | Result | What it proves |
|---|---|---|
| `https://krishibondhu-ai-web.vercel.app` | 200 | Public web reachable |
| `https://hodoly163-krishibondhu-demo.hf.space` | 200 | Direct Gradio AI Space reachable |
| `https://hodoly163-krishibondhu-api.hf.space/health` | 200, `{"ok":true,"model":"jktk_x.pt","classes":116}` | Model loaded and detector vocabulary reported; first call after a restart waits for the 436 MB weights |
| `https://hodoly163-krishibondhu-api.hf.space/docs` | 200 | FastAPI Swagger UI exposed |
| `https://hodoly163-krishibondhu-api.hf.space/market-prices` | 200, `sources:["dam"]`, 22 rows, `updated_at:2026-11-19` | DAM feed live at probe time with dated national-retail rows |
| `https://github.com/Shadman-Samin/KrishiBondhuAIWeb` | 200 | Public source repo reachable |
| `https://huggingface.co/hodoly163/krishibondhu-jktk` | 200 | Model card reachable (AGPL-3.0) |
| `KrishiBondhuVision/scripts/audit_submission.py` | 35/35 | Character floors + artifact presence — **not** an AI-quality test |

## Reproducible walkthrough (no credentials needed)

1. Open the **web app** → Disease page → upload a clear crop-leaf photo → read the confidence-ranked summary and the EN/BN advice; toggle language.
2. Open the **Chat** page → ask a question in Bangla and in English. Context (district weather + national prices) is folded into the message by the web client.
3. Open the **Marketplace** → observe the price table and the `sources`/date label. If a dated fallback is shown, it is labelled as such and is not today's price.
4. For the API view, open `/docs` (Swagger) and `/health` on the API Space. App-compatible routes (`/disease/detect`, `/assistant/chat`, `/market/prices`, `/weather/forecast`) are documented in `docs/API_FOR_APP.md`.
5. Cross-check the **model card** for the embedded training record, `116` classes, validation metrics and the **AGPL-3.0** licence; cross-check `docs/EVAL_RESULTS.md` for the measured 22/36 top-1 note.
6. Browse the **GitHub repo** for `space-demo/`, `space-api/`, `KrishiBondhuVision/`, `mcp-server/` and `docs/`.

## Admin endpoints (optional, gated)

`GET /admin/stats` and `GET /admin/audit` on the API Space are protected by `ADMIN_TOKEN` (bare request = 403). Request the demo token from the team if a judge needs them; **never paste a token into the portal or a public doc**. Local dev leaves these open when `ADMIN_TOKEN` is unset. No secret, `.env` value or private URL is included in this folder.

## Limits a judge should know before testing

- **Cold start:** both Hugging Face Spaces sleep after roughly 48 h idle and take about 1–2 min to wake; the first scan also loads the 436 MB model (about 10 s when cached, longer if it must re-download). Retry once if you see a wake/quota message.
- **GPU quota:** ZeroGPU has a per-visitor daily limit. The Space's `predict_any` automatically falls back to a CPU path on quota/GPU errors; results are the same but slower. The web client shows retry/wake/quota messaging derived from `space-client.ts`.
- **Contract of the public web:** the Gradio Space returns a detection summary plus EN/BN advice — **no bounding-box payload, no RAG retrieval, no token-streaming chat and no market-history chart** on that path. Full boxes, RAG, SSE streaming and history snapshots belong to the REST/local FastAPI path.
- **Market fallback:** live DAM → last-good in-memory → shipped dated dataset (`sources:["dataset"]`) → `[]`. Dated rows are explicitly labeled. Prices are national retail averages, not district-specific buyer/seller matching.
- **Accuracy honesty:** published validation `mAP50 0.699` is an object-detection metric; the separate small-set top-1 check is `22/36 = 61.1%` on 36 corn-heavy, web-sourced images. Neither is a field-guarantee. No banana-sigatoka class exists. No 95%, BARI validation or pathologist equivalence is claimed.
- **Data retention:** no application-managed server archive of uploads or chats; framework multipart temp spooling, browser `localStorage`/`IndexedDB` and hosted-provider processing still apply.
- **Voice:** Bangla TTS/STT exists only in the separately maintained mobile APK and is device-dependent; it is not a web feature and was not part of these probes.
- **Auth:** a login implementation is being built separately and is **not deployed**; the public demo works anonymously and no login feature is part of this submission.

## Evidence files in the repo

`docs/EVAL_RESULTS.md` (measured eval), `docs/ACCESS_NOTE.md` (judge access), `docs/API_FOR_APP.md` (REST contract), `docs/DEPLOY.md` (deployment log), `docs/MASTER_PROMPT.md` (bootstrap spec), `docs/YOUTUBE_SCRIPT.md` (video shot list), `mcp-server/MCP.md` (MCP disclosure), `KrishiBondhuVision/MODELS.md` (LLM run log). Submission-facing copies are in this `submission/` folder.

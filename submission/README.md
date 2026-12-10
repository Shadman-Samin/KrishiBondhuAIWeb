# Submission Packet — KrishiBondhu AI (PentaFarmers)

Copy-ready content for the *International AI Builders Congress* → **Idea to Unicorn — Preliminary Submission** (due 20 Nov 2026, 11:59 PM GMT+6). This folder is a drafting aid only: **nothing here claims the portal was submitted, and no score is promised.** Every claim below is traceable to repo code, docs or a public probe; where a capability is research/local-only, it is labelled as such.

## Paste order / portal map

1. **Project Name** → `Project_Name.txt`
2. **Elevator Pitch** → `Elevator_Pitch.txt`
3. **Public Summary** → `Public_Summary.txt`
4. **Problem Statement** → `Problem_Statement.txt`
5. **Solution Description** → `Solution_Description.txt`
6. **Data & AI Provenance** → `Data_and_AI_Provenance.txt`
7. **Tooling & IDE** → `Tooling_and_IDE.txt`
8. Click **Save Draft** (links are said to unlock only after the first save).
9. **Demo / Live Links** → verified URLs below (paste after Save Draft).
10. **YouTube Video** → pending; see below. Do not paste a placeholder.
11. Optional scored note fields + checkbox decisions → `SCORING_MAP.md`, `PORTAL_PASTE_SHEET.md`, `AI_NATIVE_BUILD.md`, `DATA_LIFECYCLE.md`, `PROMPT_LIBRARY.md`, `PROOF_AND_ACCESS.md`, `docs/SUBMISSION_NOTES.md`, `docs/MASTER_PROMPT.md`.

Each `.txt` contains **only** the field body — no heading, no code fence, no instructions — so it can be pasted directly.

## Exact character counts (pasteable body, trailing newline excluded)

| Field | File | Characters |
|---|---|---:|
| Project Name | `Project_Name.txt` | 15 |
| Elevator Pitch | `Elevator_Pitch.txt` | 224 |
| Public Summary | `Public_Summary.txt` | 1294 |
| Problem Statement | `Problem_Statement.txt` | 921 |
| Solution Description | `Solution_Description.txt` | 1691 |
| Data & AI Provenance | `Data_and_AI_Provenance.txt` | 2788 |
| Tooling & IDE | `Tooling_and_IDE.txt` | 759 |

If the portal enforces a **maximum** shorter than these bodies, shorten from the end of each paragraph first; do not add new claims. The documented floors (Story/Proof/AI-Build/Data-Lifecycle) are cleared by these lengths.

## Demo / Live Links — paste after first Save Draft

```
https://krishibondhu-ai-web.vercel.app
https://hodoly163-krishibondhu-demo.hf.space
https://hodoly163-krishibondhu-api.hf.space/health
https://hodoly163-krishibondhu-api.hf.space/docs
https://github.com/Shadman-Samin/KrishiBondhuAIWeb
https://huggingface.co/hodoly163/krishibondhu-jktk
```

Label them, e.g. `Web app`, `Direct AI demo`, `API health`, `API docs (Swagger)`, `GitHub repo`, `AGPL-3.0 model card`. All six were probed public on 2026-11-20 (see `PROOF_AND_ACCESS.md`). Admin endpoints (`/admin/stats`, `/admin/audit`) are token-gated — request the token from the team; never paste a secret into the portal.

## Domain / challenge dropdowns (confirmed)

Select **AgriSphere AI** for the domain and **Crop Guardian** for the challenge; both are already shown as selected in the portal. If the final form renames or reorders them, choose by meaning and note the mismatch in the free-text box.

## YouTube Video — pending (external blocker)

No final public URL exists yet, so **no pasteable YouTube file is included**. When the video is uploaded (unlisted is fine, link tested in an incognito window), paste its URL into the YouTube field. Use the shot list and description in `docs/YOUTUBE_SCRIPT.md`; keep the script's truth rules (illustrative scenario labelled, no testimonial implication, no mock screens shown as live, market fallback narrated as dated, no English voice-over on Bangla TTS). Title suggestion: `KrishiBondhu AI — bilingual farming assistant — Idea to Unicorn`. The video's voice/speech claims apply to the separately maintained mobile APK and are device-dependent — do not restate them as web features here.

## Final checklist

- [ ] Seven `.txt` bodies pasted verbatim into the matching Story fields.
- [ ] Save Draft clicked; Demo/Live Links pasted afterwards.
- [ ] Domain/Challenge chosen from options actually shown; no invented option.
- [ ] YouTube URL pasted once uploaded and verified in incognito; no placeholder left.
- [ ] Optional note fields filled using `AI_NATIVE_BUILD.md`, `DATA_LIFECYCLE.md`, `PROMPT_LIBRARY.md`, `PROOF_AND_ACCESS.md`.
- [ ] No secret, token, `.env` value or private URL anywhere in the portal.
- [ ] No "95% accuracy", BARI validation, LoRA, vector DB, LangGraph, active n8n, Firebase login, or web voice claim in pasted text.
- [ ] Verify payload once more before the final submit; submission itself is a human action.

## Known limitations (why some boxes are deliberately left unticked)

- Production web = Gradio Space with a curated disease card + one strict-JSON LLM call and CPU fallback; **no RAG retrieval, no bounding boxes, no market-history chart, no token-streaming chat** on that path.
- RAG, the agent loop, SSE streaming and history charts exist in the REST/local FastAPI path only; Bangla retrieval is **not benchmarked**.
- No learned embeddings/vector DB/graph DB/LoRA/LangGraph; n8n file is an inactive template; market refresh is a demand-driven daily cache, not a cron job.
- Published eval: 22/36 = 61.1% top-1 on a small corn-heavy web-sourced set; model-card validation mAP50 0.699 is a different metric. `audit_submission.py` = 35/35 checks character floors and artifact presence, **not AI quality**.
- No application-managed server archive of uploads or chat; framework temp spooling, browser `localStorage` chat and `IndexedDB` scan images still exist.

# KrishiBondhu AI — Congress Day Finale Package

**Event:** International AI Builders Congress 2026 — Grand Finale, 26 December 2026, Daffodil International University, Ashulia, Dhaka
**Team:** PentaFarmers · **Slot:** 5 minutes = 1 min transition + **3:00 pitch** + 1 min immediate scoring · then judge Q&A
**Flow:** problem → solution → live demo → AI depth → impact
**Live app:** https://krishibondhu-ai-web.vercel.app/login

Everything in this folder is the competition-day kit: a timed 3-minute script, a timed slide deck, a separate team briefing/Q&A guide, the demo upload image, verified live captures, and preview renders of the deck. All live claims were verified on **25–26 December 2026** against the deployed web app and the Hugging Face API Space. Read time-varying values (weather, confidence, quotations) from the screen on the day.

---

## 1. What is in this folder

| Path | What it is | Use on the day |
|---|---|---|
| `01_Presentation_Script_3min.md` | Word-for-word 3:00 script (≈375 spoken words + values read from screen), second-by-second cues for the Speaker and Operator, one-screen cue card, fallback lines A–H, spoken-word ledger, evidence table | Speaker + Operator rehearse from this; keep the cue card on the lectern |
| `02_Team_Briefing_and_QA_Guide.md` | Internal team briefing: 30-second explanation, screen-by-screen product tour, architecture, honest implemented/partial/planned ledger, AI stack in plain English, data sources, live verification log, privacy, limitations, rubric talking points, **38 judge Q&As**, claims-to-say / never-say, pre-walk checklist, incident playbook | **Team only — do NOT project or hand to judges.** Use to prepare and to answer Q&A |
| `03_KrishiBondhuAI_CongressDay_Finale.pptx` | 9 slides at 13.333 × 7.5 in (16:9): **slides 1–6** timed to the 3:00 script; **slides 7–9** appendix A (evidence sheet), B (boundaries), C (backup captures) **hidden from the slide show**. Speaker notes on every slide contain the spoken lines, click cues and fallback lines | Present in Slide Show mode |
| `demo_assets/rice_blast.jpg` | The verified stage upload sample (Rice Blast). Do **not** bring `tomato_late_blight.jpg` or `corn_rust__01.jpg` to the stage — they produced mismatched/empty API results in our probes | Copy to the Desktop before the slot |
| `screenshots/` | 8 raw verified live captures (see §3) | Backup evidence for Q&A and source for Appendix C |
| `slides/slide_01.png` … `slide_09.png` | 1920 × 1080 preview renders of every deck slide (rendered with LibreOffice; the PPTX is the editable master) | Quick review, print backup, or recovery if PowerPoint is unavailable |

**No secrets here:** no `.env` values, API keys, admin tokens, or account credentials. URLs in the guide are public app/Space/repo addresses.

---

## 2. Run of show (180 seconds)

| Clock | Screen / action | Beat | Deck slide |
|---|---|---|---|
| 0:00–0:18 | Deck | **Problem:** three disconnected answers; one confident wrong guess can cost a season | 1 · Problem |
| 0:18–0:36 | Deck → browser at "live" | **Solution:** one evidence-first field assistant; "when evidence is weak or missing, it says so"; Alt+Tab at ≈0:31–0:33 | 2 · Solution |
| 0:36–1:18 | **Live web app** | Click showcase `সবজি চাষি` (Rajshahi · Tomato · 1 acre) → `/dashboard` → toggle EN → Today's Brief (3 evidence checks: no exact tomato quote, live Rajshahi weather, no scan yet) → **Disease Detection → Upload photo → `rice_blast.jpg`** → Rice Blast, read model confidence from screen + "Needs review" warning | 3 · backup capture |
| 1:18–2:00 | **Live web app** | **AI Advisor → Agent** → paste `Check district weather and market prices for tomato before selling` → Enter → read Rajshahi forecast from screen + "No matching market quotation is available" + Agent activity | 4 · backup capture |
| 1:56–2:00 | Back to deck | Operator Alt+Tabs to PowerPoint → Slide 5 | 4 → 5 |
| 2:00–2:36 | Deck | **AI depth:** AI does the judgment, deterministic code holds the trust line; 61.1% top-1 on a small 36-image web test set — **not field accuracy** | 5 · AI & technical depth |
| 2:36–3:00 | Deck | **Impact + close:** live today, free, Bangla/English; B2B2C licensing to validate with two district pilots (hypothesis, no fake traction); closing line | 6 · Impact / close |
| 3:00 | Stop | "Thank you." Leave Slide 6 up. Do not close the deck. | — |

**Hidden appendix slides (Q&A and failures only):**

- Type `7`, `8`, or `9` then **Enter** in PowerPoint Slide Show (or right-click → **See All Slides**). They are deliberately skipped by the normal Next arrow.
- **Appendix A (slide 7):** live evidence sheet with exact probes and boundaries.
- **Appendix B (slide 8):** what we do **not** claim — read before Q&A.
- **Appendix C (slide 9):** four verified captures (Today's Brief, rice blast, Agent reply, Marketplace dated snapshot) for network failure.

---

## 3. Verified captures (`screenshots/`)

| File | Shows | Date verified |
|---|---|---|
| `01_dashboard_todays_brief.png` | Showcase Tomato farm, Rajshahi, English UI; Today's Brief with 3 evidence items (no exact tomato quote, live weather 19.63°C / 54% at capture, no saved scan) | 25 Dec 2026 |
| `02_disease_rice_blast.png` | `rice_blast.jpg` result: **Rice Blast, 96% model confidence**, "Needs review" / "not diagnostic accuracy or a confirmed diagnosis" warning, coverage note, AI guidance | 25 Dec 2026 |
| `03_agent_weather_market_nomatch.png` | AI Advisor in **Agent** mode: Rajshahi live forecast (Cloudy, rain chance 0%, daily rows from 2026-12-26) + "No matching market quotation is available. These are quotations, not buyer offers or predictions of future prices." + Agent activity | 26 Dec 2026 |
| `04_market_dated_snapshot.png` | Marketplace: "Dated snapshot / fallback", `dataset`, Report date 15 May 2026 | 26 Dec 2026 |
| `05_chat_advisor_reply.png` | AI Advisor Chat reply to a tomato-leaf question | 25 Dec 2026 |
| `06_weather_rajshahi_bn.png` | Weather screen in Bangla (Rajshahi) | 25–26 Dec 2026 |
| `07_soil_entry_bn.png` | Soil Analysis entry screen in Bangla | 25–26 Dec 2026 |
| `08_marketplace_breakeven.png` | Observed price history ("Not enough compatible history yet.") + Break-even & net proceeds calculator | 26 Dec 2026 |

---

## 4. Demo-day quick start

**T-1 h — pre-warm in an incognito/separate browser profile, then close it**
- Open the live web app, click the showcase profile, upload `demo_assets/rice_blast.jpg`, open AI Advisor → Agent and run the prompt once. This wakes the Hugging Face Spaces.
- Do **not** pre-run the scan in the actual demo profile: a saved scan changes Today's Brief item 3 from "Add an observation if symptoms appear" to "Review the saved crop observation."

**T-10 min — clean demo browser**
- Fresh window at `https://krishibondhu-ai-web.vercel.app/login` (opens in Bangla; three showcase profiles visible). Demo profile should have no saved scans. No login credentials are needed.
- Copy `demo_assets/rice_blast.jpg` to the Desktop.
- Copy prompt to clipboard: `Check district weather and market prices for tomato before selling`
- Browser zoom 110–125% if the projector is far; confirm sidebar items and "Upload photo" remain visible.
- Open `03_KrishiBondhuAI_CongressDay_Finale.pptx` in Slide Show mode; confirm slide 1 is on screen and the appendix slides are skipped with the Next arrow.
- Phone hotspot standby; notifications off; charger connected.

**On stage**
1. Slide 1 → Slide 2; at "Let me show you, live" (≈0:31–0:33) Alt+Tab to the browser.
2. Click the second showcase profile `সবজি চাষি` (Rajshahi · Tomato · 1 acre); wait for `/dashboard`; toggle `EN` if needed; pause while Today's Brief populates.
3. On "Now the leaf" (≈0:52): **Disease Detection → Upload photo → Desktop `rice_blast.jpg`**. Leave the result on screen.
4. At 1:18: **AI Advisor → Agent → click message box → Ctrl+V → Enter**. Leave the reply and Agent activity on screen.
5. At ≈1:56: Alt+Tab to PowerPoint → Slide 5. Advance to Slide 6 at 2:36. Stop at 3:00 on "Thank you."

**If something fails:** use the fallback lines in `01_Presentation_Script_3min.md` §5 and Appendix C captures. Say "verified run", never "live". If today's live data differs (e.g., a real tomato quotation appears or a different confidence shows), read it from the screen instead of forcing the script — fallback D/F cover this.

---

## 5. Accuracy guardrails (run through the whole package)

**Say (and show):**
- Rice Blast at **96% model confidence** on this sample; **confidence is not diagnostic accuracy**, and the screen always adds "Needs review".
- **22/36 = 61.1% top-1** on a small 36-image web-sourced test set at conf 0.25; checkpoint val mAP50 **0.699** — **not field accuracy**.
- **116 classes** in KrishiDrishti-11X (YOLO11x); weights `hodoly163/krishibondhu-jktk`; Ultralytics components **AGPL-3.0**.
- **Live** district weather for 64 districts (OpenWeather); **39 paths** in the live REST API OpenAPI (not 39 finished products).
- Market API is **live**, but the data served during our probes was the dated reference dataset, labelled **"Dated snapshot / fallback"**, report date **15 May 2026**; no crop-price substitution; **no forecast** (`status: "unevaluated"`).
- Agent mode: bounded plan → read → reflect (≤6 tool steps / ≤4 rounds); read tools `read_farm`, `get_weather`, `get_market_prices`; farm edits only **proposed** and validated/applied in the browser with Undo; reminders, schedules, purchases, messaging, deletion and arbitrary code are refused.
- **AI:** fine-tuned vision detector; hosted bilingual LLMs behind a two-provider router (round-robin/failover — Groq primary, OpenRouter backup per deploy docs); lexical TF-IDF + graph boost RAG on the FastAPI path only; curated KB strings in the Gradio web path; **no LLM fine-tuning / no LoRA**.
- **Deterministic:** Today's Brief rules, freshness labels, no-substitution matching, break-even arithmetic, JSON/Zod/allow-list validation, fail-closed agent.
- **Business model is a hypothesis:** B2B2C licensing to input dealers, cooperatives and development programmes, to be validated with two district pilots. No users, revenue, partners or pilots to claim.
- **AI assistance disclosed:** team used AI coding agents under human direction; the team owns the design, verification and every claim.

**Never say:**
- "96% accurate", "confirmed diagnosis", "field accuracy", "95% accuracy", "validated in the field".
- "Live market prices today", "today's official price", "we have a DAM partnership", "price forecast".
- "Lab-tested soil" or "fertilizer prescription" (soil agronomy is unverified sample data; area lookup boundaries from OSM/OCHA COD-AB).
- "Satellite analytics", "yield prediction", "web voice assistant" (voice is in the separately maintained Android app; satellite/soil-analyze routes are stubs).
- "Autonomous agent", "sends reminders", "runs your farm", "we trained our own LLM / LoRA".
- "Real community marketplace" (sample listings; browser-local only).
- "Enterprise-grade / bank-grade security" (demo-grade posture; farmer APIs do not verify Firebase tokens; admin routes token-gated; 30/min per-IP limits on `/predict /chat /chat/stream /agent/run`).
- Any invented users, revenue, partners, awards, TAM numbers or judge scores. Do not mention model/provider names to farmers; product identity is **KrishiBondhu AI**.

**Do not present local uncommitted work as deployed:** the working tree has uncommitted edits to `KrishiBondhuWeb/README.md`, `src/lib/market-intelligence.ts`, `src/routes/dashboard/marketplace.tsx`, `tests/market-intelligence.test.ts`, `docs/PORTAL_SUBMISSION.md`, `docs/SUBMISSION_NOTES.md`. Those are **not** part of the deployed public demo. The deployed Marketplace (Latest prices, observed history, break-even calculator, Community Board) was verified live.

---

## 6. Slide design notes

- Palette: deep pine `#07110D` background, `#0E1F18` panels, emerald `#4ADE80` accents, amber `#F3B84B` for limits/fallback, off-white `#F1F7F3` text. No stock-template gradients or card shadows.
- Type: **Bahnschrift** display, **Segoe UI** body, **Consolas** labels, **Nirmala UI** for Bangla runs (all standard Windows fonts, so PowerPoint should render close to the previews).
- Signature anchor: the **time-true timeline strip** at the bottom of slides 1–6, with segment widths proportional to seconds (18 / 18 / 84 / 36 / 24 = 180 s) and the current beat highlighted. It shows judges where we are without extra chrome.
- Handout/preview renders in `slides/` were produced from the PPTX with LibreOffice; the PPTX was visually checked slide by slide at 1920 × 1080 on 26 Dec 2026 (titles, overlaps, card overflow, screenshot legibility, contrast, timing consistency). If tiny font-metric shifts occur in Microsoft PowerPoint, the layout has been checked to keep spare room.

---

## 7. Verification performed on this package (26 Dec 2026)

- **Live:** web login → showcase profile → dashboard → Today's Brief; `rice_blast.jpg` upload on the web; Agent prompt on the web; Marketplace; and direct API probes: `/health` → `{"ok":true,"model":"jktk_x.pt","classes":116}`, `/predict` rice blast `0.8961`, `/openapi.json` 39 paths, `/api/v1/market/health` 527 rows `is_fallback:true`, `/agent/task` tool run / proposed edit / reminder clarification, `/market-prices/forecast` `unevaluated`, `/api/v1/market/prices/history` empty.
- **Deck:** 9 slides, all with speaker notes; slides 7–9 have hidden flag (`show="0"`) and are skipped by PDF export (6 timed pages); every shape within slide bounds; rendered to PNG with LibreOffice and inspected at 1920 × 1080; overlaps found in an earlier draft were fixed; final package rebuilt.
- **Docs:** script timings/word counts reconciled with notes (≈375 spoken words + read values); screenshot references matched to files; no secret-like strings or keys in any deliverable.

**Limitations:** the free-tier Spaces can be cold or quota-limited on the venue network — pre-warm in a separate profile and rely on screenshot fallbacks only when needed. Live values (weather, forecast, confidence, market rows) may change by the minute; read them from the screen. Assistant replies are generated by hosted LLMs and can still be wrong — the guardrails reduce and label error; they do not eliminate it.

*Sources: `AGENTS.md`, `docs/DEPLOY.md`, `docs/EVAL_RESULTS.md`, `docs/agent-mode.md`, `docs/DATA_SOURCES.md`, `docs/PORTAL_SUBMISSION.md`, and live probes run 25–26 December 2026.*

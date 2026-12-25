# KrishiBondhu AI — Congress Day Finale: 3:00 Live Script

**Event:** International AI Builders Congress 2026 — Grand Finale, 26 December 2026, Daffodil International University, Ashulia, Dhaka.
**Team:** PentaFarmers · **Format:** 3:00 pitch, hard cap (5-minute slot = 1 min transition + 3 min pitch + 1 min scoring). Presentation flow: **problem → solution → live demo → AI → impact**, then judge questions.
**Live URL:** https://krishibondhu-ai-web.vercel.app/login
**Deck:** `03_KrishiBondhuAI_CongressDay_Finale.pptx` — slides 1–6 are timed to this script; appendices A–C (slides 7–9) are hidden backup for Q&A and demo failure. In Slide Show, jump to a hidden appendix by typing its number (`7`, `8`, or `9`) then **Enter** (or right-click → **See All Slides**).

> **Delivery target:** 375–390 spoken words in 180 seconds (≈ 130–140 wpm in talking segments, with built-in silent gaps for clicks and inference). Rehearse with a stopwatch; stop at 2:50–2:58.

---

## 1. Role card (assign before the slot)

| Role | Person | Owns | Does NOT do |
|---|---|---|---|
| **Speaker** | ________ | The 3:00 narrative, the clock, the closing line | Touch the laptop while demoing |
| **Operator** | ________ | Browser clicks, upload, copy-paste prompt, Alt+Tab to deck at 2:00 | Speak over the speaker |
| **Timekeeper / backup** | ________ | Silent cards at **1:00**, **2:00**, **2:35** ("30s"). Keeps Appendix C ready. Answers Q&A if asked | Interrupt unless the speaker loses the thread |

One speaker is strongly recommended: a hand-off costs 2–4 seconds and adds a failure point. The Operator drives the live demo.

---

## 2. Pre-stage setup (T-15 min and T-3 min)

**Browser (demo profile — clean state):**
1. Open Chrome/Edge at https://krishibondhu-ai-web.vercel.app/login in a **fresh window** (or clear site data). It opens in Bangla; that is expected.
2. Confirm the page shows the three **Quick showcase** profiles. You will click the second one: `সবজি চাষি` (Rajshahi · Tomato · 1 acre).
3. Copy `rice_blast.jpg` from `CongressDayFinale/demo_assets/` to the **Desktop**. File picker should open on Desktop.
4. Copy the Agent prompt to the clipboard: `Check district weather and market prices for tomato before selling`
5. Set browser zoom to **110–125%** and test that the sidebar and "Upload photo" button are still visible. Rehearse once.
6. **Do NOT pre-run the scan in the demo browser profile.** A saved scan changes Today's Brief item 3 from "Add an observation if symptoms appear" to "Review the saved crop observation." If you want to pre-warm the Space, use an incognito/separate browser profile and close it afterwards. (Pre-warming is still recommended — see §8.)

**Presentation:**
1. Open `03_KrishiBondhuAI_CongressDay_Finale.pptx` in **Slide Show** mode on the projector; slide 1 on screen.
2. Check laptop audio/display mirroring; phone hotspot on standby; charger connected; notifications off (Focus Assist / Do Not Disturb).
3. Keep `CongressDayFinale/demo_assets/` and the deck on the Desktop as a second copy.

**Rehearsal sanity check for Today's Brief (dashboard):**
- Item 1 — "Verify market evidence before a sale": *"No exact profile-crop quote is available…"* (on 25–26 Dec 2026, no exact Tomato match; the product refuses to substitute).
- Item 2 — "Review district weather before field work": Rajshahi current temperature/humidity.
- Item 3 — "Add an observation if symptoms appear": no saved scan in this browser.
- Footer: *"Priorities identify evidence to review; they are not crop-risk scores or treatment instructions."*

---

## 3. Run of show (exact timings, words, and clicks)

### 0:00–0:18 · SLIDE 1 · PROBLEM (18s)

**SPEAKER:**
> Right now, a farmer in Rajshahi sees brown spots on a rice leaf. One app names a disease. Another shows rain. A trader quotes a price. Three answers — none connected, none saying how sure they are. For a smallholder, one confident wrong guess can cost a season.

**OPERATOR:** Slide 1 on screen. Hands off the laptop. Do not switch to the browser yet.

---

### 0:18–0:36 · SLIDE 2 · SOLUTION (18s)

**SPEAKER:**
> KrishiBondhu AI connects them into one evidence-first field assistant: scan a leaf, understand the farm, check weather and market — in Bangla or English. When the evidence is weak or missing, it says so. Let me show you, live.

**OPERATOR:** On **"Let me show you, live"** (≈ 0:31–0:33), Alt+Tab to the browser at `/login`. Do not click until the speaker says the first line below.

---

### 0:36–1:18 · LIVE DEMO, PART 1 · SLIDE 3 (backup) · 42s

**SPEAKER:**
> One click signs us into a demo tomato farm in Rajshahi. Today's Brief gives three evidence checks, not risk scores. It refuses to borrow another crop's price: no exact tomato quote. District weather is live — **[read temperature and humidity from screen]**. Now the leaf.

**OPERATOR (in this order):**
1. Click the second showcase profile: `সবজি চাষি` / `রাজশাহী · টমেটো · ১ একর` (do **not** type any credentials).
2. Wait for `/dashboard`.
3. If the interface is in Bangla, click the top-bar language button (`বাং`/`EN`) once to switch to English.
4. Pause 2–3 seconds for Today's Brief to populate. Stay still while the speaker covers items 1–3.
5. On **"Now the leaf"** (≈ 0:52): click **Disease Detection** in the sidebar → click **Upload photo** → choose `rice_blast.jpg` on the Desktop → Open.

**SPEAKER (as the upload and inference run, ≈ 8–12 s):**
> Uploading a real sample. Our detector, KrishiDrishti-11X, covers 116 crop-disease classes.

*(Pause. Do not fill the inference gap with chatter; let the result land on screen.)*

**SPEAKER (when the result card appears):**
> Rice blast, **[read the confidence shown on screen]** model confidence. And right beneath it, what matters: "A model score is not a confirmed diagnosis — check with a local extension officer."

**OPERATOR:** Leave the result on screen through the end of the line. Do not scroll. Wait for the speaker's next cue.

- Verified on 25–26 Dec 2026: the sample returned **Rice Blast, 96% model confidence** in the web app (Gradio Space path) and `rice blast` at **0.8961** on the REST Space `/predict`. The "Needs review" warning and the "Banana sigatoka is outside its class coverage" line are part of the result UI. Read the number from the screen — hardware paths can vary in the second decimal.
- Guidance panel below the warning (observed): removal/burning of infected plants, neem oil 5 ml/L every 5–7 days, Tricyclazole 75 WP 0.6 g/L option. **Do not read pesticide instructions aloud**; let them stay on screen. Q&A covers the prescription guardrail.

---

### 1:18–2:00 · LIVE DEMO, PART 2 · SLIDE 4 (backup) · 42s

**OPERATOR (start immediately at 1:18):**
1. Click **AI Advisor** in the sidebar.
2. Click the **Agent** pill (not Chat). The placeholder changes to "Tell me what to do for your farm…".
3. Click the message box → **Ctrl+V** (prompt: `Check district weather and market prices for tomato before selling`) → **Enter**.

**SPEAKER:**
> Advice is useful; acting on the wrong fact isn't. In Agent mode, I ask it to check weather and tomato prices before selling. Watch what it reads before it answers.

*(Pause one breath while the Agent runs — typically 2–8 s. Do not narrate the spinner.)*

**SPEAKER (when the reply appears):**
> Two live tool reads: Rajshahi's forecast — **[read condition, rain chance, and temperature range from screen]**; and the market — "No matching market quotation is available." It does not substitute chili or potato. These are quotations, not predictions. Every step is visible under Agent activity. Farm changes? It only proposes them; my browser validates, applies, and can undo.

**OPERATOR:** When the reply and **Agent activity** card appear, optionally click **Steps and sources** only if the reply card is compact — otherwise leave it closed. At ≈ **1:56**, Alt+Tab back to PowerPoint and go to **Slide 5** so it is up at 2:00.

- Verified live on 26 Dec 2026 (web UI + REST API): reply *"Rajshahi — OpenWeather forecast; Cloudy; rain chance 0%"* with daily rows starting 2026-12-26 (18–28°C), plus *"Available market quotations: No matching market quotation is available. These are quotations, not buyer offers or predictions of future prices."* Agent activity listed **plan → get_weather → get_market_prices**.
- The UI wording is "Agent activity → Steps and sources" (not "trace"). Use the word "trace" only in Q&A.
- The Agent is not applying anything to the farm for this prompt. Its reply mode is a tool read (`response_mode: "tools"`).

---

### 2:00–2:36 · SLIDE 5 · AI & TECHNICAL DEPTH (36s)

**SPEAKER:**
> Under the hood, AI does the judgment; deterministic code holds the trust line. Vision: YOLO11x, 116 classes on Hugging Face ZeroGPU with automatic CPU fallback. Language: hosted bilingual LLMs behind a two-provider router with failover. Retrieval: TF-IDF chunks plus a crop–disease–treatment graph boost on our API path. Guardrails: JSON schemas, numeric and unit checks, fail-closed agent actions. And we measure honestly: 61.1 percent top-one on a small 36-image web test set — not field accuracy.

**OPERATOR:** Slide 5 on screen from 2:00. Advance to Slide 6 on the speaker's cue at 2:36. No browser.

- If behind schedule, cut the **Retrieval** sentence only (it is the least essential to a non-technical panel). Keep the number "61.1 percent … not field accuracy."
- If ahead of schedule, do not add words; slow down and land the last sentence.

---

### 2:36–3:00 · SLIDE 6 · IMPACT, VIABILITY, CLOSE (24s)

**SPEAKER:**
> Today it's live on the web, free, in Bangla and English. Our path to revenue is B2B2C: license it to input dealers, cooperatives, and development programs — to validate with two district pilots. A farmer cannot afford a confident guess. KrishiBondhu AI shows its work — so the next decision stays in the farmer's hands. Thank you.

**OPERATOR:** Slide 6 on screen at 2:36. After "Thank you", leave Slide 6 up. Do not close the deck or browser; judges may ask to see it again.

---

## 4. One-screen cue card (print this)

| Time | Slide / Screen | Speaker beat | Operator |
|---|---|---|---|
| 0:00 | 1 · Problem | Three answers, not connected; a season at risk | Hands off |
| 0:18 | 2 · Solution | One evidence-first assistant; "it says so"; "Let me show you, live" | Alt+Tab to browser at "live" |
| 0:36 | Live: Dashboard | "One click… demo tomato farm" → Today's Brief | Click `সবজি চাষি` → `/dashboard` → toggle EN |
| 0:45 | Live: Dashboard | "Three evidence checks, not risk scores" → no exact tomato quote → read weather | Stay still; let Today's Brief load |
| 0:52 | Live: Disease | "Now the leaf." → "Uploading a real sample… 116 classes" | Click Disease Detection → Upload photo → `rice_blast.jpg` |
| 1:05 | Live: Result | Rice blast + **[confidence]** + "not a confirmed diagnosis" | Wait; don't scroll |
| 1:18 | Live: Advisor | "Advice is useful; acting on the wrong fact isn't." | AI Advisor → Agent → paste prompt → Enter |
| 1:28 | Live: Agent reply | Read forecast + "No matching market quotation"; no substitution; quotations not predictions; browser validates/applies/undo | Wait; optionally open Steps and sources |
| 1:56 | Back to deck | — | Alt+Tab → Slide 5 |
| 2:00 | 5 · AI depth | YOLO11x / ZeroGPU→CPU; 2-provider LLM router; TF-IDF + graph boost (API path); schemas/checks/fail-closed; 61.1% top-one on 36 web images — not field accuracy | Slide 5; advance at 2:36 |
| 2:36 | 6 · Impact & close | Live, free, BN/EN; B2B2C path; two-district pilot validation (hypothesis); closing line | Slide 6; leave up |
| 3:00 | STOP | "Thank you." | Hold; Q&A |

---

## 5. Fallback lines (say them calmly — never apologize twice)

**A. Browser slow / login or dashboard not ready by 0:50:**
> "The live app is waking on the venue network. The verified run is on screen — and the point is the same."
→ Operator Alt+Tabs to the deck and opens **Slide 3** (capture of the live result), or **Appendix C** for the dashboard capture. Continue the script from "Our detector, KrishiDrishti-11X, covers 116 crop-disease classes…" using the screenshot. Do not claim the fallback is live.

**B. Upload/result not back by ≈ 1:10:**
> "The vision service is still waking. This is the same sample from our verified run."
→ Operator shows **Slide 3** (rice blast capture). Read the warning line from the slide: "A model score is not a confirmed diagnosis — check with a local extension officer." Then go to the AI Advisor step if the site is responsive; if not, show **Slide 4**.

**C. Agent reply fails or times out (use at ≈ 1:40):**
> "The Agent service is waking on the venue network. The principle is on screen: it reads the live district forecast and the market first — and when no tomato quotation matches, it says so instead of swapping in another crop."
→ Operator shows **Slide 4** (Agent capture). Skip straight to "These are quotations, not predictions…" if the slide is up, then move to Slide 5 at 2:00.

**D. The Agent finds a quotation instead of "No matching":**
> Read it from the screen: "It found **[crop]** at **[price]** per **[unit]** in **[market]**, reported **[date]**. It shows the date and source so I can judge freshness." Then: "These are quotations, not predictions. Farm changes? It only proposes them; my browser validates, applies, and can undo."

**E. Today's Brief shows a saved scan (Review the saved crop observation):**
> "It even remembers an earlier observation on this device and asks me to review it before treatment — saved scans are not linked to a field." Then continue with the market and weather items as shown.

**F. A different result class or confidence appears:**
> Do not argue with the screen. Say: "The model reports what it sees with a confidence score, and always attaches 'Needs review' — because that score is not diagnostic accuracy." Continue. If the result is clearly wrong, show **Slide 3** as the verified run and say: "This is from our verified run."

**G. Everything is down (venue Wi-Fi + hotspot fail):**
> "I'll use our verified captures from last night."
→ Operator opens **Appendix C** (or Slide 3/4) and the speaker delivers the same beats from the screenshots. The 3-minute flow and claims stay identical; never pretend a screenshot is live.

**H. Running long at 2:00:**
Cut only the Retrieval sentence and the ZeroGPU phrase on Slide 5; keep the 61.1% honesty line and the close. At 2:45, if not on Slide 6, jump to the close immediately.

---

## 6. Why the demo is ordered this way (for rehearsal understanding)

1. **Login via showcase profile** — no credentials on stage, no account creation; shows a real farmer-shaped profile (Rajshahi / Tomato / 1 acre, marked demo).
2. **Today's Brief** — within ten seconds the panel sees the product's thesis: prioritised evidence checks, explicit unknown ("no exact tomato quote"), live weather. It is deterministic workflow logic, not AI guesswork.
3. **Rice blast scan** — the strongest visual moment; one upload produces a bounding box, a confidence bar, *and the "Needs review" honesty block*. That block is the differentiator.
4. **Agent mode** — proves the assistant reads live tools before it speaks and can say "no matching quotation". The tool read is verified live; the assistant's proposed edits (verified separately via API) are explainable in Q&A without spending stage time.
5. **Slide 5** — names the AI stack in plain terms and volunteers the weakest number (61.1%) before judges ask. Credibility, not hype.
6. **Slide 6** — live, free, bilingual; a clearly labelled business hypothesis (not fake traction); a human closing line.

---

## 7. What the speaker must NOT say (even if a judge pushes)

- Do not call the market data "live" or "today's official prices." As verified on 25–26 Dec 2026, the market service was serving the dated reference dataset and the UI labels it **"Dated snapshot / fallback"** (report date 15 May 2026).
- Do not call the 61.1% result "accuracy in the field" or "diagnostic accuracy." Say "top-one on our small 36-image web-sourced test set."
- Do not say "96% accurate." Say "96% model confidence on this image" and "confidence is not accuracy."
- Do not call the Agent a reminder scheduler or autonomous operator. It reads, answers, and prepares validated farm edits; it cannot schedule, delete, buy, message, or run custom reminders.
- Do not say LLMs are fine-tuned, or that RAG runs on the web's Gradio path. No LoRA; RAG is on the FastAPI `/advise` and `/chat` path; the Gradio Space uses curated knowledge-base strings in its prompt.
- Do not claim lab-tested soil, satellite analytics, yield prediction, price prediction/forecast, real community listings, real farmers, revenue, or partners. The community board is sample/local data; forecasts are unevaluated; soil agronomy is unverified sample data.
- Do not mention model/provider names to farmers on stage unless a judge asks a technical question; the product identity is "KrishiBondhu AI." Never reveal or show any `.env`, token, or API key.
- Do not claim enterprise-grade security certification. Say what is true: secrets server-side; admin endpoints token-gated; rate limits; farm/chat/scan history browser-local; images and prompts are sent to hosted services for processing.

---

## 8. Rehearsal and operations checklist

**T-24 h**
- [ ] Rehearse 3× with stopwatch and slides. Record once; total must be **2:50–2:58**. Trim any stumble words.
- [ ] Run the whole live demo on the venue laptop/network (or phone hotspot) once, clean profile. Confirm the sample shows Rice Blast and the Agent returns the forecast + "No matching market quotation".
- [ ] Test projector resolution/zoom. Confirm screenshots in the deck are readable from the back of a room.

**T-1 h**
- [ ] Pre-warm both services from the venue network: open the site in an **incognito/separate profile**, log in with the showcase profile, upload `rice_blast.jpg`, then open AI Advisor → Agent and run the prompt. Close that profile.
- [ ] In the real demo profile, verify `/login` is logged out and shows the three showcase profiles.
- [ ] Put `rice_blast.jpg` on the Desktop; copy the Agent prompt to the clipboard again.
- [ ] Silent-phone check for the timekeeper; agree the cards: 1:00, 2:00, 2:35.

**T-5 min**
- [ ] Close all other tabs and apps (Slack/WhatsApp/notifications off). Only PowerPoint and one browser window remain.
- [ ] Slide 1 in Slide Show mode on the projector. Seat operator with mouse; speaker has cue card.
- [ ] Breathe. First sentence is memorised: *"Right now, a farmer in Rajshahi sees brown spots on a rice leaf."*

---

## 9. Spoken-word ledger (for the editor, not for the stage)

| Beat | Time budget | Spoken words (approx.) | Delivery rate needed |
|---|---|---|---|
| Problem (Slide 1) | 0:00–0:18 (18 s) | 48 | ~160 wpm — brisk; rehearse with a stopwatch |
| Solution (Slide 2) | 0:18–0:36 (18 s) | 39 + ~2 s click gap | ~150 wpm |
| Demo 1 (Dashboard + Scan) | 0:36–1:18 (42 s) | 76 + read humidity, temperature & confidence (~11 words) + 8–12 s inference wait | ~150 wpm in bursts |
| Demo 2 (Agent) | 1:18–2:00 (42 s) | 80 + read forecast values (~10–12 words) + 2–8 s wait | ~150 wpm in bursts |
| AI depth (Slide 5) | 2:00–2:36 (36 s) | 75 | ~125 wpm — deliberate |
| Impact + close (Slide 6) | 2:36–3:00 (24 s) | 57 | ~143 wpm |
| **Total** | **180 s** | **375 + ~25 read values** | **≈ 133 wpm average incl. reads & gaps** |

If the rehearsal runs over 2:58, use fallback H. If it runs under 2:45, slow down — do not add claims.

---

## 10. Verified evidence behind every live claim in this script (26 Dec 2026)

| Script claim | Evidence |
|---|---|
| Live web app, Bangla + English toggle, showcase profiles, browser-local demo data | Playwright run against `https://krishibondhu-ai-web.vercel.app/login` → dashboard; captures in `screenshots/` |
| Sample returns Rice Blast with high confidence + "Needs review" | Web upload `demo_assets/rice_blast.jpg` → **Rice Blast, 96% model confidence** (`screenshots/02_disease_rice_blast.png`); REST Space `POST /predict` → `{"class":"rice blast","conf":0.8961}` |
| "116 crop-disease classes" | `GET https://hodoly163-krishibondhu-api.hf.space/health` → `{"ok":true,"model":"jktk_x.pt","classes":116}` |
| Today's Brief: 3 evidence checks, not risk scores; no exact tomato quote; weather live | Dashboard capture `screenshots/01_dashboard_todays_brief.png`; logic in `KrishiBondhuWeb/src/lib/farm-brief.ts` |
| Agent reads live weather + market, reports no matching tomato quote | Web UI Agent run → `screenshots/03_agent_weather_market_nomatch.png`; direct `POST /agent/task` → trace `plan → get_weather → get_market_prices`; forecast rows start 2026-12-26 |
| "Quotations, not predictions" | Live Agent reply wording; forecast endpoint returns `status:"unevaluated"` |
| Agent proposes changes only; browser validates/applies/undoes | Direct `POST /agent/task` with "Update my tomato stage to fruiting" → `actions:[{type:"update_crop",…}]`, response says not applied yet; `docs/agent-mode.md`; `agent-actions.ts` |
| YOLO11x, 116 classes, ZeroGPU with CPU fallback | `AGENTS.md` §3, §5; `space-demo/app.py`; model card `hodoly163/krishibondhu-jktk` |
| Two-provider hosted LLM router with failover | `docs/DEPLOY.md` (Groq primary + OpenRouter backup, `round_robin`), `api/llm.py` |
| TF-IDF chunks + crop→disease→treatment graph boost on API path | `api/rag/store.py`, `api/graph.py`, `AGENTS.md` §4; RAG injected into FastAPI `/advise` + `/chat` |
| JSON schemas, numeric/unit checks, fail-closed agent actions | `api/agent/site.py`, `api/agent/loop.py`, `KrishiBondhuWeb/src/lib/model-api.ts` (zod schemas), `docs/agent-mode.md` |
| 61.1% top-one on 36-image web test set — not field accuracy | `docs/EVAL_RESULTS.md` → 22/36 evaluable images at conf 0.25; checkpoint val mAP50 0.699 |
| Marketplace fallback is labelled | `screenshots/04_market_dated_snapshot.png` → "Dated snapshot / fallback", source `dataset`, Report date 15 May 2026; `GET /api/v1/market/health` → `is_fallback:true`, 527 rows |

*Sources last re-verified: 25–26 December 2026. If a future live probe differs (e.g., DAM feed becomes live), read the screen and follow the "don't say" rules.*

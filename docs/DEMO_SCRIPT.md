# KrishiBondhu AI Demo Script

This is a 5–7 minute walkthrough of the local product path. Use it only after the local smoke checks in [`RUNBOOK.md`](RUNBOOK.md). The scenario below is simulated; it is not a real farmer case. Keep the demo label visible whenever a preset is loaded.

## Before opening the app

- Confirm dashboard sign-in works and choose English or Bangla.
- Confirm `/health` completes and the market route returns either a clearly marked observation/fallback or an honest unavailable state.
- If external data is unavailable, do not change a row's date or call it live. Be ready to continue with the profile, scan limitations and entered-input calculator.
- Use a known image from `KrishiBondhuVision/test_images/eval/` only as a test image, and describe it as a test image. The images are a small web-sourced evaluation set, not farmer-submitted field cases.

## Walkthrough

### 1. Farm profile and brief — about 1 minute

Open Dashboard. Load one of the visibly marked demo profiles, or use an editable profile with only details you know. Point out that a missing planting date/stage remains unknown and that values can be reset. Today's Brief orders up to three evidence-review actions and links to their detail pages. Expand an action's evidence and limitations, then read its source/date or unknown-state message aloud. Its priorities are workflow order, not crop-risk scores or treatment instructions. A saved scan retains its own label and is not presented as linked to the profile crop or field.

If the profile has no crop or district, show the missing-context state instead of filling it with an unstated assumption.

### 2. Crop scan — about 1 minute

Open Disease Detection and upload the pre-tested test image. Describe the result as a possible model match. The displayed detector score is model confidence, not accuracy and not a confirmed diagnosis. Show the scan timestamp and image-coordinate box if present. Point to the request for local human confirmation before treatment. Avoid presenting generic treatment text as a prescription.

The checked-in evaluation report is small and web-sourced; it is not field validation. Refer judges to [`EVAL_RESULTS.md`](EVAL_RESULTS.md) for sample counts and limits.

### 3. Market Intelligence — about 1½ minutes

Open Market Intelligence and select a commodity with an available row. Read the source, status, unit, market/series scope and date exactly as shown. If the DAM publication date is unknown, say so; the backend fetch time is not the report date. If the row is a shipped dataset fallback, call it a dated reference snapshot. If unavailable, use that state and move on.

Inspect the actual history range and data table. Live marquee history uses retrieval days because its report dates are unknown; the shipped reference keeps its own dated market series. These sources are not merged. Avoid promising a price forecast, an optimal selling date, or a market comparison unless the displayed series are compatible and the source supports it. Forecasts are deliberately unavailable until evaluated.

Community Marketplace cards are static sample fixtures, not active farmers' offers. Keep the sample label visible and do not invite contact or treat a card as a real transaction.

### 4. Break-even and net proceeds — about 1 minute

Use the planner with a compatible quote only if the price unit is confirmed against the entered quantity unit. Enter quantity and all relevant costs yourself. No hidden yield, cultivation cost, storage or loss assumption is supplied. Change one entered cost and show how the calculated proceeds change. Call the result an estimate based only on those inputs, not expected or guaranteed income.

If the quote unit, grade or market compatibility is unknown, do not calculate from that quote. Explain that the user can still use the calculator with an independently supplied price and matching unit.

### 5. Advisor and evidence trace — about 1 minute

Ask a short farming question in the supported language. In local FastAPI mode, enable Evidence and inspect the tool trace, source/date availability, latency and verification status. For a market question, name a commodity that actually appears in the response. Numeric consistency normalizes Bangla/English digits and checks numbers, dates and supported units against retrieved backend facts. Explain its limit: consistency does not prove meaning or source accuracy, and the check does not validate all prose. If the LLM is unavailable, identify the labeled deterministic evidence summary rather than presenting it as an LLM answer.

If the web app is using the hosted Gradio Space, the local FastAPI evidence trace may not be available. Continue with normal chat and state that the trace is local-mode only.

## Claims to avoid

- “This is a live DAM price” when the row is a fallback, or when its official report date is unknown.
- “This is a real farmer listing,” “this is a diagnosed disease,” or “the confidence score is accuracy.”
- A disease/treatment claim that lacks a reviewed source or suggests a pesticide dosage.
- “The AI predicts the market,” “hold to earn more,” or any future price/gain without the required backtest and uncertainty evidence.
- Soil nutrient values or fertilizer prescriptions from the current sample soil rules as measured/reviewed facts.
- Farmer adoption, money saved, partnerships or yield impact without independent evidence.

For a second run, reset the demo profile, switch language, and repeat the same evidence-first sequence. Do not seed extra data just to make the screen look populated.

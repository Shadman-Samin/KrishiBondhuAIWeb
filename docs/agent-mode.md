# AI Advisor: Chat and Agent modes

The initial agent shipped on 2026-12-10. The execution improvements described
below are local changes from 2026-12-11 and need a web and REST backend deployment.

Chat keeps the conversational advisor. Agent uses the shared provider router to
plan, run read tools, inspect their results, and choose the next steps. A task is
bounded to four planning rounds and six distinct tool steps. Conditional farm
changes wait for the relevant service observations. Repeated reads run once;
unfinished tasks return their available evidence without farm writes. Provider
failure can fall back to another configured provider.

## Supported tasks

- Read the saved farm profile and crops.
- Check a Bangladesh district forecast through the existing weather service.
- Retrieve matching market quotations, preserving units, dates, sources and snapshot labels.
- Add a crop, or update an existing crop's planting date or stage.
- Update district, upazila, land area/unit, irrigation or storage availability when explicitly requested.
- Open Weather, Marketplace, Crop Calendar, Disease Detection or Soil Analysis
  after saving the task's reply. With multiple destinations, open the last one
  and retain the earlier links in the activity panel while it is visible.

Examples:

- “Add tomatoes planted today to my farm and check the weather.”
- “Set my farm district to Rajshahi and check its forecast.”
- “Compare the available potato prices.”
- “If Rajshahi's rain chance is at least 60%, set my storage availability to yes.
  Check the forecast first.”
- “আজ রোপণ করা টমেটো আমার খামারে যোগ করুন ও আবহাওয়া দেখুন।”

Custom schedules, reminders, deletions, purchases, messaging and arbitrary code
execution are not supported. The calendar continues to show the existing crop
planning information. The agent does not certify diagnoses or prescribe doses.

## Results and storage

The UI shows actual completed read steps, unavailable sources, and prepared
browser actions. Only the browser reports a farm change as saved, after writing
the current account's local storage successfully. Farm changes are local to that
browser and account; they do not sync to a server or another device. Current
Undo is available for the latest agent result while that chat page remains open;
the saved chat contains its action receipt.

Undo reverts agent fields that still match the applied values, preserving later
manual edits. A task completing after an account unmount cannot change a farm.
Switching chats or editing the farm during a pending task prevents its farm
writes; send the task again to use the current profile.

Missing details produce a specific clarification question. Recent conversation
text can resolve a crop or district reference, but cannot authorize a farm write:
after a clarification, include the requested change in the next message.
Unknown tools, fields, districts, dates, crop IDs and malformed plans fail closed.
How-to questions, quoted examples and negated edits do not authorize mutations.
Read-only conclusions accompany the source summaries. Requests to change the farm
use factual action summaries until the browser supplies a save receipt; if no
change was prepared, the response says so. Only browser save receipts establish
that a farm change was applied.

Local reliability improvements on 2026-12-10:

- Both agent paths match commodity names across common English plurals and Bengali
  possessive forms, while keeping multiword crops distinct. “Sweet potato” does
  not match “sweet corn”. The evidence agent also reads the saved farm district.
- Pending action summaries name the affected crop, planting date, stage or profile
  field. Page names and storage values use the selected language. Weather output
  includes the service advisory when one is available.
- Chat reports service errors explicitly. Interrupted answers remain visible with
  an incomplete-reply notice and are excluded from saved model history. Internal
  reasoning and provider error details are withheld. Retrieved disease cards are
  references, not diagnoses inferred from a crop name.

The read tools currently cover farm data, weather and market quotations. Custom
tools and unsupported tasks still need an implementation before the agent can
carry them out. Farm changes remain browser-local. A later failed observation
can prevent dependent actions, even if another part of the task succeeded.

## Hosting

`POST /agent/task` is served by the REST backend. Existing `/agent/run` remains
compatible with its earlier evidence workflow. The Gradio demo does not expose
the new REST route.

For hosted web mode, set this public origin on the frontend build:

```dotenv
VITE_AGENT_API_URL=https://hodoly163-krishibondhu-api.hf.space
```

The client falls back to configured `VITE_SOIL_API_URL`, then
`VITE_MODEL_API_URL`. Local FastAPI mode can use the same-origin Vite proxy.
Space mode without a REST origin shows Agent as unavailable and leaves Chat usable.
No provider credentials belong in frontend variables.

Deploy the REST bundle with `api/agent/site.py`, `api/weather_districts.json`, the
route addition in `api/server.py`, and the rate limit in `api/admin.py`, together
with its existing dependencies and shared modules. Follow the full-bundle Space
process in [DEPLOY.md](DEPLOY.md). Restart local uvicorn if it lacks auto-reload.
Rebuild the web after changing frontend environment variables.

## API

Request:

```json
{"message":"Add tomatoes planted today.","lang":"en","context":{"farm":{"district":"Dhaka","crops":[]}}}
```

Response fields are `reply`, `trace`, `actions`, and `response_mode`
(`tools`, `clarification`, or `unavailable`). Reads execute on the backend;
actions are strictly validated again before the frontend applies them.
Inputs are bounded to 4000 message characters, 32 KB of context and twelve recent
history messages (1000 characters each), with six distinct steps maximum and the
existing per-IP 30/minute rate limit. Trace statuses are
`completed`, `unavailable` or `prepared`.

## Verification

```powershell
# From KrishiBondhuWeb
bun test tests/agent-actions.test.ts tests/agent-api.test.ts
bun x tsc --noEmit
bun run build

# From KrishiBondhuVision
.venv\Scripts\python.exe -m unittest api.agent.test_site api.test_llm

# From the repository root, with the local web server running
.\KrishiBondhuVision\.venv\Scripts\python.exe scripts/test_agent_browser.py
```

Live synthetic provider probes on 2026-12-10 produced valid English and Bengali
crop actions plus real district forecast results. A market query correctly
reported no matching quotation rather than inventing a price. These probes did
not mutate a real user's farm or deploy this feature.

Local execution validation on 2026-12-11: 75 relevant backend tests, 90 frontend
tests, 16 browser checks, TypeScript, focused ESLint and the production build
passed. Real provider probes with synthetic farm/service fixtures covered true
and false rain thresholds, a district follow-up, combined Bengali weather/market
reads and an ambiguous crop clarification. Threshold probes observed the forecast
before preparing an action; a 20% forecast produced no change for a 60% threshold.
These probes did not write a real farm or verify a production deployment.

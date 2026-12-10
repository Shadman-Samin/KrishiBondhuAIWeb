# KrishiBondhuWeb — frontend

TanStack Start + React 19 web client for KrishiBondhu AI. Voice-first ambitions, Bangla-native, glassmorphism UI, runs on low-end phones. Deployed to **Vercel** in production.

> Repo layout note: this folder lives inside the monorepo `Shadman-Samin/KrishiBondhuAIWeb` and is the **Vercel `rootDir`** (Vercel auto-builds on every push to `main`). Clone the monorepo, then `cd KrishiBondhuWeb`.

## Backend switch (important)

The frontend works against **two interchangeable AI backend modes** via `src/lib/model-api.ts` + `src/lib/space-client.ts`:

| `VITE_BACKEND`       | Client used                                             | Behaviour                                                                                                                                                                                                                                             |
| -------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `space`              | `space-client.ts` → Gradio Space API (`@gradio/client`) | Production mode. Zero local backend needed — vision detect + bilingual advice + chat + market all served by the HF Space. Includes retry/backoff, Space-wake-up and quota messaging, auto CPU-fallback handling.                                      |
| `fastapi` (or unset) | `model-api.ts` → same-origin FastAPI                    | Dev mode. Vite proxy forwards `/predict /advise /chat /chat/stream /health /market-prices …` → `http://localhost:8000`. Requires the local backend (`start-dev.bat` or manual uvicorn) + LM Studio on `:1234`. Never hard-code absolute backend URLs. |

## Scripts

| Command             | Description                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| `bun run dev`       | Vite dev server (:8080) with API proxy                                                                       |
| `bun run build`     | Production build → `dist/client/` + `dist/server/` (SSR — no stray `index.html`; runtime HTML via Nitro/SSR) |
| `bun run build:dev` | Build in development mode                                                                                    |
| `bun run preview`   | Preview production build                                                                                     |
| `bun run lint`      | ESLint                                                                                                       |
| `bun test`          | Unit and component tests (account storage, redirects, soil contracts and states)                             |
| `bun run format`    | Prettier                                                                                                     |

## Environment variables

| Variable                          | Required          | Description                                                                                                      |
| --------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------- |
| `VITE_OPENWEATHER_API_KEY`        | Yes               | OpenWeather key (client key; also set on Vercel)                                                                 |
| `VITE_BACKEND`                    | Prod: `space`     | Backend mode selector (`space` \| `fastapi`)                                                                     |
| `VITE_SPACE_URL`                  | With `space` mode | HF Space base URL (`https://hodoly163-krishibondhu-demo.hf.space`)                                               |
| `VITE_AGENT_API_URL`              | Hosted agent mode | REST backend origin for `/agent/task`; see [Agent mode](../docs/agent-mode.md). |
| `VITE_MARKET_API_URL`             | Hosted market history | REST backend origin for current quotations and compatible price history; falls back to `VITE_SOIL_API_URL`. |
| `VITE_SOIL_API_URL`               | Hosted soil page  | REST backend origin; leave empty for local same-origin `/api` proxy. See [soil setup](../docs/soil-analysis.md). |
| `VITE_FIREBASE_API_KEY`           | Yes (auth)        | Firebase web API key (public client config)                                                                      |
| `VITE_FIREBASE_AUTH_DOMAIN`       | Yes (auth)        | `<project>.firebaseapp.com`                                                                                      |
| `VITE_FIREBASE_PROJECT_ID`        | Yes (auth)        | Firebase project id                                                                                              |
| `VITE_FIREBASE_APP_ID`            | Yes (auth)        | Firebase web app id                                                                                              |
| `VITE_FIREBASE_AUTH_EMULATOR_URL` | Dev only          | Local Auth emulator URL (e.g. `http://127.0.0.1:9099`). Ignored in production builds; never set on Vercel.       |

`.env.example` lists the current variables. AI requests use `VITE_SPACE_URL` (Space
mode) or same-origin (FastAPI mode). Soil REST requests use `VITE_SOIL_API_URL`,
falling back to the legacy `VITE_MODEL_API_URL` override or same-origin. The Gradio
demo does not serve soil REST routes; hosted soil requires deploying the REST
backend and setting `VITE_SOIL_API_URL` before rebuilding the web client.

The [location-based soil page](../docs/soil-analysis.md) supports GPS or manual area
selection, bilingual area estimates, optional lab refinements, print/PDF export,
and account-scoped saved summaries used by Dashboard, Crop Calendar and AI Advisor.
Bundled agronomic values and recommendation rules are explicitly unverified
samples; administrative coverage does not imply measured soil-data coverage.

## Advisor Chat and Agent modes

The advisor has a Chat/Agent selector. Agent can check weather and market
quotations, read the saved farm, add/update crops and farm details, and offer
page navigation. It inspects tool results before planning dependent actions,
retains recent context for follow-ups and asks specific clarification questions.
It displays actual tool results, saved-change receipts and Undo. Explicit page
requests navigate after the task reply is saved.
Changes use the current account's browser storage. Custom schedules and reminders
are not implemented. See [Agent mode](../docs/agent-mode.md) for contracts and checks.

Hosted Agent calls need `VITE_AGENT_API_URL` pointing to the deployed REST Space.
It falls back to configured `VITE_SOIL_API_URL` or `VITE_MODEL_API_URL`; local
FastAPI mode uses same-origin. Gradio chat continues to work independently.
The REST backend must include `/agent/task` before enabling the hosted selector.

## Authentication (Firebase Auth)

Single `/login` route supports **Google** and **email/password** (sign-up, sign-in,
password reset). The `/dashboard` parent gate holds back all dashboard children until
Firebase auth state resolves; an unauthenticated visit is sent to `/login` with the
requested internal path (plus search/hash) preserved in a validated `redirect` param.
The dashboard subtree is keyed by UID so switching accounts unmounts the previous
account's state. Chat and scan history are stored locally **per UID**; legacy unscoped
guest data is left untouched (no silent migration/deletion), and a scan that finishes
after an account switch is always written to the account that started it.

### Firebase Console setup

1. Create/use a Firebase project and register a **Web app**; copy its public config into
   the four `VITE_FIREBASE_*` variables above (and set the same values on Vercel).
2. **Authentication → Sign-in method**: enable **Google** and **Email/Password**.
   Set a project support email.
3. **Authentication → Settings → Authorized domains**: add `localhost` (and
   `127.0.0.1`) for local dev and `krishibondhu-ai-web.vercel.app` for production.
4. Rebuild/redeploy (Vercel rebuilds on push to `main`). No Firestore, database or
   service account is required — only Firebase Auth.

The sign-in page also offers three clearly labelled showcase profiles for quick demos.
They use browser-local sample data and need no Firebase account or password; changes stay
separate for each selected profile. Firebase config is still required for email/password,
Google sign-in and password resets. Demo profile selection is a client-side showcase gate,
not an authenticated account.

**Scope of this gate:** the dashboard gate is a **client-side UX/auth gate only**. The
public AI endpoints (the HF Spaces / FastAPI backend) do **not** verify Firebase ID
tokens; do not treat this as server-side authorization for those APIs.

### Local emulator (development only)

The official Firebase Auth emulator can be used instead of live credentials:

```bash
npx firebase-tools emulators:start --only auth --project demo-<id> --config <config.json>
VITE_BACKEND=fastapi \
VITE_FIREBASE_API_KEY=demo-key \
VITE_FIREBASE_AUTH_DOMAIN=demo-<id>.firebaseapp.com \
VITE_FIREBASE_PROJECT_ID=demo-<id> \
VITE_FIREBASE_APP_ID=demo-app \
VITE_FIREBASE_AUTH_EMULATOR_URL=http://127.0.0.1:9099 \
bun run dev
```

The emulator hook is compiled out of production builds (`import.meta.env.DEV`).

## Tech stack

| Layer     | Technology                                                                     |
| --------- | ------------------------------------------------------------------------------ |
| Framework | TanStack Start (SSR) + TanStack Router (file-based)                            |
| UI        | React 19, shadcn/ui, Radix                                                     |
| Styling   | Tailwind CSS v4, glassmorphism system (dark `#0A110D→#22C55E` / light glass)   |
| State     | TanStack Query + React Context (auth, theme, language)                         |
| Forms     | React Hook Form + Zod                                                          |
| Charts    | Recharts                                                                       |
| Build     | Vite 8 via `@lovable.dev/vite-tanstack-config`, Bun, Nitro (Cloudflare target) |
| i18n      | en/bn toggle (`src/lib/i18n.tsx`)                                              |

## Structure

```
src/
├── assets/            # hero, satellite, disease images
├── components/
│   ├── dashboard/     # layout, sidebar, topbar
│   └── ui/            # shadcn/ui primitives (~46)
├── data/              # crops.ts, diseases.ts KB, marketplace.ts, market-prices.json (offline fallback), weather.ts
├── lib/
│   ├── model-api.ts   # backend switch + FastAPI client (predictDisease, getAdvice, sendChat, streamChat, buildContext, fetchMarketPrices, fetchPriceHistory)
│   ├── space-client.ts# Gradio Space adapter: /predict (3-output EN+BN advice), /chat, /market; retry & wake/quota copy
│   ├── weather-api.ts # OpenWeather
│   ├── error-capture.ts / error-page.ts / lovable-error-reporting.ts # error boundary + reporting
│   ├── auth.tsx / firebase.ts / auth-messages.ts / redirect.ts # Firebase auth, errors, safe redirects
│   ├── chat-sessions.ts / scan-store.ts / use-chat-sessions.ts # per-UID local history
│   ├── theme.tsx / i18n.tsx / search.ts / district.ts / utils.ts
│   └── api-key.ts     # dead code (kept, inert)
├── routes/
│   ├── __root.tsx     # providers/shell
│   ├── index.tsx      # public landing
│   ├── login.tsx      # Firebase sign-in / sign-up / reset (RHF + Zod)
│   ├── dashboard.tsx  # auth gate + LangProvider + UID-keyed layout
│   └── dashboard/     # index, weather, soil, disease, chat, crop-calendar, marketplace, settings
├── styles.css         # Tailwind v4 + glass utilities
├── router.tsx / server.ts / start.ts
```

## Dashboard modules

| Route                      | Feature                                                                                                                                                              |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/dashboard`               | Home — weather stats, quick actions, seasonal tips                                                                                                                   |
| `/dashboard/weather`       | All 64 districts + GPS; current observations, five-day/three-hour forecast, rain/temperature chart, detailed interval table. [Coverage and precision](../docs/weather.md). |
| `/dashboard/crop-calendar` | Seasonal planting & harvest calendar                                                                                                                                 |
| `/dashboard/disease`       | Upload → detection boxes → bilingual advice                                                                                                                          |
| `/dashboard/chat`          | Bilingual AI advisor (streaming, context-folded)                                                                                                                     |
| `/dashboard/soil`          | Soil health analysis                                                                                                                                                 |
| `/dashboard/marketplace`   | DAM prices (live or dated dataset fallback) + history chart in `fastapi` mode only — the Space has no history endpoint, so production shows "not enough history yet" |
| `/dashboard/settings`      | Profile & preferences                                                                                                                                                |

## Deployment

- **Vercel** auto-deploys pushes to `main` (project `krishibondhu-ai-web`, `framework: tanstack-start-lovable` wrapper, root `KrishiBondhuWeb/`, `vercel.json` sets bun install/build).
- Rebuild locally to test the production SSR path: `bun run build && node serve.mjs` (:8001) — used by `start-dev.bat` behind FastAPI + ngrok.

## Gotchas

- **TanStack version skew**: `@tanstack/router` / `start` / vite-plugin versions must stay aligned with the lockfile — mismatched versions broke SSR builds with `MISSING_EXPORT` before. Bump all three together.
- Render only `choices[0].delta.content` from `/chat/stream`; older backends may include reasoning fields. The shared backend router also removes tagged reasoning from content. Treat SSE errors, early EOF and token-limit termination as incomplete replies. The UI retains partial text with an interruption notice and excludes it from saved conversation history.
- Pre-existing ESLint errors in `i18n.tsx`, `dashboard/index.tsx`, `dashboard/marketplace.tsx` — leave them.
- `LangProvider` sets `<div lang>` on the shell, **not** `document.documentElement.lang` — don't add DOM-lang-guessing logic relying on that.
- Backend contract for integrators lives at `docs/API_FOR_APP.md`; the app REST Space is
  <https://hodoly163-krishibondhu-api.hf.space> (Swagger at `/docs`).

## License

Private — KrishiBondhu AI

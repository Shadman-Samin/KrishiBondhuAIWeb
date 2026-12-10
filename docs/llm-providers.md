# Advisor providers

The shared router in `KrishiBondhuVision/api/llm.py` serves FastAPI advice, chat,
agent replies and the Gradio demo. It uses OpenAI-compatible chat completions
without a new SDK. The local configuration uses the existing primary plus a
hosted backup. Synthetic checks on 2026-12-10 passed English, Bengali, bilingual
JSON and Bengali streaming against that backup; local `/chat` also returned real
English and Bengali answers while the local primary service was stopped.
The reply-handling fixes described below are pending deployment.

## Configuration

Existing `ADVISE_URL`, `ADVISE_MODEL`, `ADVISE_API_KEY` and `ADVISE_HOSTED` settings
continue to describe the provider named `primary`. With `ADVISE_PROVIDERS` unset,
only `primary` is used. Local LM Studio keeps its forced assistant-turn behavior.

After choosing another provider, add its settings to `KrishiBondhuVision/.env`
for local FastAPI, or to **each** Hugging Face Space's settings for production.
Keep keys in Space Secrets; do not put them in Vercel/browser variables or source.
The following values are placeholders:

```dotenv
ADVISE_PROVIDERS=primary,backup
ADVISE_BACKUP_URL=https://provider.example/v1
ADVISE_BACKUP_MODEL=your-enabled-chat-model
ADVISE_BACKUP_API_KEY=your-provider-key
ADVISE_STRATEGY=round_robin
```

The URL is the provider's API base, without `/chat/completions`. The chosen model
must accept `messages`, `temperature`, `max_tokens` and `stream`, with a Bearer API
key and standard JSON/SSE responses. Check English, Bengali and bilingual advice
JSON with the actual model before rollout.

Names in `ADVISE_PROVIDERS` select the corresponding `ADVISE_<NAME>_URL`,
`ADVISE_<NAME>_MODEL`, `ADVISE_<NAME>_API_KEY` and optional
`ADVISE_<NAME>_HOSTED` settings. For example, a third name `backup2` uses
`ADVISE_BACKUP2_URL`, and so on. `primary` always uses the original unprefixed
settings. Incomplete named providers are skipped with a sanitized warning;
loopback providers may omit a key. Add each provider's settings before enabling
its name, then restart the backend.

| Setting | Default | Behavior |
|---|---|---|
| `ADVISE_STRATEGY` | `round_robin` | Rotate the first provider for each request; `failover` tries list order instead. |
| `ADVISE_TIMEOUT_SECONDS` | `30` | Timeout per network operation; several attempts can take longer overall. |
| `ADVISE_COOLDOWN_SECONDS` | `60` | Skip a failed provider temporarily; an upstream `Retry-After` can extend the cooldown. |
| `ADVISE_HOSTED` / `ADVISE_<NAME>_HOSTED` | `auto` | Standard hosted calls; loopback URLs use the existing LM Studio behavior. `true` or `false` overrides detection. |

## Fallback behavior and limits

Each request tries available providers once, moving on after HTTP errors
(including quota/rate limits), network failures, empty replies or malformed
responses. Bilingual advice also requires nonempty English and Bengali strings.
Tagged reasoning is removed from completion and streaming content, including
tags split across chunks. Reasoning-only, unclosed reasoning blocks and replies
that end at the token limit count as failures rather than completed answers.
Cooldowns stop subsequent requests repeatedly hitting a failed provider. If all
providers are cooling down, the router fails promptly until one becomes eligible.

Streaming can switch providers before the first visible content chunk. Once text
has reached the client, a failed stream ends with an error instead of joining a
second provider's answer onto it. FastAPI emits content-only SSE chunks, a
sanitized error event on failure and a final `data: [DONE]` marker. Reasoning
fields are not forwarded. Chat failures return a sanitized English/Bengali `503`
response; the stream emits an error followed by `[DONE]`. The Gradio chat raises
an error status instead of yielding an error sentence as an assistant answer.
Scan advice retains its existing endpoint-level fallback when every provider fails.

Round robin balances **request counts**, not tokens or cost. Rotation and cooldown
state are in memory per process and reset on restart. The two Spaces do not share
this state even if they use the same provider account. Providers retain their
own quotas, and all providers or the hosting platform can still fail together;
this improves resilience without guaranteeing uninterrupted service.

## Package and deploy

The demo imports the same router as FastAPI. Upload `app.py`, `api/llm.py` and an
empty `api/__init__.py` together in one Space commit. Uploading only the changed
`app.py` would leave the demo unable to import its router.

From the repository root, prepare a fresh bundle without network calls:

```powershell
& .\KrishiBondhuVision\.venv\Scripts\python.exe scripts/stage-demo-space.py
# Optional explicit destination; it must not already exist:
& .\KrishiBondhuVision\.venv\Scripts\python.exe scripts/stage-demo-space.py --output F:\KrishiBondhu-demo-stage
```

The printed directory contains only the demo app, requirements, README, examples
and the shared router package. Inspect that directory, then deploy with the venv's
Python and an already authenticated Hugging Face account:

```python
from huggingface_hub import HfApi

HfApi().upload_folder(
    folder_path=r"PASTE_PRINTED_STAGE_DIRECTORY",
    repo_id="hodoly163/krishibondhu-demo",
    repo_type="space",
    commit_message="Add advisor provider fallback",
    delete_patterns=["__pycache__/*", "**/__pycache__/*", "**/*.pyc"],
)
```

The REST Space's existing staging process already copies `KrishiBondhuVision/api/`,
so it includes `llm.py`; deploy that full bundle with `upload_folder` as described
in [DEPLOY.md](DEPLOY.md). Configure backup keys on both Spaces, wait for rebuilds,
and verify chat in both languages, advice JSON and a controlled provider failure
before recording a live deployment claim. This backend-only change needs no
frontend build.

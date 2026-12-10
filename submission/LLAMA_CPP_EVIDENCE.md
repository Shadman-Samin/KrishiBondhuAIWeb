# Direct llama.cpp CPU Runtime Evidence

Status: SUCCESS. Recorded 2026-11-20 at 22:48:07 +06:00.

## Scope

An isolated, actual Windows CPU smoke test using official prebuilt llama.cpp
and an existing local GGUF. This was not an Ollama invocation, source build,
production deployment, application integration, or model-quality evaluation.
No production environment, repository configuration, portal, or commit was changed.
The existing GGUF was read in place, not copied or modified.

## Acquisition and Version

`Test-Path -LiteralPath 'E:\Temp_User\opencode'` returned `True` before downloading.
The supplied model path also passed `Test-Path`.
`gh` was unavailable; the GitHub API returned an unauthenticated rate-limit error.
The official release page linked nightly `b12359`, and its expanded assets
identified this Windows CPU archive:

https://github.com/ggml-org/llama.cpp/releases/download/b12359/llama-b12359-bin-win-cpu-x64.zip

Actual download command:

```powershell
curl.exe -fL --max-time 70 'https://github.com/ggml-org/llama.cpp/releases/download/b12359/llama-b12359-bin-win-cpu-x64.zip' -o 'E:\Temp_User\opencode\llama-b12359-bin-win-cpu-x64.zip'
```

Download succeeded (23.93 MiB). PowerShell `Expand-Archive` failed with an
`ExtractToDirectory` overload error; the .NET two-argument
`System.IO.Compression.ZipFile.ExtractToDirectory` succeeded, extracting to
`E:\Temp_User\opencode\llama-cpu-b12359` without compilation or installation.

Actual version command:

```powershell
& 'E:\Temp_User\opencode\llama-cpu-b12359\llama-cli.exe' --version
```

Observed version output:

```text
version: 1.0.0-dev (build 12359, commit b1b770d90)
built with Clang 20.1.8 for Windows x86_64
```

## Actual Run

The supplied blob was identified by the user as Qwen2.5 0.5B (397 MB).
Runtime reported `Q4_K - Medium`, text modality. CPU execution used the official
CPU-only archive and explicitly set zero GPU layers (`-ngl 0`).

Exact executable and arguments for the captured run:

```powershell
& 'E:\Temp_User\opencode\llama-cpu-b12359\llama-cli.exe' -m 'F:\ollama-models\blobs\sha256-c5396e06af294bd101b30dce59131a76d2b773e76950acc870eda801d3ab0515' -ngl 0 -t 4 -c 512 -n 32 -p 'Say hello to a farmer' --single-turn --temp 0 --seed 42 --log-verbosity 3
```

This command was executed through `Start-Process -Wait -PassThru` with stdout
and stderr redirected to the raw evidence files below. Exit code: **0**.

Actual generated text (ends at the requested token limit):

```text
Hello! Welcome to the world of farming. Farmers are the backbone of our agricultural society, and they play a crucial role in ensuring the sustenance and prosperity of
```

Actual timing evidence from stderr:

```text
prompt eval time = 260.54 ms / 34 tokens (7.66 ms per token, 130.50 tokens per second)
eval time = 702.98 ms / 32 tokens (22.68 ms per token, 44.10 tokens per second)
total time = 963.51 ms / 66 tokens
```

The raw log confirms four inference threads and model loaded. This version's CLI
temporarily started its own internal listener at `127.0.0.1:60315`, then logged
cleanup and exited. It was not an Ollama service or a persistent deployment.
Warnings concerned internal API/CORS defaults and an overridden `</s>` token
type; neither prevented successful inference. No configuration was changed.

## Local Raw Evidence

- `E:\Temp_User\opencode\llama-cpu-b12359-run.stdout.txt`: actual captured stdout.
- `E:\Temp_User\opencode\llama-cpu-b12359-run.stderr.txt`: actual captured stderr, including 32-token timing.
- `E:\Temp_User\opencode\LLAMA_CPP_RUN_RECORD.md`: independent local run record.
- `E:\Temp_User\opencode\llama-b12359-bin-win-cpu-x64.zip`: downloaded official archive.

An initial direct invocation also succeeded (37.9 generation tokens/second);
the recorded repeat above is the evidence source. No C-drive production
environment was installed into or modified. The raw evidence paths are local,
not public URLs. No agricultural correctness or production-readiness claim is made.

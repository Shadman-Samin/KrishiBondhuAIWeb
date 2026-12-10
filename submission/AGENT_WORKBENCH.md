# Local Agent SDK Workbench

Executed on 2026-11-20 against **Ollama http://127.0.0.1:11434/v1**, model **qwen2.5:0.5b**. These are real SDK invocations, not mocked test responses. No production dependencies, endpoints, or portal fields were changed. No score increase is asserted.

## Successful Framework Labels

| Framework label | Installed version | Actual API exercised | Successful evidence | Output tokens |
|---|---|---|---|---:|
| Pydantic-AI | pydantic-ai-slim 0.8.1 | Agent.run_sync, OpenAIModel/OpenAIProvider | [agent-pydantic-final.json](evidence/agent-pydantic-final.json) | 60 |
| OpenAI Agents SDK | openai-agents 0.2.11 | Runner.run_sync, OpenAIChatCompletionsModel | [agent-openai-agents.json](evidence/agent-openai-agents.json) | 60 |
| DSPy | dspy 3.0.3 | Predict with local dspy.LM | [agent-dspy.json](evidence/agent-dspy.json) | 66 |
| CrewAI | crewai 0.186.1 | One Agent, one Task, Crew.kickoff | [agent-crewai.json](evidence/agent-crewai.json) | 69 |

These labels are backed for a **local framework comparison only**. Portal wording/selections were not inspected or changed in this task. CrewAI is explicitly **not a multiagent production implementation**. No DSPy optimizer/training or structured Pydantic output validation is claimed.

## Reproduction

Run from repository root with the already installed isolated environments:

```powershell
& "E:\Temp_User\opencode\agent-workbench-venv\Scripts\python.exe" "KrishiBondhuVision/scripts/agent_workbench.py" pydantic --output "submission/evidence/agent-pydantic-final.json"
& "E:\Temp_User\opencode\agent-workbench-venv\Scripts\python.exe" "KrishiBondhuVision/scripts/agent_workbench.py" agents --output "submission/evidence/agent-openai-agents.json"
& "E:\Temp_User\opencode\agent-workbench-venv\Scripts\python.exe" "KrishiBondhuVision/scripts/agent_workbench.py" dspy --output "submission/evidence/agent-dspy.json"
& "E:\Temp_User\opencode\crew-workbench-venv\Scripts\python.exe" "KrishiBondhuVision/scripts/agent_workbench.py" crew --output "submission/evidence/agent-crewai.json"
```

Each JSON stores its exact executable/command, UTC timestamp, versions, original passage, unmodified actual response, usage, elapsed time, success flag and any exception. Both environments use placeholder local authentication, not a secret. Ollama must already be running; the workbench does not install or launch it.

## Safety And Limitations

- All frameworks receive the same existing `_DOCS` general-hygiene passage from `KrishiBondhuVision/api/rag/store.py`, read as an AST literal without importing production code.
- Each generation is capped at 150 output tokens; all four saved successful runs report one request and fewer than 150 output tokens. Input plus output totals can exceed 150.
- Tracing/telemetry is disabled before SDK imports through OpenTelemetry, CrewAI, OpenAI Agents, LiteLLM, LangSmith and do-not-track settings; Pydantic instrumentation is explicitly off and OpenAI Agents tracing is explicitly off. DSPy response caching is disabled.
- A process-wide socket guard rejects non-loopback DNS resolution and TCP connections, including any attempted external telemetry. No credentials are read from project `.env` files; inherited API-key/token/secret environment variables are removed and OpenAI receives a non-secret placeholder.
- **Output quality is not validated:** all four small-model responses copied the passage's neem dose despite the prompt prohibiting doses. DSPy retained a `[[ ## completed ## ]]` marker. Responses are preserved verbatim rather than sanitized into apparent success. These runs prove framework integration, not safe agronomy advice, factual accuracy, or production readiness.
- The first Pydantic-AI attempt failed with `ModuleNotFoundError: No module named 'opentelemetry._events'`; [agent-pydantic.json](evidence/agent-pydantic.json) preserves it. Installed opentelemetry-api 1.45.2 lacked this older SDK import. The isolated environment was repaired with `uv pip install --python "E:\Temp_User\opencode\agent-workbench-venv\Scripts\python.exe" --cache-dir "E:\Temp_User\opencode\uv-cache" "opentelemetry-api==1.36.0"`; the final run succeeded. This also resolved importlib-metadata to 8.7.1. Production requirements were untouched.
- Initial DSPy and CrewAI commands exceeded the shell's 90-second timeout without an evidence file. The same commands were retried with a 120-second shell timeout and succeeded in 10.141 and 53.656 seconds, respectively. This is reported as an execution timeout, not fabricated SDK failure text. Pydantic-AI emitted an OpenAIModel deprecation warning.

## Validation

The minimal offline test was written and executed **before** implementation: it failed with `workbench implementation is missing`. After implementation it passed. A second offline test checks actual rejection of external DNS/TCP destinations and acceptance of loopback resolution; it does not mock a framework or contact a model.

```powershell
& "E:\Temp_User\opencode\agent-workbench-venv\Scripts\python.exe" "KrishiBondhuVision/scripts/test_agent_workbench.py"
& "E:\Temp_User\opencode\agent-workbench-venv\Scripts\python.exe" "KrishiBondhuVision/scripts/test_agent_workbench.py" --evidence "submission/evidence/agent-pydantic-final.json" "submission/evidence/agent-openai-agents.json" "submission/evidence/agent-dspy.json" "submission/evidence/agent-crewai.json"
```

Evidence validation checks saved run metadata and nonempty actual responses; it is distinct from the four genuine framework executions. Full production/backend tests are outside this isolated, deadline-bounded task and were not run.

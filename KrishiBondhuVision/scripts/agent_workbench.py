"""Isolated, real local SDK comparisons. No production imports or dependencies."""
import argparse
import ast
from datetime import datetime, timezone
from importlib.metadata import version
import ipaddress
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import time
import traceback

BASE_URL = "http://127.0.0.1:11434/v1"
MODEL = "qwen2.5:0.5b"
MAX_TOKENS = 150
LABELS = {"pydantic": "Pydantic-AI", "agents": "OpenAI Agents SDK",
          "dspy": "DSPy", "crew": "CrewAI"}
PACKAGES = {"pydantic": "pydantic-ai-slim", "agents": "openai-agents",
            "dspy": "dspy", "crew": "crewai"}


def grounding():
    # Read the curated literal without importing the production retriever.
    tree = ast.parse((Path(__file__).parents[1] / "api/rag/store.py").read_text(encoding="utf-8"))
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == "_DOCS" for t in node.targets):
            return next(d["text"] for d in ast.literal_eval(node.value) if d["id"] == "general")
    raise ValueError("existing general agronomy passage not found")


def local_only():
    for key, value in {
        "OTEL_SDK_DISABLED": "true", "CREWAI_DISABLE_TELEMETRY": "true",
        "CREWAI_TRACING_ENABLED": "false", "OPENAI_AGENTS_DISABLE_TRACING": "1",
        "DO_NOT_TRACK": "1", "ANONYMIZED_TELEMETRY": "False",
        "DSPY_DISABLE_CACHE": "true", "LITELLM_TELEMETRY": "False",
        "LANGCHAIN_TRACING_V2": "false", "LANGSMITH_TRACING": "false",
        "OPENAI_API_KEY": "local-placeholder-not-a-secret",
        "OPENAI_BASE_URL": BASE_URL,
    }.items():
        os.environ[key] = value
    for key in list(os.environ):
        if any(part in key.upper() for part in ("API_KEY", "TOKEN", "SECRET")) and key != "OPENAI_API_KEY":
            os.environ.pop(key, None)
    original_resolve = socket.getaddrinfo
    original_connect = socket.socket.connect
    original_connect_ex = socket.socket.connect_ex

    def check(host):
        if host == "localhost":
            return
        try:
            if ipaddress.ip_address(host).is_loopback:
                return
        except ValueError:
            pass
        raise OSError("workbench denies non-loopback network access")

    def resolve(host, *args, **kwargs):
        check(host)
        return original_resolve(host, *args, **kwargs)

    def connect(sock, address):
        check(address[0])
        return original_connect(sock, address)

    def connect_ex(sock, address):
        check(address[0])
        return original_connect_ex(sock, address)

    socket.getaddrinfo = resolve
    socket.socket.connect = connect
    socket.socket.connect_ex = connect_ex


def run(framework, passage):
    prompt = ("Use only this passage. Give two short crop-hygiene actions in English. "
              "No pesticide doses. Answer in under 60 words.\nPassage: " + passage)
    if framework == "pydantic":
        from pydantic_ai import Agent
        from pydantic_ai.models.openai import OpenAIModel
        from pydantic_ai.providers.openai import OpenAIProvider
        import httpx
        from openai import AsyncOpenAI
        client = AsyncOpenAI(base_url=BASE_URL, api_key="local-placeholder-not-a-secret",
                             max_retries=0, timeout=60, http_client=httpx.AsyncClient(trust_env=False))
        agent = Agent(OpenAIModel(MODEL, provider=OpenAIProvider(openai_client=client)),
                      instrument=False, retries=0)
        result = agent.run_sync(prompt, model_settings={"max_tokens": MAX_TOKENS, "temperature": 0})
        return result.output, str(result.usage())
    if framework == "agents":
        from agents import Agent, ModelSettings, OpenAIChatCompletionsModel, Runner, set_tracing_disabled
        from openai import AsyncOpenAI
        import httpx
        set_tracing_disabled(True)
        client = AsyncOpenAI(base_url=BASE_URL, api_key="local-placeholder-not-a-secret",
                             max_retries=0, timeout=60, http_client=httpx.AsyncClient(trust_env=False))
        agent = Agent(name="Local agronomy comparison", model=OpenAIChatCompletionsModel(model=MODEL, openai_client=client),
                      model_settings=ModelSettings(max_tokens=MAX_TOKENS, temperature=0))
        result = Runner.run_sync(agent, prompt, max_turns=1)
        return str(result.final_output), str(result.context_wrapper.usage)
    if framework == "dspy":
        import dspy
        import litellm
        litellm.telemetry = False
        litellm.callbacks = []
        dspy.configure_cache(enable_disk_cache=False, enable_memory_cache=False)
        lm = dspy.LM("openai/" + MODEL, api_base=BASE_URL, api_key="local-placeholder-not-a-secret",
                     max_tokens=MAX_TOKENS, temperature=0, cache=False, num_retries=0, timeout=60)
        with dspy.context(lm=lm):
            result = dspy.Predict("question -> answer")(question=prompt)
        return result.answer, str(lm.history[-1].get("usage", {}))
    from crewai import Agent, Crew, LLM, Task
    import litellm
    litellm.telemetry = False
    litellm.callbacks = []
    llm = LLM(model="openai/" + MODEL, base_url=BASE_URL, api_key="local-placeholder-not-a-secret",
              max_tokens=MAX_TOKENS, temperature=0, timeout=60, num_retries=0)
    agent = Agent(role="Crop hygiene assistant", goal="Summarize only the supplied passage",
                  backstory="You give brief source-grounded hygiene advice.", llm=llm,
                  allow_delegation=False, max_iter=1, max_retry_limit=0, verbose=False)
    task = Task(description=prompt, expected_output="Two short hygiene actions, no pesticide doses.", agent=agent)
    result = Crew(agents=[agent], tasks=[task], memory=False, cache=False,
                  share_crew=False, verbose=False).kickoff()
    return result.raw, str(result.token_usage)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("framework", choices=LABELS)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if not args.output.parent.is_dir():
        parser.error("evidence parent directory must already exist")
    local_only()
    passage = grounding()
    record = {"framework": LABELS[args.framework], "model": MODEL, "base_url": BASE_URL,
              "max_output_tokens": MAX_TOKENS, "network_policy": "loopback-only",
              "timestamp_utc": datetime.now(timezone.utc).isoformat(),
              "command": subprocess.list2cmdline([sys.executable, *sys.argv]),
              "grounding_source": "KrishiBondhuVision/api/rag/store.py::_DOCS[general]",
              "passage": passage, "versions": {}, "success": False,
              "response": None, "error": None, "scope": "local SDK comparison, not production or multiagent"}
    start = time.monotonic()
    try:
        record["versions"] = {name: version(name) for name in (PACKAGES[args.framework], "openai")}
        response, usage = run(args.framework, passage)
        if not isinstance(response, str) or not response.strip():
            raise ValueError("SDK returned no text")
        record.update(success=True, response=response, usage=usage)
    except Exception as exc:
        record["error"] = f"{type(exc).__name__}: {exc}"
        record["traceback"] = traceback.format_exc()
    record["elapsed_seconds"] = round(time.monotonic() - start, 3)
    args.output.write_text(json.dumps(record, indent=2, ensure_ascii=True) + "\n", encoding="utf-8")
    print(json.dumps(record, indent=2, ensure_ascii=True))
    return 0 if record["success"] else 1


if __name__ == "__main__":
    sys.exit(main())

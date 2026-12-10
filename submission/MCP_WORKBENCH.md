# Read-Only MCP Workbench

Three distinct **local development services**, implemented in Python with the
existing `mcp==2.3.0` SDK (`mcp.server.mcpserver.MCPServer`). Each invocation
starts a separate server process over **stdio**. These are not deployed services
and do not modify the existing market MCP server or production API.

| Exact Server Name | Tool Allowlist | Capability / Purpose | Language | Transport | Verified Result |
|---|---|---|---|---|---|
| `krishibondhu-agronomy-workbench` | `lookup_agronomy_card(card)` | Read one curated KB card: `rice_blast`, `late_blight`, or `general`. | Python | stdio | Initialize, list, rice-blast call succeeded; invalid card rejected. |
| `krishibondhu-weather-workbench` | `get_dhaka_weather()` | Public Open-Meteo current weather at fixed Dhaka coordinates, 23.8103 / 90.4125. | Python | stdio | Initialize, list, actual public API call succeeded. |
| `krishibondhu-warehouse-workbench` | `summarize_price_snapshot()` | Read-only aggregate of the fixed CSV DuckDB readback, grouped by crop/unit/date/source. | Python | stdio | Initialize, list, aggregate call succeeded: 22 rows, 22 groups. |

## Boundaries

- Each server exposes exactly its one listed tool; `execute_sql` was actually
  called and rejected as an unknown tool on all three.
- No arbitrary paths, URLs, SQL statements, write tools, credentials, or API keys
  are accepted. Weather and warehouse tools take no arguments.
- Tool annotations: `readOnlyHint=true`, `destructiveHint=false`,
  `idempotentHint=true`; `openWorldHint=true` only for the public weather call.
- Initialize advertised tools with `listChanged=false`. SDK also advertises
  empty prompts/resources capabilities; no prompt or resource is registered.
- Agronomy reads the literal `_DOCS` from `KrishiBondhuVision/api/rag/store.py`
  using AST parsing, without executing API code or initializing a database.
  This is curated reference, not an LLM run, diagnosis, or personalized advice.
  Treatment references require local extension/product-label verification.
- Weather is **development-only**, not a production integration or warning
  service. Provider/network/invalid-response failures propagate as MCP errors;
  there is no canned success or offline weather fallback. The successful call
  returned source time `2026-11-20T22:30`, with units retained in raw evidence.
- Warehouse reads only
  `submission/evidence/data/csv-snapshot-03/duckdb-readback.csv`. This is a local
  CSV aggregate of an existing DuckDB readback, **not an additional DuckDB
  execution**, live feed, or general SQL service. Its source dates are retained
  (`2026-11-20` in this run); differing units/dates/sources are not averaged
  together. Empty or invalid snapshots fail rather than inventing data.

## Reproduce

From repository root, using the existing shared environment (no installation):

```powershell
& "F:\KrishiBondhu\KrishiBondhuVision\.venv\Scripts\python.exe" "KrishiBondhuVision\scripts\test_mcp_workbench.py"
& "F:\KrishiBondhu\KrishiBondhuVision\.venv\Scripts\python.exe" "KrishiBondhuVision\scripts\mcp_workbench_probe.py"
```

To launch an individual service for any stdio MCP client:

```powershell
& "F:\KrishiBondhu\KrishiBondhuVision\.venv\Scripts\python.exe" "mcp-server\workbench_services.py" agronomy
& "F:\KrishiBondhu\KrishiBondhuVision\.venv\Scripts\python.exe" "mcp-server\workbench_services.py" weather
& "F:\KrishiBondhu\KrishiBondhuVision\.venv\Scripts\python.exe" "mcp-server\workbench_services.py" warehouse
```

## Evidence

`submission/evidence/mcp-workbench-probe.json` contains actual SDK responses for
each server: initialize/server identity/capabilities, complete tool listing and
schemas/annotations, call results, invalid-card rejection, and unknown-tool
rejection. The probe exits nonzero if any service fails; each run replaces only
its own evidence file. Recorded environment: Python 3.10.5, MCP 2.3.0,
protocol `2025-11-25`.

Focused tests: **3 passed**. Tests cover real curated lookup and fixed snapshot
aggregate, plus an explicitly mocked network-failure check. That failure test
is not counted as live weather evidence. Initial test run failed because the
service file did not yet exist. Final actual MCP run: **3/3 succeeded**.
No full production suite was run for this isolated, time-bounded task. No portal
changes, production integration changes, environment installs, or commits.

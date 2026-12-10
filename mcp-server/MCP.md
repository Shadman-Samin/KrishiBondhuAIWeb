# MCP Disclosure — KrishiBondhu AI (PentaFarmers)

## MCP servers BUILT by the team (custom)

| Server | Tools | Transports | Repo path |
|---|---|---|---|
| `krishibondhu-market` v1.0.0 | `get_market_prices`, `get_price_history`, `get_health` | Stdio (JSON-RPC 2.0) + SSE (`GET /sse`, `POST /messages`) | `mcp-server/server.py` |
| KrishiBondhu demo Space | The Gradio app's own endpoints (predict / chat / market) | Streamable HTTP MCP (`demo.launch(mcp_server=True)` → `/gradio_api/mcp`) | `space-demo/app.py` |

Run: `python mcp-server/server.py stdio` or `python mcp-server/server.py sse` (`MCP_PORT`, default 8765).
Stdlib only — no new dependencies. Tool data flows backend `/market-prices` → last-good →
shipped `market-prices.json` dataset, so tools never crash offline. The SSE path is an
experimental partial transport (a single hello frame; POST replies are ordinary JSON, not
event-stream messages) — describe the server as "Stdio + experimental SSE", not as a full
standard MCP SSE implementation.

## MCP Servers Used Locally

KrishiBondhuVision/scripts/mcp_used.py initialized Fetch, Filesystem and Git MCP servers and invoked fetch (DAM page), read_file (repository guide), and git_status on Nov 20. These are verified local development-time tools, not shipped product runtime components. CloudCamp auth/competition-KB usage remains team-reported with evidence pending.

| Server | Purpose | Used where |
|---|---|---|
| Fetch MCP (public) | Fetch the DAM public page | Verified local probe; not shipped |
| Filesystem MCP | Read the repository guide | Verified local read_file probe; not shipped |
| Git MCP | Inspect the working tree | Verified local git_status probe; not shipped |
| CloudCamp BD auth MCP (`cloudcamp-bd`) | Read competition knowledge base / submission rules | Team-reported, planning only; not shipped |

## Clients / Hosts

- Hosts: Claude / VS Code MCP host (team-reported development use) and the Python MCP SDK probe script (verified local use). The LangGraph agent retrieves agronomy passages; it is not a market MCP client.
- Clients disclose `clientInfo`; server answers `initialize` with `protocolVersion 2024-11-05`.

## Permission boundaries + reuse

- Tools are **read-only** (no writes, no PII, no secrets in tool output).
- `BACKEND_URL` env scopes which backend the tools query. The backend's CORS is
  configurable via `CORS_ORIGINS` and defaults to `*` on the public demo.
- Market tools consume the REST backend's price/history endpoints. The LangGraph agent does not call these MCP tools.

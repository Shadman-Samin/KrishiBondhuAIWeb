"""Actually initialize, list and call each isolated MCP service; persist raw evidence."""
import asyncio
from datetime import datetime, timezone
from importlib.metadata import version
import json
from pathlib import Path
import sys

import anyio
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

ROOT = Path(__file__).resolve().parents[2]
EVIDENCE = ROOT / "submission/evidence/mcp-workbench-probe.json"
CASES = (
    ("agronomy", "krishibondhu-agronomy-workbench", "lookup_agronomy_card", {"card": "rice_blast"}),
    ("weather", "krishibondhu-weather-workbench", "get_dhaka_weather", {}),
    ("warehouse", "krishibondhu-warehouse-workbench", "summarize_price_snapshot", {}),
)


async def probe(choice, expected_name, tool, arguments):
    record = {"service": choice, "expected_name": expected_name, "language": "Python",
              "transport": "stdio", "tool": tool, "arguments": arguments, "success": False}
    params = StdioServerParameters(command=sys.executable,
                                   args=[str(ROOT / "mcp-server/workbench_services.py"), choice])
    try:
        with anyio.fail_after(55):
            async with stdio_client(params) as (read, write):
                async with ClientSession(read, write, read_timeout_seconds=30) as session:
                    initialized = await session.initialize()
                    record["initialize"] = initialized.model_dump(mode="json", by_alias=True)
                    listing = await session.list_tools()
                    record["list_tools"] = listing.model_dump(mode="json", by_alias=True)
                    result = await session.call_tool(tool, arguments)
                    record["call_tool"] = result.model_dump(mode="json", by_alias=True)
                    record["success"] = (initialized.server_info.name == expected_name
                                         and [item.name for item in listing.tools] == [tool]
                                         and not result.is_error and bool(result.content))
                    if choice == "agronomy":
                        denied = await session.call_tool(tool, {"card": "../../secret"})
                        record["rejected_card"] = denied.model_dump(mode="json", by_alias=True)
                        record["success"] = record["success"] and denied.is_error
                    denied = await session.call_tool("execute_sql", {"sql": "SELECT 1"})
                    record["rejected_unknown_tool"] = denied.model_dump(mode="json", by_alias=True)
                    record["success"] = record["success"] and denied.is_error
    except Exception as exc:
        record["success"] = False
        record["error"] = repr(exc)
    return record


async def main():
    results = []
    for case in CASES:
        record = await probe(*case)
        results.append(record)
        print(f"{record['expected_name']}: {'SUCCESS' if record['success'] else 'FAILURE'}", flush=True)
    evidence = {"recorded_at_utc": datetime.now(timezone.utc).isoformat(),
                "scope": "Local development only; genuine stdio MCP calls, no deployment claims",
                "python_version": sys.version, "mcp_version": version("mcp"), "services": results}
    if not EVIDENCE.parent.is_dir():
        raise FileNotFoundError("Expected submission/evidence directory")
    EVIDENCE.write_text(json.dumps(evidence, indent=2, ensure_ascii=True) + "\n", encoding="utf-8")
    print(EVIDENCE)
    return 0 if all(record["success"] for record in results) else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))

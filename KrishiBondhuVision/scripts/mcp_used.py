"""Probe the third-party MCP servers used during the build.

Run: .venv\\Scripts\\python.exe scripts\\mcp_used.py

Servers: mcp-server-fetch (uvx), @modelcontextprotocol/server-filesystem (npx),
mcp-server-git (uvx). Each is started over stdio, handshaken, and called once.
"""
import asyncio
import os

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


async def probe(name, cmd, args, tool, targs):
    params = StdioServerParameters(command=cmd, args=args, env=dict(os.environ))
    async with stdio_client(params) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            tools = await session.list_tools()
            print(name, "tools:", [t.name for t in tools.tools])
            result = await session.call_tool(tool, targs)
            text = result.content[0].text if result.content else ""
            print(name, "call", tool, "->", len(text), "chars")


async def main():
    await probe(
        "FILESYSTEM",
        "npx.cmd",
        ["-y", "@modelcontextprotocol/server-filesystem", ROOT],
        "read_file",
        {"path": os.path.join(ROOT, "AGENTS.md")},
    )
    await probe(
        "GIT",
        os.path.join(ROOT, ".venv", "Scripts", "uvx.exe"),
        ["mcp-server-git", "--repository", ROOT],
        "git_status",
        {"repo_path": ROOT},
    )
    await probe(
        "FETCH",
        os.path.join(ROOT, ".venv", "Scripts", "uvx.exe"),
        ["mcp-server-fetch"],
        "fetch",
        {"url": "https://market.dam.gov.bd/?L=E", "max_length": 2000},
    )


if __name__ == "__main__":
    asyncio.run(main())

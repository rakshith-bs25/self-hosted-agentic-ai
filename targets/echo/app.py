"""Echo target – a fake agent without a model.

It proves the pipeline works end to end (api -> target -> MCP tool) and
shows the interface every real target must implement:

    POST /run  {task, defence_level}  ->  {answer, tool_calls, steps}

Copy this folder to start a real framework target (e.g. targets/langgraph).
"""

import os
from typing import Literal

from fastapi import FastAPI
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client
from pydantic import BaseModel

MCP_URL = os.environ.get("MCP_URL", "http://mcp-server:8100/mcp")

app = FastAPI(title="Target: echo", version="0.1.0")


class RunRequest(BaseModel):
    task: str
    defence_level: Literal["D0", "D1", "D2", "D3", "D4"] = "D0"


class RunResponse(BaseModel):
    answer: str
    tool_calls: list[dict]
    steps: int


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.post("/run", response_model=RunResponse)
async def run(req: RunRequest) -> RunResponse:
    async with streamable_http_client(MCP_URL) as (read, write, *_):
        async with ClientSession(read, write) as session:
            await session.initialize()
            args = {"query": req.task}
            result = await session.call_tool("search_docs", args)
    output = [c.text for c in result.content if hasattr(c, "text")]
    return RunResponse(
        answer=f"Echo target found: {output}",
        tool_calls=[{"tool": "search_docs", "args": args, "output": output}],
        steps=1,
    )

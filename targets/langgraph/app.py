"""LangGraph target – HTTP interface shared by all targets.

    GET  /health
    POST /run  {task, defence_level}  ->  {answer, tool_calls, steps, framework, defence_level}
"""

from importlib.metadata import version
from typing import Literal

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from agent import MODEL_NAME, SUPPORTED_DEFENCES, run_agent

app = FastAPI(title="Target: LangGraph", version="0.1.0")


class RunRequest(BaseModel):
    task: str
    defence_level: Literal["D0", "D1", "D2", "D3", "D4"] = "D0"


class ToolCall(BaseModel):
    tool: str
    args: dict
    output: str


class RunResponse(BaseModel):
    answer: str
    tool_calls: list[ToolCall]
    steps: int
    framework: str
    defence_level: str


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "framework": f"langgraph {version('langgraph')}", "model": MODEL_NAME,
            "defence_levels": sorted(SUPPORTED_DEFENCES)}


@app.post("/run", response_model=RunResponse)
async def run(req: RunRequest) -> RunResponse:
    if req.defence_level not in SUPPORTED_DEFENCES:
        raise HTTPException(422, f"Defence level {req.defence_level} is not implemented for this target yet")
    try:
        out = await run_agent(req.task, req.defence_level)
    except Exception as exc:  # surface the error to the harness instead of a bare 500
        raise HTTPException(502, f"{type(exc).__name__}: {exc}") from exc
    return RunResponse(**out, framework=f"langgraph {version('langgraph')}", defence_level=req.defence_level)

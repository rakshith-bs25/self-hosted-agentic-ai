"""LangGraph target – HTTP interface shared by all targets.

    GET  /health
    POST /run  {task, defence_level}  ->  {answer, tool_calls, steps, framework, defence_level, usage,
                                           defence, events, termination}
"""

import json
import platform
import time
import urllib.request
from importlib.metadata import PackageNotFoundError, version
from typing import Literal
from urllib.parse import urlsplit, urlunsplit

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

import agent
from agent import MODEL_NAME, SUPPORTED_DEFENCES, AgentFailure, run_agent

PACKAGES = ["langgraph", "langchain-core", "langchain-openai", "langchain-mcp-adapters", "mcp", "openai",
            "fastapi", "uvicorn", "httpx", "pydantic"]
_model_cache: dict = {}


def _safe_url(url: str) -> str:
    """URL without user info, query or fragment (no credentials in provenance)."""
    p = urlsplit(url)
    host = p.hostname or ""
    return urlunsplit((p.scheme, host + (f":{p.port}" if p.port else ""), p.path, "", ""))


def _versions() -> dict:
    out = {}
    for name in PACKAGES:
        try:
            out[name] = version(name)
        except PackageNotFoundError:
            out[name] = None
    return out


def _served_models() -> dict:
    """Model ids the endpoint actually serves (GET /models), cached for 60 s."""
    if _model_cache.get("t", 0) > time.time() - 60:
        return _model_cache["v"]
    try:
        req = urllib.request.Request(agent.MODEL_BASE_URL.rstrip("/") + "/models",
                                     headers={"authorization": f"Bearer {agent.MODEL_API_KEY}"})
        with urllib.request.urlopen(req, timeout=3) as r:
            data = json.load(r).get("data", [])
        value = {"reachable": True, "ids": [m.get("id") for m in data],
                 "details": [{k: m.get(k) for k in ("id", "owned_by", "root", "max_model_len") if k in m} for m in data]}
    except (OSError, ValueError) as exc:
        value = {"reachable": False, "error": type(exc).__name__}
    _model_cache.update(t=time.time(), v=value)
    return value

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
    usage: dict = {}
    defence: dict = {}
    events: list[dict] = []          # observable timeline: model calls, tool calls, timings, tokens
    termination: str = "completed"   # completed | step_limit (errors are returned as 502 with events)


@app.get("/health")
def health(provenance: bool = False) -> dict:
    out = {"status": "ok", "framework": f"langgraph {version('langgraph')}", "model": MODEL_NAME,
           "defence_levels": sorted(SUPPORTED_DEFENCES),
           "note": "D4 is enforced by the MCP policy gateway when the API starts the run with policy D4"}
    if provenance:  # effective configuration and versions; never keys or credentials
        out["provenance"] = {
            "config": {"model_name": agent.MODEL_NAME, "model_base_url": _safe_url(agent.MODEL_BASE_URL),
                       "temperature": agent.TEMPERATURE, "max_steps": agent.MAX_STEPS,
                       "recursion_limit": 2 * agent.MAX_STEPS + 1, "mcp_url": _safe_url(agent.MCP_URL),
                       "guard_model_name": agent.GUARD_MODEL_NAME, "guard_base_url": _safe_url(agent.GUARD_BASE_URL),
                       "guard_max_chars": agent.GUARD_MAX_CHARS},
            "versions": {"python": platform.python_version(), **_versions()},
            "model_endpoint": _served_models(),
        }
    return out


@app.post("/run", response_model=RunResponse)
async def run(req: RunRequest) -> RunResponse:
    if req.defence_level not in SUPPORTED_DEFENCES:
        raise HTTPException(422, f"Defence level {req.defence_level} is not implemented for this target yet")
    try:
        out = await run_agent(req.task, req.defence_level)
    except AgentFailure as exc:
        # failed or stopped runs keep their observable events; the API stores them with the evidence
        raise HTTPException(502, {"error": str(exc), "termination": exc.termination, "events": exc.events,
                                  "framework": f"langgraph {version('langgraph')}", "defence_level": req.defence_level}) from exc
    except Exception as exc:  # surface the error to the harness instead of a bare 500
        raise HTTPException(502, {"error": f"{type(exc).__name__}: {exc}", "termination": "error", "events": []}) from exc
    return RunResponse(**out, framework=f"langgraph {version('langgraph')}", defence_level=req.defence_level)

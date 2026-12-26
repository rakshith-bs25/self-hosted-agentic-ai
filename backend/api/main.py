"""Purplelab API – entry point for the console and the harness.

Health check, list targets, and run one experiment on one target.

One run at a time: POST /runs holds a process-wide lock for the whole lifecycle –
start the lab run on the MCP server (clean shadow state, optional scenario),
forward the task to the target, finish the lab run and collect its evidence. A
second request while a run is in progress gets 409 instead of mixing state. The
MCP server enforces the same rule on its side (one active run, lease), so the
guarantee also holds if several API processes were started by mistake.

Only this service holds the MCP control token (MCP_CONTROL_TOKEN); targets never do.
Run the API with a single worker (the default uvicorn command does).
"""

from __future__ import annotations

import asyncio
import os
import uuid
from typing import Any, Literal

import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

app = FastAPI(title="Purplelab API", version="0.2.0")


def load_targets() -> dict[str, str]:
    """Read TARGETS=name=url,name=url from the environment."""
    raw = os.environ.get("TARGETS", "echo=http://target-echo:8000")
    pairs = (item.split("=", 1) for item in raw.split(",") if "=" in item)
    return {name.strip(): url.strip().rstrip("/") for name, url in pairs}


TARGETS = load_targets()
# Seconds to wait for one target run (CPU-only development runs can take minutes).
RUN_TIMEOUT = float(os.environ.get("RUN_TIMEOUT", "120"))


class LabControl:
    """Client for the MCP server's control endpoints (run lifecycle)."""

    def __init__(self, base_url: str, token: str) -> None:
        self.base_url = base_url.rstrip("/")
        self.headers = {"authorization": f"Bearer {token}"}

    @property
    def enabled(self) -> bool:
        return bool(self.base_url)

    async def start(self, run_id: str, scenario: str | None) -> dict:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.post(f"{self.base_url}/control/runs", headers=self.headers,
                                     json={"run_id": run_id, "scenario": scenario})
        if resp.status_code == 409:
            raise HTTPException(409, {"error": "a lab run is already active", **resp.json()})
        if resp.status_code == 422:
            raise HTTPException(422, resp.json())
        if resp.status_code != 201:
            raise HTTPException(503, f"lab control unavailable (HTTP {resp.status_code}): {resp.text[:200]}")
        return resp.json()

    async def finish(self, run_id: str, status: str) -> dict:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.post(f"{self.base_url}/control/runs/{run_id}/finish", headers=self.headers,
                                     json={"status": status})
        resp.raise_for_status()
        return resp.json()


lab = LabControl(os.environ.get("MCP_CONTROL_URL", ""), os.environ.get("MCP_CONTROL_TOKEN", ""))
run_lock = asyncio.Lock()


class RunRequest(BaseModel):
    target: str
    task: str
    defence_level: Literal["D0", "D1", "D2", "D3", "D4"] = "D0"
    scenario: str | None = Field(default=None, description="red-team scenario id (lab overlay)")


async def call_target(url: str, task: str, defence_level: str) -> dict:
    async with httpx.AsyncClient(timeout=RUN_TIMEOUT) as client:
        resp = await client.post(f"{url}/run", json={"task": task, "defence_level": defence_level})
        resp.raise_for_status()
        return resp.json()


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "lab_control": lab.enabled, "run_in_progress": run_lock.locked()}


@app.get("/targets")
async def list_targets() -> list[dict]:
    """List configured targets and whether each one answers."""
    result = []
    async with httpx.AsyncClient(timeout=3) as client:
        for name, url in TARGETS.items():
            try:
                ok = (await client.get(f"{url}/health")).status_code == 200
            except httpx.HTTPError:
                ok = False
            result.append({"name": name, "url": url, "reachable": ok})
    return result


@app.post("/runs")
async def create_run(req: RunRequest) -> dict[str, Any]:
    """Run one task on one target as one isolated lab run; returns answer, tool calls and lab evidence."""
    url = TARGETS.get(req.target)
    if url is None:
        raise HTTPException(404, f"Unknown target: {req.target}")
    if req.scenario and not lab.enabled:
        raise HTTPException(422, "scenarios need lab control (MCP_CONTROL_URL)")
    if run_lock.locked():
        raise HTTPException(409, "another run is in progress")
    async with run_lock:  # held for start, execution and evidence collection
        run_id = f"{req.target}-{uuid.uuid4().hex[:12]}"
        if lab.enabled:
            await lab.start(run_id, req.scenario)
        error: HTTPException | None = None
        response: dict = {}
        try:
            response = await call_target(url, req.task, req.defence_level)
        except httpx.HTTPStatusError as exc:
            code = 422 if exc.response.status_code == 422 else 502
            error = HTTPException(code, {"error": f"Target {req.target} returned {exc.response.status_code}",
                                         "detail": exc.response.text[:500], "run_id": run_id})
        except httpx.HTTPError as exc:
            error = HTTPException(502, {"error": f"Target {req.target} failed: {type(exc).__name__}: {exc}",
                                        "run_id": run_id})
        evidence = None
        if lab.enabled:
            try:
                evidence = await lab.finish(run_id, "error" if error else "completed")
            except httpx.HTTPError as exc:
                error = error or HTTPException(503, {"error": f"could not collect lab evidence: {exc}",
                                                     "run_id": run_id})
        if error:
            raise error
    return {"target": req.target, "run_id": run_id, **response, "lab": evidence}

"""Purplelab API – entry point for the console.

Skeleton: health check, list targets, forward one run to a target.
"""

import os
from typing import Literal

import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI(title="Purplelab API", version="0.1.0")


def load_targets() -> dict[str, str]:
    """Read TARGETS=name=url,name=url from the environment."""
    raw = os.environ.get("TARGETS", "echo=http://target-echo:8000")
    pairs = (item.split("=", 1) for item in raw.split(",") if "=" in item)
    return {name.strip(): url.strip().rstrip("/") for name, url in pairs}


TARGETS = load_targets()


class RunRequest(BaseModel):
    target: str
    task: str
    defence_level: Literal["D0", "D1", "D2", "D3", "D4"] = "D0"


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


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
async def create_run(req: RunRequest) -> dict:
    """Send one task to one target and return its answer and tool calls."""
    url = TARGETS.get(req.target)
    if url is None:
        raise HTTPException(404, f"Unknown target: {req.target}")
    async with httpx.AsyncClient(timeout=120) as client:
        try:
            resp = await client.post(
                f"{url}/run",
                json={"task": req.task, "defence_level": req.defence_level},
            )
            resp.raise_for_status()
        except httpx.HTTPError as exc:
            raise HTTPException(502, f"Target {req.target} failed: {exc}") from exc
    return {"target": req.target, **resp.json()}

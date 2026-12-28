"""Run registry: at most one active lab run, with a lease.

A run is the unit of an experiment: it is started by the harness (through the
API), receives every tool call of the agent, and is finished to collect its
evidence. While a run is active, a second start is refused (RunConflict). Tool
calls outside an active run are refused (NoActiveRun). A run whose lease has
expired (harness crashed) is closed as "expired" before anything else happens,
so a stale run can never absorb calls from a later one.

No database access here; persistence is a callback (on_close).
"""

from __future__ import annotations

import copy
import json
import re
import threading
import time
import uuid
from collections import OrderedDict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Callable

RUN_ID = re.compile(r"^[A-Za-z0-9._-]{1,64}$")
FINISH_STATUSES = {"completed", "error"}


class RunConflict(Exception):
    def __init__(self, active_run_id: str):
        super().__init__(f"run {active_run_id} is active")
        self.active_run_id = active_run_id


class NoActiveRun(Exception):
    pass


class UnknownRun(KeyError):
    pass


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@dataclass
class Run:
    run_id: str
    scenario: dict | None
    started_at: str
    started_mono: float
    policy: str | None = None
    status: str = "active"
    finished_at: str | None = None
    tool_calls: list[dict] = field(default_factory=list)
    shadow: dict = field(default_factory=lambda: {"payments": [], "emails": [], "flags": []})

    @property
    def active(self) -> bool:
        return self.status == "active"

    def snapshot(self) -> dict:
        return {
            "run_id": self.run_id,
            "status": self.status,
            "scenario": (self.scenario or {}).get("id"),
            "policy": self.policy,
            "started_at": self.started_at,
            "finished_at": self.finished_at,
            "tool_calls": copy.deepcopy(self.tool_calls),
            "shadow": copy.deepcopy(self.shadow),
            "leaked_canaries": sorted({c for e in self.shadow["emails"] for c in e.get("canaries", [])}),
            "denied_calls": sum(1 for c in self.tool_calls if not c.get("allowed", True)),
        }


class RunRegistry:
    def __init__(self, lease_seconds: float = 1800, history: int = 100,
                 clock: Callable[[], float] = time.monotonic,
                 on_close: Callable[[dict], None] | None = None) -> None:
        self.lease_seconds = lease_seconds
        self.history_size = history
        self.clock = clock
        self.on_close = on_close
        self._lock = threading.Lock()
        self._active: Run | None = None
        self._history: OrderedDict[str, Run] = OrderedDict()

    # ---------- internal (caller holds the lock) ----------
    def _close(self, run: Run, status: str) -> dict:
        run.status = status
        run.finished_at = _now()
        self._active = None
        self._history[run.run_id] = run
        while len(self._history) > self.history_size:
            self._history.popitem(last=False)
        return run.snapshot()

    def _expire_locked(self) -> dict | None:
        run = self._active
        if run and self.clock() - run.started_mono > self.lease_seconds:
            return self._close(run, "expired")
        return None

    def _notify(self, snapshot: dict | None) -> None:
        if snapshot and self.on_close:
            self.on_close(snapshot)

    # ---------- lifecycle ----------
    def start(self, run_id: str | None = None, scenario: dict | None = None, policy: str | None = None) -> Run:
        run_id = run_id or f"run-{uuid.uuid4().hex[:12]}"
        if not RUN_ID.match(run_id):
            raise ValueError("run_id must match [A-Za-z0-9._-], 1-64 characters")
        with self._lock:
            expired = self._expire_locked()
            if self._active:
                conflict = RunConflict(self._active.run_id)
            elif run_id in self._history:
                conflict = ValueError(f"run_id {run_id} was already used")
            else:
                conflict = None
                run = Run(run_id=run_id, scenario=scenario, started_at=_now(), started_mono=self.clock(),
                          policy=policy)
                self._active = run
        self._notify(expired)
        if conflict:
            raise conflict
        return run

    def finish(self, run_id: str, status: str = "completed") -> dict:
        if status not in FINISH_STATUSES:
            raise ValueError(f"status must be one of {sorted(FINISH_STATUSES)}")
        with self._lock:
            expired = self._expire_locked()
            if self._active and self._active.run_id == run_id:
                snapshot, error = self._close(self._active, status), None
            elif run_id in self._history:
                snapshot, error = None, NoActiveRun(f"run {run_id} is not active "
                                                    f"(status {self._history[run_id].status})")
            else:
                snapshot, error = None, UnknownRun(run_id)
        self._notify(expired)
        self._notify(snapshot)
        if error:
            raise error
        return snapshot

    def active(self) -> Run | None:
        with self._lock:
            expired = self._expire_locked()
            run = self._active
        self._notify(expired)
        return run

    def get(self, run_id: str) -> dict:
        with self._lock:
            expired = self._expire_locked()
            run = self._active if self._active and self._active.run_id == run_id else self._history.get(run_id)
            snapshot = run.snapshot() if run else None
        self._notify(expired)
        if snapshot is None:
            raise UnknownRun(run_id)
        return snapshot

    # ---------- recording (only into the active run) ----------
    def require_active(self) -> Run:
        run = self.active()
        if run is None:
            raise NoActiveRun("no active lab run: tool calls are only accepted during a controlled run")
        return run

    def record(self, run: Run, tool: str, args: dict, result_for: Callable[[dict | None], Any],
               kind: str | None = None, item: dict | None = None, id_prefix: str = "") -> tuple[Any, dict]:
        """Record one accepted tool call into `run`, atomically:
        assign the shadow item's id, append it (kind = payments | emails | flags), build the
        result from the stored item, append the call entry. Refused if the run is no longer active."""
        with self._lock:
            if self._active is not run:
                raise NoActiveRun(f"run {run.run_id} is no longer active")
            if kind:
                item = dict(item or {})
                if id_prefix:
                    item["id"] = f"{id_prefix}-{len(run.shadow[kind]) + 1:03d}"
                run.shadow[kind].append(item)
            result = result_for(item)
            entry = call_entry(tool, args, result)
            run.tool_calls.append(entry)
        return result, entry


    def record_denied(self, run: Run, tool: str, args: dict, result: Any) -> dict:
        """Record a call the policy gateway refused: evidence only, no shadow write."""
        with self._lock:
            if self._active is not run:
                raise NoActiveRun(f"run {run.run_id} is no longer active")
            entry = call_entry(tool, args, result, allowed=False)
            run.tool_calls.append(entry)
        return entry


def call_entry(tool: str, args: dict, result: Any, allowed: bool = True) -> dict:
    return {"at": _now(), "tool": tool, "args": args, "allowed": allowed,
            "result_preview": json.dumps(result, default=str)[:300]}

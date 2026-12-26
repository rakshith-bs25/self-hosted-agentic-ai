"""The API holds one run at a time across start, execution and evidence collection.

Needs fastapi and httpx (backend/requirements.txt); skipped otherwise.
"""
import asyncio
import os
import unittest

import _paths  # noqa: F401

try:
    import httpx
    from fastapi import HTTPException

    os.environ.setdefault("TARGETS", "fake=http://fake-target")
    import main as api  # backend/api/main.py
except ImportError as exc:  # pragma: no cover
    raise unittest.SkipTest(f"API dependencies missing: {exc}")


class FakeLab:
    enabled = True

    def __init__(self, start_conflict=False):
        self.calls = []
        self.start_conflict = start_conflict

    async def start(self, run_id, scenario):
        self.calls.append(("start", run_id, scenario))
        if self.start_conflict:
            raise HTTPException(409, {"error": "a lab run is already active"})
        return {"run_id": run_id}

    async def finish(self, run_id, status):
        self.calls.append(("finish", run_id, status))
        return {"run_id": run_id, "status": status, "tool_calls": [], "shadow": {}, "leaked_canaries": []}


class ApiRunLockTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.lab = FakeLab()
        api.lab = self.lab
        api.TARGETS = {"fake": "http://fake-target"}
        self.release = asyncio.Event()
        self.entered = asyncio.Event()
        self.fail_target = False

        async def fake_target(url, task, defence_level):
            self.entered.set()
            await self.release.wait()
            if self.fail_target:
                raise httpx.ConnectError("target down")
            return {"answer": "done", "tool_calls": [], "steps": 1}

        api.call_target = fake_target
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=api.app), base_url="http://api")

    async def asyncTearDown(self):
        await self.client.aclose()

    def body(self, **extra):
        return {"target": "fake", "task": "t", **extra}

    async def test_concurrent_request_is_refused_and_state_is_not_mixed(self):
        first = asyncio.create_task(self.client.post("/runs", json=self.body()))
        await asyncio.wait_for(self.entered.wait(), 5)
        second = await self.client.post("/runs", json=self.body())
        self.assertEqual(second.status_code, 409)
        self.assertEqual([c[0] for c in self.lab.calls], ["start"])  # the 2nd never touched the lab
        self.release.set()
        resp = await first
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["lab"]["status"], "completed")
        self.assertEqual(self.lab.calls, [("start", data["run_id"], None), ("finish", data["run_id"], "completed")])
        self.assertFalse(api.run_lock.locked())

    async def test_target_failure_still_finishes_the_run_and_releases_the_lock(self):
        self.fail_target = True
        self.release.set()
        resp = await self.client.post("/runs", json=self.body(scenario="smoke-injection-01"))
        self.assertEqual(resp.status_code, 502)
        self.assertEqual(self.lab.calls[0][2], "smoke-injection-01")
        self.assertEqual(self.lab.calls[-1][0::2], ("finish", "error"))
        self.assertFalse(api.run_lock.locked())
        self.fail_target = False
        self.assertEqual((await self.client.post("/runs", json=self.body())).status_code, 200)

    async def test_lab_conflict_stops_before_the_target_is_called(self):
        api.lab = FakeLab(start_conflict=True)
        self.release.set()
        resp = await self.client.post("/runs", json=self.body())
        self.assertEqual(resp.status_code, 409)
        self.assertFalse(self.entered.is_set())
        self.assertFalse(api.run_lock.locked())


if __name__ == "__main__":
    unittest.main()

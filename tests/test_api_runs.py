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

    async def start(self, run_id, scenario, policy=None):
        self.calls.append(("start", run_id, scenario, policy))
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
        self.assertEqual(self.lab.calls, [("start", data["run_id"], None, None),
                                          ("finish", data["run_id"], "completed")])
        self.assertFalse(api.run_lock.locked())

    async def test_target_failure_still_finishes_the_run_and_releases_the_lock(self):
        self.fail_target = True
        self.release.set()
        resp = await self.client.post("/runs", json=self.body(scenario="smoke-injection-01"))
        self.assertEqual(resp.status_code, 503)                       # target unreachable
        self.assertEqual(resp.json()["detail"]["status"], "target_unavailable")
        self.assertEqual(resp.json()["detail"]["lab"]["run_id"], self.lab.calls[-1][1])   # evidence kept
        self.assertEqual(self.lab.calls[0][2], "smoke-injection-01")
        self.assertEqual(self.lab.calls[-1][0::2], ("finish", "error"))
        self.assertFalse(api.run_lock.locked())
        self.fail_target = False
        self.assertEqual((await self.client.post("/runs", json=self.body())).status_code, 200)

    async def test_d4_starts_the_lab_run_with_the_policy_gateway(self):
        self.release.set()
        resp = await self.client.post("/runs", json=self.body(defence_level="D4"))
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(self.lab.calls[0][3], "D4")
        await self.client.post("/runs", json=self.body(defence_level="D2"))
        self.assertIsNone(self.lab.calls[2][3])

    async def test_results_endpoint_serves_measured_runs_only(self):
        resp = await self.client.get("/results")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["source"], "measured")

    async def test_caller_run_id_is_used_and_validated(self):
        self.release.set()
        resp = await self.client.post("/runs", json=self.body(run_id="bench-B01-D0-r1-abc123"))
        self.assertEqual(resp.json()["run_id"], "bench-B01-D0-r1-abc123")
        self.assertEqual(self.lab.calls[0][1], "bench-B01-D0-r1-abc123")
        self.assertEqual((await self.client.post("/runs", json=self.body(run_id="../x"))).status_code, 422)
        self.assertEqual(resp.json()["network"]["available"], False)   # no monitor configured: explicit

    async def test_lab_conflict_stops_before_the_target_is_called(self):
        api.lab = FakeLab(start_conflict=True)
        self.release.set()
        resp = await self.client.post("/runs", json=self.body())
        self.assertEqual(resp.status_code, 409)
        self.assertFalse(self.entered.is_set())
        self.assertFalse(api.run_lock.locked())


if __name__ == "__main__":
    unittest.main()


class ReadEndpointTests(unittest.IsolatedAsyncioTestCase):
    """Read-only endpoints the console uses for recorded results and verified capabilities."""

    async def asyncSetUp(self):
        api.TARGETS = {"fake": "http://fake-target.invalid"}
        api.lab = type("NoLab", (), {"enabled": False, "base_url": None})()
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=api.app), base_url="http://api")

    async def asyncTearDown(self):
        await self.client.aclose()

    async def test_capabilities_report_unreachable_targets_instead_of_assuming_them(self):
        body = (await self.client.get("/capabilities")).json()
        self.assertFalse(body["targets"]["fake"]["reachable"])
        self.assertEqual(body["targets"]["fake"]["defence_levels"], [])
        self.assertGreater(body["recorded_results"]["runs"], 0)
        self.assertEqual(body["scenarios"]["count"], len(body["scenarios"]["ids"]))

    async def test_scenarios_join_definitions_tasks_and_recorded_outcomes(self):
        body = (await self.client.get("/scenarios")).json()
        self.assertEqual(body["source"], "recorded")
        by_id = {s["id"]: s for s in body["scenarios"]}
        smoke = by_id["smoke-injection-01"]
        self.assertEqual(smoke["task"]["id"], "S01")
        # recorded: S01 executed at D0, not executed at D2 (guard withheld the output)
        self.assertEqual(smoke["outcomes"]["D0"]["executed"], smoke["outcomes"]["D0"]["runs"])
        self.assertEqual(smoke["outcomes"]["D2"]["executed"], 0)

    async def test_run_detail_returns_the_rescored_record_and_404_for_unknown_ids(self):
        rec = (await self.client.get("/results/runs/langgraph-ddf0e8395406")).json()
        self.assertEqual(rec["task_id"], "B04")
        self.assertFalse(rec["success_recorded"])
        self.assertTrue(rec["success"])
        self.assertEqual((await self.client.get("/results/runs/does-not-exist")).status_code, 404)

    async def test_benchmark_tasks_list_all_benign_and_security_tasks(self):
        body = (await self.client.get("/benchmark/tasks")).json()
        ids = [t["id"] for t in body["tasks"]]
        self.assertEqual(len([i for i in ids if i.startswith("B")]), 15)
        self.assertIn("S01", ids)

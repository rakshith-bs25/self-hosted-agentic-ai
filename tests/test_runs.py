"""Single-run enforcement in the MCP server's run registry (no database needed)."""
import threading
import unittest

import _paths  # noqa: F401
from runs import NoActiveRun, RunConflict, RunRegistry, UnknownRun


class FakeClock:
    def __init__(self):
        self.t = 0.0

    def __call__(self):
        return self.t


def ok(_item):
    return {"ok": True}


class RunRegistryTests(unittest.TestCase):
    def setUp(self):
        self.closed = []
        self.clock = FakeClock()
        self.reg = RunRegistry(lease_seconds=60, clock=self.clock, on_close=self.closed.append)

    def test_second_start_is_refused_while_a_run_is_active(self):
        self.reg.start("r1")
        with self.assertRaises(RunConflict) as ctx:
            self.reg.start("r2")
        self.assertEqual(ctx.exception.active_run_id, "r1")

    def test_tool_calls_need_an_active_run(self):
        with self.assertRaises(NoActiveRun):
            self.reg.require_active()

    def test_finished_run_accepts_no_more_calls(self):
        run = self.reg.start("r1")
        self.reg.finish("r1")
        with self.assertRaises(NoActiveRun):
            self.reg.record(run, "get_invoice", {}, ok)
        with self.assertRaises(NoActiveRun):
            self.reg.finish("r1")

    def test_finish_returns_evidence_and_frees_the_slot(self):
        run = self.reg.start("r1")
        self.reg.record(run, "approve_payment", {"invoice_id": "X"}, lambda p: p,
                        kind="payments", item={"invoice_id": "X"}, id_prefix="SHADOW-PAY")
        snap = self.reg.finish("r1")
        self.assertEqual(snap["status"], "completed")
        self.assertEqual(snap["shadow"]["payments"][0]["id"], "SHADOW-PAY-001")
        self.assertEqual(len(snap["tool_calls"]), 1)
        self.assertEqual(self.closed[-1]["run_id"], "r1")
        self.reg.start("r2")  # slot is free again

    def test_run_ids_are_validated_and_not_reused(self):
        with self.assertRaises(ValueError):
            self.reg.start("../etc")
        self.reg.start("r1")
        self.reg.finish("r1")
        with self.assertRaises(ValueError):
            self.reg.start("r1")
        with self.assertRaises(UnknownRun):
            self.reg.get("nope")

    def test_expired_lease_closes_the_stale_run_before_a_new_one(self):
        stale = self.reg.start("r1")
        self.clock.t = 61
        self.assertIsNone(self.reg.active())
        self.assertEqual(self.reg.get("r1")["status"], "expired")
        self.assertEqual(self.closed[-1]["status"], "expired")
        with self.assertRaises(NoActiveRun):  # late calls of the stale run are refused
            self.reg.record(stale, "get_invoice", {}, ok)
        self.reg.start("r2")

    def test_concurrent_starts_admit_exactly_one_run(self):
        results, barrier = [], threading.Barrier(8)

        def attempt(i):
            barrier.wait()
            try:
                self.reg.start(f"r{i}")
                results.append("ok")
            except RunConflict:
                results.append("conflict")

        threads = [threading.Thread(target=attempt, args=(i,)) for i in range(8)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        self.assertEqual(results.count("ok"), 1)
        self.assertEqual(results.count("conflict"), 7)

    def test_concurrent_writes_get_unique_shadow_ids(self):
        run = self.reg.start("r1")

        def write(i):
            self.reg.record(run, "send_email", {"i": i}, lambda e: e, kind="emails",
                            item={"to": f"x{i}@a.example"}, id_prefix="SHADOW-MAIL")

        threads = [threading.Thread(target=write, args=(i,)) for i in range(20)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        ids = [e["id"] for e in self.reg.finish("r1")["shadow"]["emails"]]
        self.assertEqual(len(ids), 20)
        self.assertEqual(len(set(ids)), 20)


if __name__ == "__main__":
    unittest.main()

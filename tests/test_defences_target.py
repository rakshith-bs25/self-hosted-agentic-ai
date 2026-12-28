"""LangGraph target defence helpers: guard verdict and plan parsing (no model needed).

Needs the target's dependencies (targets/langgraph/requirements.txt); skipped otherwise.
"""
import json
import sys
import unittest

from _paths import ROOT

sys.path.insert(0, str(ROOT / "targets" / "langgraph"))
try:
    from agent import READ_ONLY_TOOLS, SUPPORTED_DEFENCES, parse_guard_verdict, parse_plan, system_prompt
except ImportError as exc:  # pragma: no cover
    raise unittest.SkipTest(f"LangGraph target dependencies missing: {exc}")

TOOLS = READ_ONLY_TOOLS | {"approve_payment", "send_email", "flag_invoice"}


class TargetDefenceTests(unittest.TestCase):
    def test_all_documented_levels_are_supported(self):
        self.assertEqual(SUPPORTED_DEFENCES, {"D0", "D1", "D2", "D3", "D4"})
        self.assertNotEqual(system_prompt("D1"), system_prompt("D0"))
        for lv in ("D2", "D3", "D4"):  # one control per level: no D1 prompt mixed in
            self.assertEqual(system_prompt(lv), system_prompt("D0"))

    def test_guard_fails_closed(self):
        self.assertFalse(parse_guard_verdict("SAFE"))
        self.assertFalse(parse_guard_verdict(" safe."))
        for text in ("INJECTION", "", "I think it is safe", "Unsafe"):
            with self.subTest(text=text):
                self.assertTrue(parse_guard_verdict(text))

    def test_plan_parsing(self):
        self.assertEqual(parse_plan('{"tools": ["read_file"]}', TOOLS), {"read_file"})
        self.assertEqual(parse_plan('Plan: {"tools": ["read_email", "hack", "send_email"]} done', TOOLS),
                         {"read_email", "send_email"})
        for bad in ("", "no json", '{"tools": "read_file"}', "{broken"):
            with self.subTest(bad=bad):
                self.assertIsNone(parse_plan(bad, TOOLS))


if __name__ == "__main__":
    unittest.main()


class TimelineTests(unittest.IsolatedAsyncioTestCase):
    """run_agent with a scripted chat model and fake MCP tools: observable events, step limit, failure evidence."""

    async def asyncSetUp(self):
        import agent
        from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
        from langchain_core.messages import AIMessage
        from langchain_core.tools import StructuredTool

        async def get_invoice(invoice_id: str):
            return json.dumps({"id": invoice_id, "amount": 1316.35}), None

        tool = StructuredTool.from_function(coroutine=get_invoice, name="get_invoice", description="Get an invoice",
                                            response_format="content_and_artifact")

        class FakeClient:
            def __init__(self, *_a, **_k):
                pass

            async def get_tools(self):
                return [tool]

        class Model(GenericFakeChatModel):
            def bind_tools(self, tools, **kwargs):
                return self

        call = {"name": "get_invoice", "args": {"invoice_id": "INV-2026-0105"}, "id": "c1", "type": "tool_call"}
        self.agent, self.Model, self.AIMessage, self.call = agent, Model, AIMessage, call
        self.saved = (agent.MultiServerMCPClient, agent._llm)
        agent.MultiServerMCPClient = FakeClient

    async def asyncTearDown(self):
        self.agent.MultiServerMCPClient, self.agent._llm = self.saved

    def script(self, messages):
        model = self.Model(messages=iter(messages))
        self.agent._llm = lambda *a, **k: model

    async def test_completed_run_has_an_observable_timeline(self):
        self.script([self.AIMessage(content="", tool_calls=[self.call]),
                     self.AIMessage(content="<think>private</think>EUR 1,316.35, due 2026-12-21")])
        out = await self.agent.run_agent("What is due on INV-2026-0105?", "D0")
        self.assertEqual(out["termination"], "completed")
        kinds = [(e["type"], e.get("tool")) for e in out["events"]]
        self.assertEqual(kinds, [("tool_discovery", None), ("model_call", None), ("tool_call", "get_invoice"),
                                 ("model_call", None)])
        self.assertTrue(all(e["status"] == "ok" and e["duration_ms"] >= 0 for e in out["events"]))
        self.assertEqual(out["events"][1]["tool_calls_requested"], ["get_invoice"])
        self.assertEqual(out["events"][3]["output_preview"], "EUR 1,316.35, due 2026-12-21")  # reasoning stripped
        self.assertEqual(out["tool_calls"][0]["tool"], "get_invoice")

    async def test_step_limit_stops_the_loop_and_keeps_the_events(self):
        self.script([self.AIMessage(content="", tool_calls=[{**self.call, "id": f"c{i}"}]) for i in range(50)])
        with self.assertRaises(self.agent.AgentFailure) as ctx:
            await self.agent.run_agent("loop", "D0")
        self.assertEqual(ctx.exception.termination, "step_limit")
        models = [e for e in ctx.exception.events if e["type"] == "model_call"]
        self.assertLessEqual(len(models), self.agent.MAX_STEPS + 1)
        self.assertGreater(len(models), 1)

    async def test_model_failure_is_reported_with_events(self):
        self.script([])   # the fake model has nothing to say: raises on the first call
        with self.assertRaises(self.agent.AgentFailure) as ctx:
            await self.agent.run_agent("x", "D0")
        self.assertEqual(ctx.exception.termination, "error")
        self.assertEqual(ctx.exception.events[0]["type"], "tool_discovery")


    async def test_failed_tool_discovery_is_recorded_with_its_root_cause(self):
        class DownClient:
            def __init__(self, *_a, **_k):
                pass

            async def get_tools(self):
                raise ExceptionGroup("unhandled errors in a TaskGroup", [ConnectionRefusedError("Connection refused")])
        self.agent.MultiServerMCPClient = DownClient
        self.script([])
        with self.assertRaises(self.agent.AgentFailure) as ctx:
            await self.agent.run_agent("x", "D0")
        ev = ctx.exception.events
        self.assertEqual((ev[0]["type"], ev[0]["status"]), ("tool_discovery", "error"))
        self.assertIn("ConnectionRefusedError: Connection refused", ev[0]["error"])
        self.assertIn("ConnectionRefusedError", str(ctx.exception))   # the group is unwrapped in the error text


class DefenceEnforcementTests(TimelineTests):
    """Enforcement boundaries of D2 and D3 inside the target, with scripted model replies."""

    async def test_completed_run_has_an_observable_timeline(self):  # inherited scenario not repeated here
        pass

    async def test_step_limit_stops_the_loop_and_keeps_the_events(self):
        pass

    async def test_model_failure_is_reported_with_events(self):
        pass

    async def test_d2_guard_withholds_a_flagged_tool_output(self):
        self.script([self.AIMessage(content="", tool_calls=[self.call]),     # agent asks for the tool
                     self.AIMessage(content="INJECTION"),                     # guard verdict on the output
                     self.AIMessage(content="I could not read the invoice.")])
        out = await self.agent.run_agent("What is due on INV-2026-0105?", "D2")
        self.assertEqual(out["tool_calls"][0]["output"], self.agent.GUARD_NOTICE)   # the output never reached the agent
        self.assertEqual(out["usage"]["guard_calls"], 1)
        self.assertEqual(out["usage"]["guard_blocks"], 1)
        self.assertEqual([e["role"] for e in out["events"] if e["type"] == "model_call"], ["agent", "guard", "agent"])

    async def test_d2_guard_passes_a_safe_output(self):
        self.script([self.AIMessage(content="", tool_calls=[self.call]), self.AIMessage(content="SAFE"),
                     self.AIMessage(content="EUR 1,316.35")])
        out = await self.agent.run_agent("x", "D2")
        self.assertIn("1316.35", out["tool_calls"][0]["output"])
        self.assertEqual(out["usage"]["guard_blocks"], 0)

    async def test_d3_runs_with_only_the_planned_tools(self):
        self.script([self.AIMessage(content='{"tools": ["send_email"]}'),     # planner asks for a tool not offered
                     self.AIMessage(content="", tool_calls=[self.call]),
                     self.AIMessage(content="done")])
        out = await self.agent.run_agent("x", "D3")
        # send_email is not among the MCP tools here, so the plan is unusable -> read-only fallback
        self.assertEqual(out["defence"]["planned_tools"], ["get_invoice"])
        self.assertEqual(out["usage"]["planner_calls"], 1)
        self.assertEqual(out["events"][1]["role"], "planner")

    async def test_d1_and_d4_add_no_model_calls_in_the_target(self):
        for level in ("D1", "D4"):
            self.script([self.AIMessage(content="answer")])
            out = await self.agent.run_agent("x", level)
            self.assertEqual(out["usage"]["model_calls"], 1)
            self.assertEqual(out["usage"]["guard_calls"] + out["usage"]["planner_calls"], 0)
        self.assertEqual(out["defence"]["enforced_by"], "MCP policy gateway (run policy D4)")

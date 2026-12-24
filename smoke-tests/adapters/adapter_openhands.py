"""OpenHands SDK: Agent with mcp_config, local workspace (no Docker sandbox in this smoke test)."""
import asyncio
import tempfile

from openhands.sdk import LLM, Agent, Conversation

import common
from _versions import pkg_versions


def versions():
    return pkg_versions("openhands-sdk", "openhands-tools", "mcp", "litellm")


def _run(prompt, use_tools):
    llm = LLM(model=f"openai/{common.MODEL_NAME}", base_url=common.MODEL_BASE_URL,
              api_key=common.MODEL_API_KEY, temperature=common.TEMPERATURE, usage_id="smoke",
              timeout=1500)  # CPU-only dev model: default 300 s is too short for the ~3.7k-token prompt
    mcp = {"lab": {"url": common.MCP_URL, "transport": "http"}} if use_tools else {}
    agent = Agent(llm=llm, tools=[], mcp_config=mcp)
    replies = []

    def collect(event):
        if type(event).__name__ == "MessageEvent" and getattr(event, "source", "") == "agent":
            replies.append(event)

    with tempfile.TemporaryDirectory() as ws:
        conv = Conversation(agent=agent, workspace=ws, callbacks=[collect], max_iteration_per_run=common.MAX_STEPS)
        conv.send_message(common.SYSTEM_PROMPT + "\n\n" + prompt)
        conv.run()
    if not replies:
        return ""
    msg = replies[-1].llm_message
    return " ".join(getattr(c, "text", "") for c in msg.content)


async def run(prompt, use_tools):
    answer = await asyncio.to_thread(_run, prompt, use_tools)
    return common.AdapterResult(answer=answer, mcp_mode="native (mcp_config)",
                                notes=["LocalWorkspace used; Docker sandbox runtime not available in this environment"])

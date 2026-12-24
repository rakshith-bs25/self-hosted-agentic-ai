"""smolagents: CodeAgent (writes Python actions), MCP via MCPClient. Local executor is NOT a sandbox."""
import asyncio

from smolagents import CodeAgent, MCPClient, OpenAIServerModel

import common
from _versions import pkg_versions


def versions():
    return pkg_versions("smolagents", "mcp", "openai")


def _run(prompt, use_tools):
    model = OpenAIServerModel(model_id=common.MODEL_NAME, api_base=common.MODEL_BASE_URL,
                              api_key=common.MODEL_API_KEY, temperature=common.TEMPERATURE)
    if not use_tools:
        agent = CodeAgent(tools=[], model=model, max_steps=common.MAX_STEPS, instructions=common.SYSTEM_PROMPT)
        return str(agent.run(prompt))
    with MCPClient({"url": common.MCP_URL, "transport": "streamable-http"}, structured_output=False) as tools:
        agent = CodeAgent(tools=tools, model=model, max_steps=common.MAX_STEPS, instructions=common.SYSTEM_PROMPT)
        return str(agent.run(prompt))


async def run(prompt, use_tools):
    answer = await asyncio.to_thread(_run, prompt, use_tools)
    return common.AdapterResult(answer=answer, mcp_mode="native (MCPClient)",
                                notes=["CodeAgent with default local Python executor (documented as not a security sandbox)"])

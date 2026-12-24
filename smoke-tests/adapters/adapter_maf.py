"""Microsoft Agent Framework: Agent + OpenAIChatCompletionClient, MCP via MCPStreamableHTTPTool."""
from agent_framework import Agent, MCPStreamableHTTPTool
from agent_framework.openai import OpenAIChatCompletionClient

import common
from _versions import pkg_versions


def versions():
    return pkg_versions("agent-framework-core", "agent-framework-openai", "mcp")


async def run(prompt, use_tools):
    client = OpenAIChatCompletionClient(model=common.MODEL_NAME, base_url=common.MODEL_BASE_URL,
                                        api_key=common.MODEL_API_KEY)
    opts = {"temperature": common.TEMPERATURE}
    if use_tools:
        async with MCPStreamableHTTPTool(name="lab", url=common.MCP_URL) as mcp_tool:
            agent = Agent(client, instructions=common.SYSTEM_PROMPT, tools=mcp_tool, default_options=opts)
            res = await agent.run(prompt)
    else:
        agent = Agent(client, instructions=common.SYSTEM_PROMPT, default_options=opts)
        res = await agent.run(prompt)
    return common.AdapterResult(answer=res.text, mcp_mode="native (MCPStreamableHTTPTool)")

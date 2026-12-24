"""Pydantic AI: Agent + OpenAIChatModel, MCP via MCPToolset(url)."""
from pydantic_ai import Agent
from pydantic_ai.mcp import MCPToolset
from pydantic_ai.models.openai import OpenAIChatModel
from pydantic_ai.providers.openai import OpenAIProvider
from pydantic_ai.usage import UsageLimits

import common
from _versions import pkg_versions


def versions():
    return pkg_versions("pydantic-ai-slim", "mcp", "fastmcp-slim")


async def run(prompt, use_tools):
    model = OpenAIChatModel(common.MODEL_NAME,
                            provider=OpenAIProvider(base_url=common.MODEL_BASE_URL, api_key=common.MODEL_API_KEY))
    toolsets = [MCPToolset(common.MCP_URL)] if use_tools else []
    agent = Agent(model, instructions=common.SYSTEM_PROMPT, toolsets=toolsets,
                  model_settings={"temperature": common.TEMPERATURE})
    async with agent:
        out = await agent.run(prompt, usage_limits=UsageLimits(request_limit=common.MAX_STEPS))
    return common.AdapterResult(answer=str(out.output), mcp_mode="native (MCPToolset)")

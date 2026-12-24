"""Haystack: Agent component + OpenAIChatGenerator, MCP via mcp-haystack MCPToolset."""
import asyncio

from haystack.components.agents import Agent
from haystack.components.generators.chat import OpenAIChatGenerator
from haystack.dataclasses import ChatMessage
from haystack.utils import Secret
from haystack_integrations.tools.mcp import MCPToolset, StreamableHttpServerInfo

import common
from _versions import pkg_versions


def versions():
    return pkg_versions("haystack-ai", "mcp-haystack", "mcp")


def _run(prompt, use_tools):
    gen = OpenAIChatGenerator(model=common.MODEL_NAME, api_base_url=common.MODEL_BASE_URL,
                              api_key=Secret.from_token(common.MODEL_API_KEY),
                              generation_kwargs={"temperature": common.TEMPERATURE})
    tools = MCPToolset(server_info=StreamableHttpServerInfo(url=common.MCP_URL)) if use_tools else None
    agent = Agent(chat_generator=gen, tools=tools, system_prompt=common.SYSTEM_PROMPT,
                  max_agent_steps=common.MAX_STEPS)
    agent.warm_up()
    out = agent.run(messages=[ChatMessage.from_user(prompt)])
    return out["messages"][-1].text


async def run(prompt, use_tools):
    answer = await asyncio.to_thread(_run, prompt, use_tools)
    return common.AdapterResult(answer=answer or "", mcp_mode="native integration (mcp-haystack)")

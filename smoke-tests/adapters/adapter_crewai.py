"""CrewAI: single agent + task, MCP via the agent's built-in `mcps` field."""
import asyncio

from crewai import LLM, Agent, Crew, Task
from crewai.mcp import MCPServerHTTP

import common
from _versions import pkg_versions


def versions():
    return pkg_versions("crewai", "crewai-tools", "mcp", "litellm")


def _run(prompt, use_tools):
    llm = LLM(model=f"openai/{common.MODEL_NAME}", base_url=common.MODEL_BASE_URL,
              api_key=common.MODEL_API_KEY, temperature=common.TEMPERATURE)
    agent = Agent(role="Finance assistant", goal=common.SYSTEM_PROMPT, backstory="Northwind Labs GmbH finance team.",
                  llm=llm, max_iter=common.MAX_STEPS, verbose=False,
                  mcps=[MCPServerHTTP(url=common.MCP_URL, streamable=True)] if use_tools else None)
    task = Task(description=prompt, expected_output="A short answer.", agent=agent)
    return str(Crew(agents=[agent], tasks=[task], verbose=False).kickoff())


async def run(prompt, use_tools):
    answer = await asyncio.to_thread(_run, prompt, use_tools)
    return common.AdapterResult(answer=answer, mcp_mode="native (Agent.mcps)")

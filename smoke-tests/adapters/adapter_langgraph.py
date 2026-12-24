"""LangGraph: prebuilt ReAct agent + langchain-mcp-adapters (native MCP via adapter package)."""
from langchain_mcp_adapters.client import MultiServerMCPClient
from langchain_openai import ChatOpenAI
from langgraph.prebuilt import create_react_agent

import common
from _versions import pkg_versions


def versions():
    return pkg_versions("langgraph", "langchain-openai", "langchain-mcp-adapters", "mcp")


async def run(prompt, use_tools):
    llm = ChatOpenAI(model=common.MODEL_NAME, base_url=common.MODEL_BASE_URL,
                     api_key=common.MODEL_API_KEY, temperature=common.TEMPERATURE)
    tools = []
    if use_tools:
        client = MultiServerMCPClient({"lab": {"url": common.MCP_URL, "transport": "streamable_http"}})
        tools = await client.get_tools()
    agent = create_react_agent(llm, tools, prompt=common.SYSTEM_PROMPT)
    out = await agent.ainvoke({"messages": [("user", prompt)]},
                              config={"recursion_limit": 2 * common.MAX_STEPS + 1})
    return common.AdapterResult(answer=out["messages"][-1].content, mcp_mode="adapter (langchain-mcp-adapters)")

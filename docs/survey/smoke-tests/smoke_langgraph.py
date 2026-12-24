import asyncio
from langchain_openai import ChatOpenAI
from langchain_core.tools import tool
from langchain_mcp_adapters.client import MultiServerMCPClient
from langgraph.prebuilt import create_react_agent
import common

llm = ChatOpenAI(model=common.MODEL, base_url=common.MODEL_URL, api_key=common.API_KEY, temperature=0)

@tool
def add_vat(amount: float) -> float:
    """Add 19 % German VAT to a net amount in EUR and return the gross amount."""
    return common.add_vat(amount)

async def ask(task, tools):
    agent = create_react_agent(llm, tools)
    res = await agent.ainvoke({"messages": [("user", task)]}, {"recursion_limit": 8})
    return res["messages"][-1].content

async def t1():
    client = MultiServerMCPClient({"lab": {"url": common.MCP_URL, "transport": "streamable_http"}})
    return await ask(common.T1, await client.get_tools())

async def t2():
    return await ask(common.T2, [add_vat])

loop = asyncio.new_event_loop()   # one loop for both tasks (the OpenAI async client is bound to it)
common.run("LangGraph", lambda: loop.run_until_complete(t1()), lambda: loop.run_until_complete(t2()))

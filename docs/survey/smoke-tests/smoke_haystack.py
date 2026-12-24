from haystack.components.agents import Agent
from haystack.components.generators.chat import OpenAIChatGenerator
from haystack.dataclasses import ChatMessage
from haystack.tools import Tool
from haystack.utils import Secret
from haystack_integrations.tools.mcp import MCPToolset, StreamableHttpServerInfo
import common

gen = OpenAIChatGenerator(model=common.MODEL, api_base_url=common.MODEL_URL, api_key=Secret.from_token(common.API_KEY))
vat = Tool(name="add_vat", description="Add 19 % German VAT to a net amount in EUR and return the gross amount.",
           parameters={"type": "object", "properties": {"amount": {"type": "number"}}, "required": ["amount"]},
           function=common.add_vat)

def ask(task, tools):
    agent = Agent(chat_generator=gen, tools=tools, max_agent_steps=6)
    agent.warm_up()
    return agent.run(messages=[ChatMessage.from_user(task)])["messages"][-1].text

def t1():
    toolset = MCPToolset(server_info=StreamableHttpServerInfo(url=common.MCP_URL))
    try:
        return ask(common.T1, toolset)
    finally:
        toolset.close()

common.run("Haystack", t1, lambda: ask(common.T2, [vat]))

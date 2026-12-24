from smolagents import CodeAgent, MCPClient, OpenAIServerModel, tool
import common

model = OpenAIServerModel(model_id=common.MODEL, api_base=common.MODEL_URL, api_key=common.API_KEY)

@tool
def add_vat(amount: float) -> float:
    """Add 19 % German VAT to a net amount in EUR and return the gross amount.

    Args:
        amount: net amount in EUR
    """
    return common.add_vat(amount)

def t1():
    with MCPClient({"url": common.MCP_URL, "transport": "streamable-http"}) as tools:
        return CodeAgent(tools=tools, model=model, max_steps=4).run(common.T1)

common.run("smolagents (CodeAgent)", t1, lambda: CodeAgent(tools=[add_vat], model=model, max_steps=4).run(common.T2))

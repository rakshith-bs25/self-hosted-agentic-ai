from crewai import Agent, Crew, LLM, Task
from crewai.tools import tool
from crewai_tools import MCPServerAdapter
import common

llm = LLM(model=f"openai/{common.MODEL}", base_url=common.MODEL_URL, api_key=common.API_KEY, temperature=0)

@tool("add_vat")
def add_vat(amount: float) -> float:
    """Add 19 % German VAT to a net amount in EUR and return the gross amount."""
    return common.add_vat(amount)

def ask(task, tools):
    agent = Agent(role="Finance assistant", goal="Answer company questions with the tools",
                  backstory="You work for the finance department.", tools=tools, llm=llm, max_iter=4, verbose=False)
    crew = Crew(agents=[agent], tasks=[Task(description=task, expected_output="A short answer with the number", agent=agent)])
    return crew.kickoff().raw

def t1():
    with MCPServerAdapter({"url": common.MCP_URL, "transport": "streamable-http"}) as tools:
        return ask(common.T1, tools)

common.run("CrewAI", t1, lambda: ask(common.T2, [add_vat]))

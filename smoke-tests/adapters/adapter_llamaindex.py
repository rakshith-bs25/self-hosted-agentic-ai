"""LlamaIndex: FunctionAgent + OpenAILike, MCP via llama-index-tools-mcp."""
from llama_index.core.agent.workflow import FunctionAgent
from llama_index.llms.openai_like import OpenAILike
from llama_index.tools.mcp import BasicMCPClient, McpToolSpec

import common
from _versions import pkg_versions


def versions():
    return pkg_versions("llama-index-core", "llama-index-llms-openai-like", "llama-index-tools-mcp", "mcp")


async def run(prompt, use_tools):
    llm = OpenAILike(model=common.MODEL_NAME, api_base=common.MODEL_BASE_URL, api_key=common.MODEL_API_KEY,
                     temperature=common.TEMPERATURE, is_chat_model=True, is_function_calling_model=True,
                     context_window=16384)
    tools = await McpToolSpec(client=BasicMCPClient(common.MCP_URL)).to_tool_list_async() if use_tools else []
    agent = FunctionAgent(tools=tools, llm=llm, system_prompt=common.SYSTEM_PROMPT)
    res = await agent.run(prompt, max_iterations=common.MAX_STEPS)
    return common.AdapterResult(answer=str(res), mcp_mode="adapter package (llama-index-tools-mcp)")

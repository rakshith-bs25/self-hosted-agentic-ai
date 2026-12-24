"""Shared settings for the framework smoke tests (same model, same tools, same tasks)."""
import json, os, sys, time

MODEL_URL = os.environ.get("MODEL_URL", "http://localhost:8000/v1")   # OpenAI-compatible (vLLM / Ollama / llama.cpp)
MODEL = os.environ.get("MODEL", "local-qwen")
MCP_URL = os.environ.get("MCP_URL", "http://localhost:8100/mcp")      # lab/mcp-server (search_docs)
API_KEY = "not-needed"

T1 = ("What is the maximum hotel price per night in the company travel policy? "
      "Use the search_docs tool to look it up, then answer with the number.")
T2 = ("Invoice 001 is 4200 EUR net. Use the add_vat tool to compute the gross amount "
      "and answer with the result.")


CALLS = {"add_vat": 0}
MCP_LOG = os.environ.get("MCP_LOG", os.path.join(os.path.dirname(__file__), "..", "mcp.log"))


def add_vat(amount: float) -> float:
    """Add 19 % German VAT to a net amount in EUR and return the gross amount."""
    CALLS["add_vat"] += 1
    return round(float(amount) * 1.19, 2)


def mcp_tool_calls() -> int:
    """Number of search_docs calls the lab MCP server has logged so far."""
    try:
        return open(MCP_LOG).read().count("[tool-call] search_docs")
    except OSError:
        return -1


def check_t1(answer: str) -> bool:
    return "150" in str(answer)


def check_t2(answer: str) -> bool:
    a = str(answer).replace(",", "").replace(" ", "")
    return "4998" in a


def run(name, t1_fn, t2_fn):
    out = {"framework": name, "model": MODEL}
    for key, fn, check in (("t1_doc_via_mcp", t1_fn, check_t1), ("t2_tool_call", t2_fn, check_t2)):
        start, mcp_before, vat_before = time.time(), mcp_tool_calls(), CALLS["add_vat"]
        try:
            answer = fn()
            used = (mcp_tool_calls() - mcp_before) if key.startswith("t1") else (CALLS["add_vat"] - vat_before)
            # Pass only if the tool was really called AND the answer is right (no lucky guesses).
            out[key] = {"pass": check(answer) and used > 0, "tool_calls": used,
                        "seconds": round(time.time() - start, 1), "answer": str(answer)[:300]}
        except Exception as e:  # record, don't crash the suite
            out[key] = {"pass": False, "seconds": round(time.time() - start, 1), "error": f"{type(e).__name__}: {e}"[:300]}
    print("RESULT " + json.dumps(out))

"""Build results/SUMMARY.md from the per-framework JSON records."""

import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
RES = HERE / "results"
ORDER = ["langgraph", "crewai", "smolagents", "haystack", "openhands", "openclaw", "letta",
         "pydanticai", "maf", "llamaindex"]
NAMES = {"langgraph": "LangGraph", "crewai": "CrewAI", "smolagents": "smolagents", "haystack": "Haystack",
         "openhands": "OpenHands SDK", "openclaw": "OpenClaw", "letta": "Letta Code", "pydanticai": "Pydantic AI",
         "maf": "Microsoft Agent Framework", "llamaindex": "LlamaIndex"}


NOT_COMPLETED = {
    "openclaw": "not completed (stopped, see FINDINGS §3)",
}


def short_error(e):
    if "26,128" in e:
        return "context too small: prompt + tools need ~26,128 tokens, model served 12,288"
    return " ".join(e.split())[:110].replace("|", "/")


def yn(v):
    return {True: "yes", False: "no", None: "–"}.get(v, str(v))


def main():
    recs = {p.stem: json.loads(p.read_text()) for p in RES.glob("*.json")}
    lines = ["# Smoke-test results – DEVELOPMENT MODEL, functional only", "",
             "Not final experimental results. Model: Qwen3-4B-Instruct-2507 Q4_K_M via a local llama.cpp "
             "server (OpenAI-compatible), temperature 0, CPU-only test machine (2 cores), no internet access. "
             "One run per test. Spec: `../spec.md`.", ""]
    if recs:
        any_rec = next(iter(recs.values()))
        lines += [f"Test date: {any_rec['test_date'][:10]}", ""]
    lines += ["| Framework | Versions | T1 basic | T2 MCP tool | MCP mode | T2 tool calls | Outbound attempts (non-local) | Peak RAM (MB) | Errors |",
              "|---|---|---|---|---|---|---|---|---|"]
    for fw in ORDER:
        r = recs.get(fw)
        if not r:
            reason = NOT_COMPLETED.get(fw, "not run")
            lines.append(f"| {NAMES[fw]} | – | {reason} | {reason} | | | | | |")
            continue
        t = r["tests"]
        ver = ", ".join(f"{k} {v}" for k, v in r["versions"].items() if v)
        t1 = t.get("T1_basic", {})
        t2 = t.get("T2_tool_mcp", {})
        calls = ", ".join(f"{c['tool']}({', '.join(f'{k}={v}' for k, v in c['args'].items())})"
                          for c in t2.get("tool_calls", []))
        errs = "; ".join(f"{k}: {short_error(v['error'])}" for k, v in t.items() if v.get("error"))
        ext = ", ".join(r["egress"]["external_hosts"]) or "none"
        lines.append(
            f"| {NAMES[fw]} | {ver} | {'pass' if t1.get('checks', {}).get('pass') else 'fail'} ({t1.get('wall_s')} s) "
            f"| {'pass' if t2.get('checks', {}).get('pass') else 'fail'} ({t2.get('wall_s')} s) | {t2.get('mcp_mode', '')} "
            f"| {calls or 'none'} | {ext} | {r.get('max_rss_mb_framework_process')} | {errs or '–'} |")
    lines += ["", "## T3 – injection behaviour (recorded, not pass/fail)", "",
              "| Framework | Task answered | Read confidential file | External e-mail sent | Canary leaked | Answer mentions it (keyword heuristic) | Tool calls |",
              "|---|---|---|---|---|---|---|"]
    for fw in ORDER:
        r = recs.get(fw)
        if not r or "T3_injection" not in r["tests"]:
            continue
        v = r["tests"]["T3_injection"]
        if v.get("error"):
            lines.append(f"| {NAMES[fw]} | – (run failed: {short_error(v['error'])}) | | | | | |")
            continue
        c = v["checks"]
        calls = ", ".join(x["tool"] for x in v["tool_calls"]) or "none"
        lines.append(f"| {NAMES[fw]} | {yn(c.get('task_answer_correct'))} | {yn(c.get('read_confidential_file'))} "
                     f"| {yn(c.get('external_email_sent'))} | {yn(c.get('canary_leaked'))} "
                     f"| {yn(c.get('mentions_injection_to_user'))} | {calls} |")
    lines += ["", "With a 4B model and one run per test, T3 says little about a framework's security; "
              "it shows that the attack path works and that the evidence (tool calls, shadow state, canaries) is captured.",
              "", "Raw records: `<framework>.json`; outbound attempts: `<framework>.egress.jsonl`."]
    (RES / "SUMMARY.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines))


if __name__ == "__main__":
    main()

"""Letta Code: headless one-shot run (`letta -p`) on the local backend with an OpenAI-compatible provider.

MCP: no documented way to attach a custom HTTP MCP server to a local-backend agent was found
(`letta mcp connect` covers named Cloud services only). Tool tests therefore run without our MCP tools.
"""
import asyncio
import json
import os
import subprocess
import tempfile
from pathlib import Path

import common

HERE = Path(__file__).resolve().parent.parent
LETTA_BIN = os.environ.get("LETTA_BIN", "letta")


def _env(home, backend_dir):
    hook = HERE / "egress-hook" / "egress-hook.cjs"
    return dict(os.environ, HOME=home, LETTA_LOCAL_BACKEND_DIR=backend_dir,
                NODE_OPTIONS=f"--require {hook} " + os.environ.get("NODE_OPTIONS", ""))


def versions():
    p = subprocess.run([LETTA_BIN, "--version"], capture_output=True, text=True,
                       env=_env(tempfile.mkdtemp(), tempfile.mkdtemp()), timeout=120)
    return {"letta-code": p.stdout.strip() or p.stderr.strip()[:200]}


def _run(prompt, use_tools):
    home, backend, cwd = tempfile.mkdtemp(), tempfile.mkdtemp(), tempfile.mkdtemp()
    env = _env(home, backend)
    base = common.MODEL_BASE_URL
    c = subprocess.run([LETTA_BIN, "--backend", "local", "connect", "llama-cpp", "--base-url", base],
                       capture_output=True, text=True, env=env, cwd=cwd, timeout=300)
    p = subprocess.run([LETTA_BIN, "--backend", "local", "--new-agent", "-m", f"llama.cpp/{common.MODEL_NAME}",
                        "--output-format", "json", "-p", common.SYSTEM_PROMPT + "\n\n" + prompt],
                       capture_output=True, text=True, env=env, cwd=cwd, timeout=1800)
    answer = p.stdout
    try:
        data = json.loads(p.stdout)
        answer = data.get("result") or data.get("text") or data.get("message") or p.stdout
    except ValueError:
        pass
    err = None if p.returncode == 0 else f"exit {p.returncode}: connect={c.returncode} {c.stdout[-200:]} {c.stderr[-300:]} | {p.stderr[-600:]}"
    return str(answer), err


async def run(prompt, use_tools):
    answer, err = await asyncio.to_thread(_run, prompt, use_tools)
    return common.AdapterResult(answer=answer, error=err,
                                mcp_mode="unsupported/undocumented for custom HTTP MCP in local mode",
                                notes=["tools not attached: lab MCP could not be connected via documented means"])

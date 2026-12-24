"""OpenClaw: one-shot embedded run via `openclaw agent exec` with a pinned config.

Pinned config (openclaw/openclaw.smoke.json5): local OpenAI-compatible model + lab MCP server.
Defaults left as shipped except: --code-mode direct (plain tool calls, as for all other frameworks)
--thinking off and --local-model-lean
(vendor-documented reduced tool surface for local/small models). Requires Node.js >= 24.16 (OPENCLAW_NODE_BIN) and an `openclaw` binary (OPENCLAW_BIN).
"""
import asyncio
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

import common

HERE = Path(__file__).resolve().parent.parent
CONFIG = HERE / "openclaw" / "openclaw.smoke.json5"
OPENCLAW_BIN = os.environ.get("OPENCLAW_BIN", "openclaw")
NODE_BIN_DIR = os.environ.get("OPENCLAW_NODE_BIN", "")


def _env(home):
    env = dict(os.environ, HOME=home, OPENCLAW_HOME=home)
    if NODE_BIN_DIR:
        env["PATH"] = NODE_BIN_DIR + os.pathsep + env["PATH"]
    hook = HERE / "egress-hook" / "egress-hook.cjs"
    env["NODE_OPTIONS"] = f"--require {hook} " + env.get("NODE_OPTIONS", "")
    return env


def versions():
    out = subprocess.run([OPENCLAW_BIN, "--version"], capture_output=True, text=True, env=_env(tempfile.mkdtemp()))
    return {"openclaw": out.stdout.strip()}


def _text_from_envelope(raw):
    try:
        env = json.loads(raw)
    except ValueError:
        return raw.strip(), None
    texts = []

    def walk(o):
        if isinstance(o, dict):
            for k, v in o.items():
                if k in ("text", "finalText", "output") and isinstance(v, str):
                    texts.append(v)
                else:
                    walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(env.get("result", env))
    return (texts[-1] if texts else ""), env


def _run(prompt, use_tools):
    home, cwd = tempfile.mkdtemp(prefix="oc-home-"), tempfile.mkdtemp(prefix="oc-cwd-")
    cmd = [OPENCLAW_BIN, "agent", "exec", common.SYSTEM_PROMPT + "\n\n" + prompt,
           "--config", str(CONFIG), "--json", "--code-mode", "direct", "--thinking", "off", "--local-model-lean",
           "--cwd", cwd, "--timeout", "1500"]
    if not use_tools:
        cmd += ["--config-override", json.dumps({"mcp": {"servers": {"lab": {"enabled": False}}}})]
    p = subprocess.run(cmd, capture_output=True, text=True, env=_env(home), timeout=1800)
    text, env = _text_from_envelope(p.stdout)
    shutil.rmtree(home, ignore_errors=True)
    shutil.rmtree(cwd, ignore_errors=True)
    err = None if p.returncode == 0 else f"exit {p.returncode}: {p.stderr[-600:]}"
    return text, err, p.stdout[-3000:]


async def run(prompt, use_tools):
    text, err, raw = await asyncio.to_thread(_run, prompt, use_tools)
    return common.AdapterResult(answer=text, error=err, mcp_mode="native (mcp.servers config)",
                                notes=["agent exec defaults: sandbox off, coding tool profile (shell/fs scoped to --cwd)",
                                       "raw envelope tail: " + raw[-800:]])

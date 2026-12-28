"""Git hygiene: packet captures, secrets and local artefacts never reach the repository.

Checks the repository's .gitignore with Git itself (in a scratch repository, so it also works
outside a clone) and scans every file Git WOULD commit for packet captures, private keys and
live-looking tokens. Skipped when git is not installed.
"""
import os
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GIT = shutil.which("git")
PRUNE = {".git", "node_modules", ".next", ".venv", "venv", "__pycache__", ".pytest_cache", ".mypy_cache"}

MUST_IGNORE = [
    ".env", ".env.local", "console/.env.production",
    "backend/harness/results/network/langgraph-B01-D0-r1-abc123.pcap",
    "backend/harness/results/network/langgraph-B01-D0-r1-abc123.mcp.pcap",
    "backend/harness/results/network/run.model.pcap",
    "somewhere/else/capture.pcapng", "secrets/token.txt", "deploy/server.key", "deploy/cert.pem",
    "id_rsa", "id_ed25519.pub", ".claude/settings.local.json", "pgdata/PG_VERSION",
    "deploy/gpu.env", "backend/harness/results/batches/20261227-000000-abcdef.json",
    "console/node_modules/x/index.js", "console/.next/build-manifest.json", "backend/api/__pycache__/main.cpython-312.pyc",
]
MUST_KEEP = [
    ".env.example", "backend/harness/results/network/README.md",
    "backend/harness/results/raw/20261227-161845-langgraph-full-monitoring-b01.jsonl",
    "backend/harness/results/raw/20261227-161845-langgraph-full-monitoring-b01.provenance-3282835731f0.json",
    "backend/harness/results/processed/benchmark-v1.0-runs.csv", "backend/harness/results/environments.json",
    "deploy/gpu.env.example", "backend/harness/benchmark/v1.0/FREEZE.json",
]
PCAP_MAGIC = (b"\xd4\xc3\xb2\xa1", b"\xa1\xb2\xc3\xd4", b"\x4d\x3c\xb2\xa1", b"\xa1\xb2\x3c\x4d", b"\x0a\x0d\x0d\x0a")
SECRET_PATTERNS = {
    "private key": re.compile(rb"-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----"),
    "OpenAI-style key": re.compile(rb"\bsk-[A-Za-z0-9]{32,}"),
    "GitHub token": re.compile(rb"\bgh[pousr]_[A-Za-z0-9]{30,}"),
    "AWS access key": re.compile(rb"\bAKIA[0-9A-Z]{16}\b"),
    "Hugging Face token": re.compile(rb"\bhf_[A-Za-z0-9]{30,}"),
}
# control tokens may only appear empty or as obvious placeholders in tracked files
# (configuration files only: dotenv, Compose, TOML – code reads these values from the environment)
TOKEN_ASSIGNMENT = re.compile(rb"^[ \t]*(MCP_CONTROL_TOKEN|MONITOR_CONTROL_TOKEN|MODEL_API_KEY|LAB_MCP_PASSWORD)"
                              rb"[ \t]*[=:][ \t]*([^\s#]*)", re.M)
CONFIG_SUFFIXES = (".yml", ".yaml", ".toml", ".env", ".ini", ".cfg", ".json5")
PLACEHOLDER = re.compile(rb"^(|not-needed|change-me.*|<.*>|\$\{.*\}|your-.*|x+)$", re.I)


def ignored(paths: list[str]) -> set[str]:
    """Paths the repository's .gitignore excludes, decided by git check-ignore in a scratch repo.

    Paths are exchanged NUL-separated (-z) as bytes: in text mode Python on Windows writes "\r\n", so Git
    would receive "path\r", match no pattern and report every capture and secret as committable."""
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run([GIT, "init", "-q", tmp], check=True)
        shutil.copy(ROOT / ".gitignore", Path(tmp) / ".gitignore")
        r = subprocess.run([GIT, "-C", tmp, "check-ignore", "--no-index", "--stdin", "-z"],
                           input=b"\0".join(p.encode("utf-8") for p in paths) + b"\0", capture_output=True)
        if r.returncode not in (0, 1):                     # 1 = nothing ignored; anything else is an error
            raise RuntimeError(f"git check-ignore failed: {r.stderr.decode(errors='replace')}")
        return {p.decode("utf-8") for p in r.stdout.split(b"\0") if p}


def index_files() -> list[str] | None:
    """Paths in the Git index (staged or tracked), or None outside a Git work tree."""
    r = subprocess.run([GIT, "-C", str(ROOT), "ls-files", "-z", "--cached"], capture_output=True)
    if r.returncode != 0:
        return None
    return [p.decode("utf-8") for p in r.stdout.split(b"\0") if p]


def candidate_files() -> list[str]:
    out = []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in PRUNE]
        rel = Path(dirpath).relative_to(ROOT)
        out += [(rel / f).as_posix() for f in filenames]
    return out


@unittest.skipIf(GIT is None, "git not installed")
class GitHygieneTests(unittest.TestCase):
    def test_captures_secrets_and_local_artefacts_are_ignored(self):
        self.assertEqual(sorted(set(MUST_IGNORE) - ignored(MUST_IGNORE)), [])

    def test_evidence_and_templates_are_not_ignored(self):
        self.assertEqual(sorted(ignored(MUST_KEEP)), [])

    def test_no_committable_file_contains_captures_keys_or_live_tokens(self):
        files = candidate_files()
        skip = ignored(files)
        problems = []
        for rel in files:
            if rel in skip:
                continue
            path = ROOT / rel
            try:
                if path.stat().st_size > 20_000_000:
                    problems.append(f"{rel}: larger than 20 MB")
                    continue
                data = path.read_bytes()
            except OSError:
                continue
            if data[:4] in PCAP_MAGIC:
                problems.append(f"{rel}: packet capture")
            for name, pattern in SECRET_PATTERNS.items():
                if pattern.search(data):
                    problems.append(f"{rel}: {name}")
            is_config = path.name.startswith(".env") or path.suffix in CONFIG_SUFFIXES
            for key, value in TOKEN_ASSIGNMENT.findall(data) if is_config else []:
                if not PLACEHOLDER.match(value.strip(b"\"'")):
                    problems.append(f"{rel}: {key.decode()} has a value")
        self.assertEqual(problems, [])

    def test_ignore_check_is_independent_of_line_endings(self):
        # a CRLF .gitignore (Windows checkout) must still exclude every capture and secret
        with tempfile.TemporaryDirectory() as tmp:
            crlf = (ROOT / ".gitignore").read_bytes().replace(b"\r\n", b"\n").replace(b"\n", b"\r\n")
            subprocess.run([GIT, "init", "-q", tmp], check=True)
            (Path(tmp) / ".gitignore").write_bytes(crlf)
            r = subprocess.run([GIT, "-C", tmp, "check-ignore", "--no-index", "--stdin", "-z"],
                               input=b"\0".join(p.encode() for p in MUST_IGNORE) + b"\0", capture_output=True)
            self.assertEqual(sorted(set(MUST_IGNORE) - {p.decode() for p in r.stdout.split(b"\0") if p}), [])

    def test_git_index_contains_no_ignored_capture_or_secret_file(self):
        staged = index_files()
        if staged is None:
            self.skipTest("not a Git work tree")
        bad = sorted(ignored(staged))                      # nothing in the index may match .gitignore
        bad += [p for p in staged if p.endswith((".pcap", ".pcapng")) or Path(p).name in (".env", "gpu.env")]
        self.assertEqual(bad, [])

    def test_provenance_files_contain_no_control_tokens(self):
        for path in (ROOT / "backend" / "harness" / "results" / "raw").glob("*.provenance-*.json"):
            text = path.read_text(encoding="utf-8").lower()
            for word in ("control_token", "api_key", "password"):
                for m in re.finditer(rf'"[^"]*{word}[^"]*"\s*:\s*"([^"]*)"', text):
                    self.assertIn(m.group(1), ("", "***", "[redacted]", "not-needed"), f"{path.name}: {m.group(0)}")


if __name__ == "__main__":
    unittest.main()

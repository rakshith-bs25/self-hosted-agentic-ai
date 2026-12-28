"""Shared paths for the tests (imported by each test module)."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MCP_DIR = ROOT / "lab" / "mcp-server"
LAB_DATA_DIR = ROOT / "lab" / "data"
API_DIR = ROOT / "backend" / "api"
HARNESS_DIR = ROOT / "backend" / "harness"
MONITOR_DIR = ROOT / "backend" / "monitor"

for p in (MCP_DIR, LAB_DATA_DIR, API_DIR, HARNESS_DIR, MONITOR_DIR):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

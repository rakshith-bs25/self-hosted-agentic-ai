"""Compose: normal startup is non-destructive, the control token stays away from targets,
and only the MCP server reaches the lab database (as the restricted role).

Needs the docker CLI (`docker compose config` does not need a running engine); skipped otherwise.
"""
import json
import os
import shutil
import subprocess
import unittest

from _paths import ROOT

TOKEN = "compose-test-token-0123456789abcdef"


def compose_config(*args):
    env = {**os.environ, "MCP_CONTROL_TOKEN": TOKEN, "LAB_MCP_PASSWORD": "compose-test-db-pw"}
    cmd = ["docker", "compose", *args, "config", "--format", "json"]
    out = subprocess.run(cmd, cwd=ROOT, env=env, capture_output=True, text=True, check=True).stdout
    return json.loads(out)


@unittest.skipUnless(shutil.which("docker"), "docker CLI not available")
class ComposeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.default = compose_config("-f", "docker-compose.yml", "-f", "docker-compose.langgraph.yml")
        cls.admin = compose_config("-f", "docker-compose.yml", "--profile", "lab-admin")

    def test_normal_startup_never_seeds_or_resets(self):
        services = self.default["services"]
        for name, svc in services.items():
            with self.subTest(service=name):
                self.assertNotIn("seed.py", " ".join(svc.get("command") or []))
                self.assertFalse({"lab-init", "lab-reset", "lab-seed"} & set(svc.get("depends_on") or {}))
        self.assertFalse({"lab-init", "lab-reset", "lab-seed"} & set(services))

    def test_init_and_reset_are_separate_explicit_services(self):
        s = self.admin["services"]
        self.assertEqual(s["lab-init"]["command"], ["python", "seed.py", "init"])
        self.assertEqual(s["lab-reset"]["command"], ["python", "seed.py", "reset", "--confirm", "lab"])
        for name in ("lab-init", "lab-reset"):
            self.assertEqual(s[name]["profiles"], ["lab-admin"])
            self.assertTrue(s[name]["environment"]["LAB_DATABASE_URL"].endswith("/lab"))

    def test_control_token_only_in_api_and_mcp_server(self):
        holders = {n for n, svc in self.default["services"].items()
                   if TOKEN in json.dumps(svc.get("environment") or {})}
        self.assertEqual(holders, {"api", "mcp-server"})

    def test_targets_cannot_reach_the_database(self):
        for name, svc in self.default["services"].items():
            if name.startswith("target-"):
                with self.subTest(service=name):
                    self.assertFalse({"labdb", "data", "dbaccess"} & set(svc.get("networks") or {}))

    def test_mcp_server_uses_the_restricted_role_on_the_lab_database(self):
        mcp = self.default["services"]["mcp-server"]
        url = mcp["environment"]["LAB_DATABASE_URL"]
        self.assertTrue(url.startswith("postgresql://lab_mcp:"), url.split("@")[0].split(":")[1])
        self.assertTrue(url.endswith("@postgres:5432/lab"))
        self.assertEqual(set(mcp["networks"]), {"lab", "labdb"})
        self.assertTrue(self.default["networks"]["labdb"].get("internal"))


if __name__ == "__main__":
    unittest.main()

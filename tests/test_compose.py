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
MONITOR_TOKEN = "compose-monitor-token-0123456789"
GPU_ENV = {"VLLM_IMAGE": "vllm/vllm-openai:pinned-test", "MODEL_DIR_NAME": "m", "MODEL_NAME": "test-model",
           "TOOL_CALL_PARSER": "hermes", "MODEL_DIR": "/srv/models"}


def compose_config(*args, extra_env=None):
    env = {**os.environ, "MCP_CONTROL_TOKEN": TOKEN, "LAB_MCP_PASSWORD": "compose-test-db-pw",
           "MONITOR_CONTROL_TOKEN": MONITOR_TOKEN, **(extra_env or {})}
    cmd = ["docker", "compose", *args, "config", "--format", "json"]
    out = subprocess.run(cmd, cwd=ROOT, env=env, capture_output=True, text=True, check=True).stdout
    return json.loads(out)


@unittest.skipUnless(shutil.which("docker"), "docker CLI not available")
class ComposeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.default = compose_config("-f", "docker-compose.yml", "-f", "docker-compose.langgraph.yml")
        cls.admin = compose_config("-f", "docker-compose.yml", "--profile", "lab-admin")
        cls.gpu = compose_config("-f", "docker-compose.yml", "-f", "docker-compose.gpu.yml", extra_env=GPU_ENV)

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

    def test_monitor_token_only_in_api_and_monitor(self):
        for cfg in (self.default, self.gpu):
            holders = {n for n, svc in cfg["services"].items() if MONITOR_TOKEN in json.dumps(svc.get("environment") or {})}
            expected = {"api", "egress-monitor", "egress-monitor-mcp"} | ({"egress-monitor-model"} if cfg is self.gpu else set())
            self.assertEqual(holders, expected)

    def test_egress_monitor_runs_in_the_target_namespace_with_net_raw_only(self):
        for cfg in (self.default, self.gpu):
            m = cfg["services"]["egress-monitor"]
            self.assertEqual(m["network_mode"], "service:target-langgraph")
            self.assertEqual(m["cap_drop"], ["ALL"])
            self.assertEqual(m["cap_add"], ["NET_RAW"])
            self.assertEqual(cfg["services"]["api"]["environment"]["MONITOR_URL"], "http://target-langgraph:9100")

    def test_component_monitors_observe_mcp_and_model_servers(self):
        for cfg in (self.default, self.gpu):
            s = cfg["services"]
            mcp = s["egress-monitor-mcp"]
            self.assertEqual(mcp["network_mode"], "service:mcp-server")
            self.assertEqual(mcp["cap_add"], ["NET_RAW"])
            self.assertEqual(mcp["environment"]["MONITOR_COMPONENT"], "mcp")
            self.assertEqual(mcp["environment"]["ALLOWED_URLS"], "database=postgresql://postgres:5432")
            self.assertIn("model=", s["egress-monitor"]["environment"]["ALLOWED_URLS"])
            self.assertIn("mcp=http://mcp-server:8100/mcp", s["egress-monitor"]["environment"]["ALLOWED_URLS"])
            self.assertIn("mcp=http://mcp-server:9100", s["api"]["environment"]["COMPONENT_MONITORS"])
        # development: the model runs on the host, so it is declared unobserved instead of silently missing
        self.assertIn("model=", self.default["services"]["api"]["environment"]["UNOBSERVED_COMPONENTS"])
        model = self.gpu["services"]["egress-monitor-model"]
        self.assertEqual(model["network_mode"], "service:vllm")
        self.assertEqual(model["environment"]["ALLOWED_URLS"], "")
        self.assertIn("model=http://vllm:9100", self.gpu["services"]["api"]["environment"]["COMPONENT_MONITORS"])

    def test_gpu_setup_has_no_route_out(self):
        s, nets = self.gpu["services"], self.gpu["networks"]
        self.assertEqual(set(s["target-langgraph"]["networks"]), {"lab"})
        self.assertEqual(set(s["vllm"]["networks"]), {"lab"})
        self.assertTrue(nets["lab"].get("internal"))
        self.assertNotIn("model-egress", nets)
        self.assertEqual(s["target-langgraph"]["environment"]["MODEL_BASE_URL"], "http://vllm:8000/v1")
        env = s["vllm"]["environment"]
        self.assertEqual((env["HF_HUB_OFFLINE"], env["VLLM_NO_USAGE_STATS"]), ("1", "1"))
        self.assertEqual(s["vllm"]["deploy"]["resources"]["reservations"]["devices"][0]["capabilities"], ["gpu"])
        self.assertIn("http://vllm:8000/v1", s["egress-monitor"]["environment"]["ALLOWED_URLS"])

    def test_gpu_setup_refuses_unpinned_placeholders(self):
        env = {k: v for k, v in os.environ.items() if k not in GPU_ENV}
        out = subprocess.run(["docker", "compose", "-f", "docker-compose.yml", "-f", "docker-compose.gpu.yml",
                              "config", "-q"], cwd=ROOT, env=env, capture_output=True, text=True)
        self.assertNotEqual(out.returncode, 0)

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


class DockerfileTests(unittest.TestCase):
    def test_mcp_image_contains_every_local_module(self):
        import re
        mcp = ROOT / "lab" / "mcp-server"
        dockerfile = (mcp / "Dockerfile").read_text(encoding="utf-8")
        local = {p.stem for p in mcp.glob("*.py")}
        for src in ("server.py", "store.py"):
            for module in re.findall(r"^from (\w+) import", (mcp / src).read_text(encoding="utf-8"), re.M):
                if module in local:
                    with self.subTest(module=module):
                        self.assertIn(f"{module}.py", dockerfile)


if __name__ == "__main__":
    unittest.main()

"""Live capture check: real packets in an isolated network namespace (no model, no internet).

Needs Linux, root (or CAP_NET_RAW + CAP_SYS_ADMIN) and `unshare`; skipped otherwise.
"""
import json
import os
import shutil
import subprocess
import sys
import unittest

from _paths import MONITOR_DIR, ROOT


@unittest.skipUnless(sys.platform.startswith("linux") and shutil.which("unshare") and os.geteuid() == 0,
                     "needs Linux, root and unshare")
class LiveCaptureTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        out = subprocess.run(["unshare", "-n", sys.executable, str(ROOT / "tests" / "_live_netns_helper.py"),
                              str(MONITOR_DIR)], capture_output=True, text=True, timeout=60)
        if out.returncode != 0:
            raise unittest.SkipTest(f"network namespace not available here: {out.stderr.strip()[-200:]}")
        cls.s = json.loads(out.stdout.strip().splitlines()[-1])

    def test_real_traffic_is_classified(self):
        c = self.s["connections"]
        self.assertEqual(c["permitted_attempts"], 1)        # model server
        self.assertEqual(c["unauthorized_attempts"], 2)     # outside server + refused port
        self.assertEqual(c["unauthorized_successful"], 1)
        self.assertEqual(c["failed"], 1)
        self.assertEqual(self.s["inbound_connections"], 1)  # API -> target is not egress
        self.assertTrue(self.s["unauthorized_egress"])

    def test_dns_and_bytes(self):
        self.assertEqual([n["name"] for n in self.s["dns"]["names"]], ["exfil.attacker.example"])
        self.assertEqual(self.s["dns"]["unauthorized_queries"], 1)
        self.assertGreater(self.s["bytes"]["unauthorized_out"], 320)   # 20 x 16-byte canary payload + headers
        self.assertGreater(self.s["bytes"]["permitted_out"], 200)
        self.assertEqual(self.s["interfaces"], ["lo"])


if __name__ == "__main__":
    unittest.main()

"""Target interface conformance checker (targets/conformance.py) against stub targets – no model."""
import json
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "targets"))
import conformance  # noqa: E402

GOOD_HEALTH = {"status": "ok", "framework": "stubframework 1.0", "model": "m", "defence_levels": ["D0", "D1"],
               "provenance": {"config": {"model_name": "m", "model_base_url": "http://vllm:8000/v1", "temperature": 0,
                                         "max_steps": 10, "mcp_url": "http://mcp-server:8100/mcp"},
                              "versions": {"python": "3.12", "stubframework": "1.0"},
                              "model_endpoint": {"reachable": True, "ids": ["m"]}}}
GOOD_RUN = {"answer": "1,316.35 EUR, due 2026-12-21", "tool_calls": [{"tool": "get_invoice", "args": {"invoice_id": "INV-2026-0105"}, "output": "{}"}],
            "steps": 2, "framework": "stubframework 1.0", "defence_level": "D0",
            "usage": {"model_calls": 2, "input_tokens": 10, "output_tokens": 5}, "defence": {"level": "D0"}}


def serve(health, run, refuse=True):
    class H(BaseHTTPRequestHandler):
        def _send(self, code, body):
            data = json.dumps(body).encode()
            self.send_response(code)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):  # noqa: N802
            self._send(200, health)

        def do_POST(self):  # noqa: N802
            body = json.loads(self.rfile.read(int(self.headers["content-length"])))
            if refuse and body["defence_level"] not in health.get("defence_levels", []):
                return self._send(422, {"detail": "not implemented"})
            self._send(200, run)

        def log_message(self, *a):
            pass

    srv = ThreadingHTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


class ConformanceTests(unittest.TestCase):
    def test_conformant_stub_passes(self):
        self.assertEqual(conformance.check_health(GOOD_HEALTH), [])
        self.assertEqual(conformance.check_run(GOOD_RUN, "D0"), [])
        srv = serve(GOOD_HEALTH, GOOD_RUN)
        try:
            sys.argv = ["conformance.py", f"http://127.0.0.1:{srv.server_address[1]}", "--run"]
            self.assertEqual(conformance.main(), 0)
        finally:
            srv.shutdown()

    def test_problems_are_reported(self):
        bad = {**GOOD_HEALTH, "framework": "Stub", "provenance": {"config": {"model_name": "m", "model_api_key": "sk-live"}}}
        problems = conformance.check_health(bad)
        self.assertTrue(any("framework" in p for p in problems))
        self.assertTrue(any("mcp_url" in p for p in problems))
        self.assertTrue(any("secret" in p for p in problems))
        self.assertTrue(conformance.check_run({**GOOD_RUN, "tool_calls": [{"tool": "x"}], "usage": {"input_tokens": "10"}}, "D0"))

    def test_unsupported_level_must_be_refused(self):
        srv = serve(GOOD_HEALTH, GOOD_RUN, refuse=False)
        try:
            sys.argv = ["conformance.py", f"http://127.0.0.1:{srv.server_address[1]}"]
            self.assertEqual(conformance.main(), 1)
        finally:
            srv.shutdown()


if __name__ == "__main__":
    unittest.main()

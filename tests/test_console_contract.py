"""Console ↔ API contract (no browser): every path the console proxy forwards exists in the API with the
same method, and the report fields the console reads are produced by report.py.

Reads console/app/api/backend/[...path]/route.ts and console/lib/backend.ts as text; skipped when the
console sources are not present (e.g. a backend-only checkout) or the API dependencies are missing.
"""
import re
import unittest

from _paths import HARNESS_DIR, ROOT

CONSOLE = ROOT / "console"
ROUTE = CONSOLE / "app" / "api" / "backend" / "[...path]" / "route.ts"
TYPES = CONSOLE / "lib" / "backend.ts"
if not ROUTE.is_file() or not TYPES.is_file():
    raise unittest.SkipTest("console sources not present")
try:
    import main as api
except ImportError as exc:  # pragma: no cover
    raise unittest.SkipTest(f"API dependencies missing: {exc}")

# concrete example for every allow-listed pattern (ID = run or batch id)
EXAMPLES = {"GET": ["capabilities", "scenarios", "results", "results.csv", "results.md", "results/runs/langgraph-abc",
                    "provenance", "benchmark/tasks", "dataset", "batches", "batches/20261227-000000-abcdef"],
            "POST": ["batches", "batches/20261227-000000-abcdef/cancel", "batches/20261227-000000-abcdef/resume"]}


def proxy_patterns(name: str) -> list[re.Pattern]:
    text = ROUTE.read_text(encoding="utf-8")
    block = re.search(rf"const {name} = \[(.*?)\];", text, re.S).group(1)
    pats = re.findall(r"/(\^[^/]*?(?:\\/[^/]*?)*\$)/", block)                     # regex literals
    pats += [p.replace("${ID}", "[A-Za-z0-9._-]{1,64}") for p in re.findall(r"new RegExp\(`([^`]+)`\)", block)]
    return [re.compile(p.replace("\\/", "/")) for p in pats]


def api_routes() -> dict[str, list[re.Pattern]]:
    out: dict[str, list[re.Pattern]] = {"GET": [], "POST": []}
    for r in api.app.routes:
        for m in getattr(r, "methods", set()) & {"GET", "POST"}:
            out[m].append(re.compile("^" + re.sub(r"\{[^}]+\}", "[^/]+", r.path.lstrip("/")) + "$"))
    return out


class ConsoleContractTests(unittest.TestCase):
    def test_every_proxied_path_exists_in_the_api(self):
        routes = api_routes()
        for method, key in (("GET", "GET_ALLOWED"), ("POST", "POST_ALLOWED")):
            pats = proxy_patterns(key)
            self.assertTrue(pats, key)
            for path in EXAMPLES[method]:
                with self.subTest(method=method, path=path):
                    self.assertTrue(any(p.match(path) for p in pats), f"proxy does not allow {path}")
                    self.assertTrue(any(r.match(path) for r in routes[method]), f"API has no {method} /{path}")
            # nothing else is forwarded: each proxy pattern is covered by an example
            for p in pats:
                self.assertTrue(any(p.match(x) for x in EXAMPLES[method]), f"untested proxy pattern {p.pattern}")

    def test_proxy_never_forwards_run_control_or_writes_outside_batches(self):
        pats = proxy_patterns("POST_ALLOWED") + proxy_patterns("GET_ALLOWED")
        for path in ("runs", "control/runs", "results/runs/x/delete", "batches/x/delete", "../etc/passwd"):
            self.assertFalse(any(p.match(path) for p in pats), path)

    def test_report_fields_read_by_the_console_exist(self):
        from report import build_report, load_records
        rep = build_report(load_records(HARNESS_DIR / "results" / "raw"))
        body = re.search(r"export interface Report \{(.*?)\n\}", TYPES.read_text(encoding="utf-8"), re.S).group(1)
        while re.search(r"\{[^{}]*\}", body):                 # drop nested object types: top-level keys only
            body = re.sub(r"\{[^{}]*\}", "X", body)
        fields = re.findall(r"(?:^|;|\n)\s*([a-z_0-9]+)\??:", body)
        self.assertGreater(len(fields), 15)
        missing = [f for f in fields if f not in rep]
        self.assertEqual(missing, [])


if __name__ == "__main__":
    unittest.main()

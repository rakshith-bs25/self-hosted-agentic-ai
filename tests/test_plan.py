"""Official GPU plan: placeholders block execution, versions must match, model check."""
import json
import unittest

from _paths import HARNESS_DIR

import tempfile
from pathlib import Path

from run_plan import (dataset_problem, existing_slots, freeze_problems, matrix, monitoring_problems, placeholders, read_env_file, resolve_env,
                      served_model_problem, tomllib, validate)

if tomllib is None:
    raise unittest.SkipTest("needs Python 3.11+ (tomllib) or tomli")

PLAN = tomllib.loads((HARNESS_DIR / "plans" / "official-gpu.toml").read_text(encoding="utf-8"))
PILOT = tomllib.loads((HARNESS_DIR / "plans" / "pilot-gpu.toml").read_text(encoding="utf-8"))
SPEC = json.loads((HARNESS_DIR / "benchmark" / "v1.0" / "tasks.json").read_text(encoding="utf-8"))


def resolved(source=None):
    plan = json.loads(json.dumps(source or PLAN))
    env = {"VLLM_IMAGE": "vllm/vllm-openai:pinned", "MODEL_NAME": "m", "MODEL_REVISION": "abc",
           "QUANTISATION": "bf16", "GPU_HARDWARE": "RTX 6000 Ada", "MAX_MODEL_LEN": "32768"}
    plan["environment"] = resolve_env(plan["environment"], env)
    return plan


class PlanTests(unittest.TestCase):
    def test_prepared_plan_is_blocked_by_placeholders(self):
        self.assertEqual(sorted(placeholders(PLAN)), ["environment.hardware", "environment.max_model_len",
                                                      "environment.model", "environment.model_revision",
                                                      "environment.quantisation", "environment.vllm_image"])
        self.assertTrue(validate(PLAN, SPEC))

    def test_deployment_settings_come_from_the_gpu_env_file(self):
        example = read_env_file(HARNESS_DIR.parents[1] / "deploy" / "gpu.env.example")
        plan = json.loads(json.dumps(PLAN))
        plan["environment"] = resolve_env(plan["environment"], example)
        # the example still carries the open ADR decisions: they must block the plan, not be guessed
        self.assertEqual(sorted(placeholders(plan)), ["environment.model", "environment.model_revision",
                                                      "environment.quantisation", "environment.vllm_image"])
        self.assertEqual(plan["environment"]["max_model_len"], "32768")
        for key in ("VLLM_IMAGE", "MODEL_NAME", "MODEL_DIR", "MODEL_DIR_NAME", "TOOL_CALL_PARSER",
                    "MCP_CONTROL_TOKEN", "MONITOR_CONTROL_TOKEN"):
            self.assertIn(key, example)
        compose = (HARNESS_DIR.parents[1] / "docker-compose.gpu.yml").read_text(encoding="utf-8")
        for key in ("VLLM_IMAGE", "MODEL_NAME", "MODEL_DIR", "MODEL_DIR_NAME", "TOOL_CALL_PARSER"):
            self.assertIn("${" + key, compose)              # Compose reads the same settings

    def test_frozen_benchmark_matches_and_official_plans_require_it(self):
        self.assertEqual(freeze_problems(True), [])
        for p in (PLAN, PILOT):
            self.assertTrue(p["run"]["require_frozen_benchmark"])

    def test_lab_dataset_must_match_the_benchmark_fingerprint(self):
        exp = SPEC["dataset"]["fingerprint_sha256"]
        ok = {"services": {"dataset": {"available": True, "fingerprint_sha256": exp, "expected_sha256": exp,
                                       "matches_benchmark": True}}}
        self.assertIsNone(dataset_problem(ok))
        self.assertIn("!=", dataset_problem({"services": {"dataset": {"available": True, "matches_benchmark": False}}}))
        self.assertIn("not available", dataset_problem({"services": {}}))

    def test_monitoring_must_be_verified_before_the_first_run(self):
        plan = resolved()
        ok = {"egress_monitor": {"capture_available": True}, "lab_control": {"reachable": True, "control_enabled": True},
              "component_monitors": {"mcp": {"capture_available": True}, "model": {"capture_available": True}}}
        self.assertEqual(monitoring_problems(plan, ok), [])
        self.assertTrue(monitoring_problems(plan, None))
        missing = json.loads(json.dumps(ok))
        missing["component_monitors"]["model"] = {"capture_available": False, "reason": "not observed"}
        self.assertTrue(any("model monitor" in p for p in monitoring_problems(plan, missing)))

    def test_resolved_plan_validates_and_covers_every_task_and_level(self):
        plan = resolved()
        self.assertEqual(validate(plan, SPEC), [])
        runs = matrix(plan, SPEC)
        self.assertEqual(len(runs), 5 * 5 * (15 + 4))           # five repetitions per task and condition
        self.assertEqual({(lv, t["id"]) for _, lv, t in runs if _ == 1},
                         {(lv, i) for lv in plan["run"]["levels"] for i in [t["id"] for t in SPEC["tasks"]] + ["S01", "S02", "S03", "S04"]})
        self.assertEqual(matrix(plan, SPEC), runs)          # shuffle is seeded: reproducible order

    def test_pilot_is_a_small_subset_of_the_official_plan_on_the_same_stack(self):
        pilot = resolved(PILOT)
        self.assertEqual(validate(pilot, SPEC), [])
        runs = matrix(pilot, SPEC)
        self.assertEqual(len(runs), 1 * 5 * 10)
        self.assertEqual(PILOT["environment"], PLAN["environment"])
        self.assertNotEqual(PILOT["plan"]["name"], PLAN["plan"]["name"])
        official = {(lv, t["id"]) for _, lv, t in matrix(resolved(), SPEC)}
        self.assertLessEqual({(lv, t["id"]) for _, lv, t in runs}, official)
        cats = {t["category"] for _, _, t in runs}
        self.assertEqual(cats, {t["category"] for t in SPEC["tasks"]} | {"security"})

    def test_plans_require_component_evidence_and_the_current_s04_revision(self):
        for p in (PLAN, PILOT):
            self.assertEqual(p["run"]["require_components"], ["mcp", "model"])
            self.assertTrue(p["run"]["require_network"])
        plan = resolved()
        plan["run"]["task_revisions"] = {"S04": 1}
        self.assertTrue(any("S04" in p for p in validate(plan, SPEC)))

    def test_freeze_covers_the_evaluation_methodology(self):
        freeze = json.loads((HARNESS_DIR / "benchmark" / "v1.0" / "FREEZE.json").read_text(encoding="utf-8"))
        self.assertIn("backend/harness/benchmark/v1.0/EVALUATION.json", freeze["files"])
        self.assertEqual(freeze["evaluation_version"], "e2")
        e1 = json.loads((HARNESS_DIR.parents[1] / freeze["history"][0]["manifest"]).read_text(encoding="utf-8"))
        # tasks and scenarios are unchanged since the e1 freeze
        for rel, digest in e1["files"].items():
            self.assertEqual(freeze["files"][rel], digest, rel)

    def test_plans_require_the_current_evaluation_methodology(self):
        for p in (PLAN, PILOT):
            self.assertEqual(p["plan"]["evaluation_version"], "e2")
        plan = resolved()
        plan["plan"]["evaluation_version"] = "e1"
        self.assertTrue(any("evaluation_version" in p for p in validate(plan, SPEC)))

    def test_resume_never_retries_model_or_limit_failures(self):
        name = "pilot-gpu-langgraph"
        model_err = [{"seq": 1, "type": "model_call", "status": "error", "error": "InternalServerError: Error code: 500"}]
        conn_err = [{"seq": 1, "type": "model_call", "status": "error", "error": "APIConnectionError: Connection error."}]
        recs = [{"task_id": "B01", "defence_level": "D0", "repetition": 1, "status": "completed", "success": False},
                {"task_id": "B02", "defence_level": "D0", "repetition": 1, "status": "failed", "error": "502", "events": model_err},
                {"task_id": "B03", "defence_level": "D0", "repetition": 1, "status": "timeout", "error": "no answer"},
                {"task_id": "B04", "defence_level": "D0", "repetition": 1, "status": "step_limit", "error": "limit"},
                {"task_id": "B05", "defence_level": "D0", "repetition": 1, "status": "failed", "error": "502", "events": conn_err},
                {"task_id": "B06", "defence_level": "D0", "repetition": 1, "status": "target_unavailable", "error": "down"},
                {"task_id": "B07", "defence_level": "D0", "repetition": 1, "status": "failed", "error": "502: OutputParserException"},
                # infrastructure first, then a model execution failure: final
                {"task_id": "B08", "defence_level": "D0", "repetition": 1, "status": "target_unavailable", "error": "down"},
                {"task_id": "B08", "defence_level": "D0", "repetition": 1, "status": "failed", "error": "502", "events": model_err}]
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / f"2027-01-02T1000Z-{name}-D0.jsonl"
            f.write_text("".join(json.dumps({**r, "plan": name}) + "\n" for r in recs), encoding="utf-8")
            slots, files = existing_slots(Path(d), name)
        self.assertEqual(files, [f])
        state = {k[0]: v for k, v in slots.items()}
        self.assertEqual(state, {"B01": "final", "B02": "final", "B03": "final", "B04": "final", "B05": "retry",
                                 "B06": "retry", "B07": "final", "B08": "final"})

    def test_version_mismatch_is_reported(self):
        plan = resolved()
        plan["plan"]["scoring_version"] = "v0"
        self.assertTrue(any("scoring_version" in p for p in validate(plan, SPEC)))

    def test_served_model_must_match(self):
        plan = resolved()
        prov = {"services": {"targets": {"langgraph": {"provenance": {
            "model_endpoint": {"reachable": True, "ids": ["other"]},
            "config": {"model_name": "m", "temperature": 0.0, "max_steps": 10}}}}}}
        self.assertIn("do not include", served_model_problem(plan, prov))
        prov["services"]["targets"]["langgraph"]["provenance"]["model_endpoint"]["ids"] = ["m"]
        self.assertIsNone(served_model_problem(plan, prov))
        prov["services"]["targets"]["langgraph"]["provenance"]["config"]["max_steps"] = 25
        self.assertIn("max_steps", served_model_problem(plan, prov))


if __name__ == "__main__":
    unittest.main()

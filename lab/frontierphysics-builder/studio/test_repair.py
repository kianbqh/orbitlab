"""Offline checks of the frozen replay, both routes and rejection paths."""
from copy import deepcopy
from pathlib import Path
import json
import unittest
from unittest.mock import patch

import numpy as np

if __package__:
    from . import repair
else:
    import repair


class RepairTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Permit only the public development table and schedule, frozen original
        # submission, review evidence and repair output. No model calls or writes.
        opened = []
        real_open = Path.open

        def guarded_open(path, mode="r", *args, **kwargs):
            opened.append(path)
            if mode not in ("r", "rb") or not (
                path == repair.OUTPUT or path.is_relative_to(repair.REVIEW)
                or path.parent in (repair.RUN / "public", repair.RUN / "submission")
                or path in (repair.RUN / "task.lock.json", repair.RUN / "submission.lock.json")
            ):
                raise AssertionError(f"Unexpected I/O: {path}")
            return real_open(path, mode, *args, **kwargs)

        original_loadtxt = np.loadtxt

        def load_public(path, **kwargs):
            if path != repair.RUN / "public/observations.csv":
                raise AssertionError(f"Unexpected measurement source: {path}")
            return original_loadtxt(path, **kwargs)

        with patch.object(Path, "open", guarded_open), patch.object(np, "loadtxt", load_public), \
                patch.object(repair.blind, "ask", side_effect=AssertionError("Live role")):
            cls.result = repair.run(require_existing=True)
        cls.opened = opened
        cls.packets, _, cls.predictions = repair.checked_inputs()
        cls.cases = {v["action"]: (code, v) for code, v in cls.result["cases"].items()}

    def test_read_only_replay(self):
        self.assertIn(repair.OUTPUT, self.opened)
        self.assertEqual(json.loads(repair.OUTPUT.read_text(encoding="utf-8")), self.result)
        checks = self.result["checks"]
        self.assertEqual((checks["refit"], checks["clarify"], checks["remaining_leaks"]), (1, 1, 0))
        self.assertFalse(any(checks[k] for k in
                             ("model_re_reviewed", "expert_reviewed", "holdout_outcomes_read")))

    def test_missing_evidence_is_not_created(self):
        missing = repair.OUTPUT.with_name("does-not-exist.test.json")
        with patch.object(repair, "OUTPUT", missing), self.assertRaises(FileNotFoundError):
            repair.run(require_existing=True)
        self.assertFalse(missing.exists())

    def test_repair_values_and_boundaries(self):
        code, case = self.cases["refit"]
        self.assertTrue(case["leakage_before"])
        self.assertFalse(case["leakage_after"])
        self.assertEqual(case["decision"], "major_revision")
        self.assertNotEqual(case["analysis_record"], self.packets[code][0]["analysis_record"])
        for field, expected in {
            "train_groups": [100, 134], "validation_first": [101, 135], "validation_last": [134, 167],
            "overlap_before": [34, 33], "overlap_after": [0, 0],
            "period_groups_before": [167, 167], "period_groups_after": [100, 134],
            "period_before_d": [39.852098, 39.852098], "period_after_d": [39.852167, 39.845125],
            "rmse_before_mps": [4.680747, 5.244233], "rmse_after_mps": [4.682245, 5.419059],
            "delta_rmse_mps": [0.001498, 0.174826],
            "constant_rmse_mps": [50.071499, 52.229924], "linear_rmse_mps": [52.222104, 53.04371],
        }.items():
            self.assertEqual([block[field] for block in case["blocks"]], expected, field)
        self.assertEqual(case["manuscript"]["validation"],
                         self.cases["clarify"][1]["manuscript"]["validation"])

    def test_clean_submission_only_changes_method(self):
        code, case = self.cases["clarify"]
        source = self.packets[code][0]
        self.assertEqual(case["decision"], "minor_revision")
        self.assertEqual(case["changed_fields"], ["method"])
        self.assertEqual(case["analysis_record"], source["analysis_record"])
        self.assertEqual(case["manuscript"], dict(source["manuscript"], method=repair.METHOD))
        self.assertFalse(any(b["delta_rmse_mps"] or b["overlap_before"] for b in case["blocks"]))

    def test_forecasts_rebuild_without_outcomes(self):
        report = self.result["forecast"]
        self.assertEqual((report["rows"], report["groups"]), (135, 56))
        self.assertTrue(report["ids_match"] and report["unchanged"])
        self.assertLess(report["max_replay_delta_mps"], 1e-8)
        self.assertAlmostEqual(report["rounded_period_delta_mps"], 0.000184674, places=9)
        with self.assertRaisesRegex(ValueError, "ID coverage"):
            repair.forecast_check(None, self.predictions.rsplit("\n", 2)[0])

    def test_future_perturbation_does_not_change_training_periods(self):
        # In-memory synthetic stress test only, using development groups 135–167.
        rows = np.loadtxt(repair.RUN / "public/observations.csv", delimiter=",", skiprows=1)
        groups = repair.group_ids(rows[:, 0]) + 1
        later = groups > 134
        rows[later, 1] += 2000 * np.sin(2 * np.pi * rows[later, 0] / 13)
        clean = repair.validation(rows, groups, False)
        original = self.cases["clarify"][1]["manuscript"]["validation"]
        self.assertEqual(clean[0], original[0])
        self.assertEqual(clean[1]["period_d"], original[1]["period_d"])
        self.assertNotEqual(clean[1]["rmse_mps"], original[1]["rmse_mps"])
        self.assertNotEqual(repair.verified_fit(rows)[1], self.result["forecast"]["period_d"])

    def test_modified_inputs_and_outputs_rejected(self):
        code = self.cases["refit"][0]
        paths = (repair.RUN / "submission/manuscript.md", repair.RUN / "public/observations.csv",
                 repair.REVIEW / "commitment.json", repair.REVIEW / code / "submission.json",
                 repair.REVIEW / code / "trace/audit.json", repair.REVIEW / "restricted/mapping.json")
        original = Path.read_bytes
        for target in paths:
            with self.subTest(target=target), patch.object(
                Path, "read_bytes", lambda p: original(p) + (b" " if p == target else b"")
            ), self.assertRaises(ValueError):
                repair.checked_inputs()

    def test_review_prompt_and_reveal_are_reconstructed(self):
        real_read = repair.read
        for target in ("audit.json", "reveal.json"):
            def changed(path):
                content = real_read(path)
                if path.name == target:
                    if target == "audit.json":
                        content["input"]["prompt"] += "extra hint"
                    else:
                        content[self.cases["refit"][0]]["review"]["decision"] = "accept"
                return content

            with self.subTest(target=target), patch.object(repair, "read", changed), self.assertRaises(ValueError):
                repair.checked_inputs()

    def test_unsupported_procedure_or_disputed_review_cannot_auto_repair(self):
        packet, reviewer = self.packets[self.cases["refit"][0]]
        unknown = deepcopy(packet["analysis_record"])
        unknown["lines"][3] = "    a = obs"
        with self.assertRaisesRegex(ValueError, "Unrecognized"):
            repair.uses_all_groups(unknown)
        with self.assertRaisesRegex(ValueError, "disagree"):
            repair.revise(packet, dict(reviewer, decision="minor_revision"), [], [], {})
        with self.assertRaisesRegex(ValueError, "do not reproduce"):
            repair.revise(packet, reviewer, [], [], {})


if __name__ == "__main__":
    unittest.main()

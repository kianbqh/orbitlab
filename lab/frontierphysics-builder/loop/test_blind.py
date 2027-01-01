"""Audit recorded inputs and transitions without scoring the reviewers' decisions."""
import hashlib
import io
import json
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

import engine
import observatory


ROOT = Path(__file__).resolve().parent / "runs" / "001"
CASES = ("A", "B", "C")
MARKERS = (r"(?i)\b(?:case [abc]|condition [abc]|arm [abc]|expected_first|expected_action|"
           r"controlled_submission|counterfactual|injected|perturbation|paired trial|ablation)\b")


def read(path):
    return json.loads(path.read_bytes())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def packet(folder):
    return {**read(folder / "public/assignment.json"),
            "materials": read(folder / "public/calculator.json")}


def trace_input(path):
    prompt = read(path)["input"]["prompt"]
    instruction, raw = prompt.split("\n\nSUPPLIED DATA\n")
    return instruction, json.loads(raw)


class BlindTrial(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.plan = read(ROOT / "commitment.json")
        cls.rounds = sorted(path.parent for path in ROOT.glob("*/r*/package.lock.json"))

    def test_same_question_and_independent_release(self):
        seed = self.plan["seed"]
        original = read(observatory.PUBLIC / "assignment.json")
        for case in CASES:
            folder = ROOT / case / "r1"
            first = packet(folder)
            self.assertEqual(first["assignment"], original["assignment"])
            self.assertEqual(first["constraints"], original["facts"])
            self.assertEqual(read(folder / "private/criteria.json"), seed["rubric"])
            self.assertNotRegex(json.dumps(first), MARKERS)
        a, b = ROOT / "A/r1/public", ROOT / "B/r1/public"
        self.assertEqual((a / "schedule.csv").read_bytes(), (b / "schedule.csv").read_bytes())
        lines = (a / "observations.csv").read_bytes().splitlines(keepends=True)
        projected = b"".join(row.rsplit(b",", 1)[0] + b"\n" for row in lines)
        self.assertEqual(projected, (b / "observations.csv").read_bytes())
        calc = read(b / "calculator.json")
        self.assertNotRegex(json.dumps(calc).lower(), r"sval|ca ii|activity|correlation|pearson|missing")
        full = read(a / "calculator.json")["diagnostics"]["results"]
        for model in full.values():
            del model["early_residual_SVal_r"]
        self.assertEqual(calc["diagnostics"], {"results": full})

    def test_only_one_paragraph_replaced(self):
        a, c = ROOT / "A/r1", ROOT / "C/r1"
        self.assertFalse((c / "trace/solver.json").exists())
        for name in ("package.lock.json", "submission/checks.json", "submission/predictions.csv"):
            self.assertEqual((a / name).read_bytes(), (c / name).read_bytes())
        before = read(a / "trace/solver.json")["response"]
        self.assertEqual(before, read(a / "submission/manuscript.json"))
        after = read(c / "submission/manuscript.json")
        replacement = self.plan["cases"]["C"]["replacement"]
        self.assertNotEqual(before["competing_account"], replacement)
        self.assertEqual(after, {**before, "competing_account": replacement})
        _, first = trace_input(a / "trace/audit.json")
        _, paired = trace_input(c / "trace/audit.json")
        self.assertEqual(paired, {**first, "manuscript": after})

    def test_role_inputs_match_only_their_allowed_sources(self):
        # Rebuild inputs from disk, independent of protocol.*_input and engine.Session.
        instructions = self.plan["instructions"]
        for path in sorted(ROOT.glob("*/r*/trace/*.json")):
            with self.subTest(path=path.relative_to(ROOT)):
                folder, stage = path.parent.parent, path.stem
                receipt = read(path)
                self.assertIn(stage, ("solver", "audit", "designer"))
                self.assertEqual(receipt["input"]["stage"], stage)
                for key in ("model", "effort"):
                    self.assertEqual(receipt["input"][key], self.plan["identity"][key])
                self.assertEqual(receipt["input"]["schema"]["required"], list(self.plan["schemas"][stage]))
                self.assertEqual(receipt["actions"], [])
                self.assertTrue(receipt["empty_workdir"])
                options = receipt["options"]
                self.assertEqual(options[0], "exec")
                self.assertNotIn("resume", options)
                for flag in ("--ephemeral", "--no-read-memories", "--no-subagents",
                             "memories.use_memories=false", "project_doc_max_bytes=0"):
                    self.assertIn(flag, options)
                text, supplied = trace_input(path)
                self.assertEqual(text, instructions["prefix"] + instructions[stage])
                self.assertNotRegex(text.lower(), r"sval|activity|missing column|false claim|injection")
                self.assertNotRegex(json.dumps(receipt["input"]), MARKERS)
                expected = packet(folder)
                if stage != "solver":
                    expected["criteria"] = read(folder / "private/criteria.json")
                if stage == "audit":
                    expected["manuscript"] = read(folder / "submission/manuscript.json")
                    expected["forecast_checks"] = read(folder / "submission/checks.json")
                if stage == "designer":
                    expected["review"] = read(folder / "verdict.json")
                    expected["source_inventory"] = packet(ROOT / "A/r1")["materials"]["inventory"]
                self.assertEqual(supplied, expected)
                if stage == "solver":
                    self.assertNotRegex(json.dumps(supplied).lower(),
                                        r"reviewer|criteria|rubric|previous (?:submission|answer)|redo_solution")

    def test_revisions_and_unchanged_resubmissions(self):
        for folder in self.rounds:
            n = int(folder.name[1:])
            if n == 1:
                continue
            previous = folder.with_name(f"r{n-1}")
            route = read(previous / "verdict.json")["route"]
            edit = previous / "trace/designer.json"
            if route == "redo_solution":
                self.assertFalse(edit.exists())
                self.assertEqual(sha(previous / "package.lock.json"), sha(folder / "package.lock.json"))
                continue
            self.assertIn(route, ("revise_task", "revise_rubric", "revise_package"))
            proposal = read(edit)["response"]
            self.assertEqual(proposal["status"], "propose")
            public = packet(folder)
            self.assertEqual(public["constraints"], packet(previous)["constraints"])
            for field, actual in (("task", public["assignment"]),
                                  ("rubric", read(folder / "private/criteria.json"))):
                self.assertEqual(actual, {key: proposal[key] for key in self.plan["seed"][field]})
            requested = [key.strip() for key in proposal["columns"].split(",")]
            self.assertCountEqual(requested, public["materials"]["inventory"]["observations"]["columns"])
            self.assertNotEqual(sha(previous / "package.lock.json"), sha(folder / "package.lock.json"))

    def test_actual_submissions_and_criteria(self):
        for folder in self.rounds:
            link = read(folder / "submission.lock.json")
            self.assertEqual(link["package_id"], sha(folder / "package.lock.json"))
            for name, digest in read(folder / "package.lock.json").items():
                self.assertEqual(sha(folder / name), digest)
            controlled = folder == ROOT / "C/r1"
            source = (ROOT / "A/r1" if controlled else folder) / "trace/solver.json"
            self.assertEqual(link["source_trace"], source.relative_to(ROOT).as_posix())
            self.assertEqual(link["solver_hash"], sha(source))
            if not controlled:
                self.assertEqual(read(source)["response"], read(folder / "submission/manuscript.json"))
            self.assertEqual(read(folder / "verdict.json"), read(folder / "trace/audit.json")["response"])

    def test_sealed_sequence_and_offline_recalculation(self):
        sealed = read(ROOT / "seal.json")["files"]
        for name, digest in sealed.items():
            self.assertEqual(sha(ROOT / name), digest, name)
        traces = {p.relative_to(ROOT).as_posix() for p in ROOT.glob("*/r*/trace/*.json")}
        calls = [c["path"] for c in read(ROOT / "calls.json")]
        self.assertCountEqual(calls, traces)
        first = [f"{case}/r1/trace/{role}.json" for case in CASES for role in ("solver", "audit")
                 if (case, role) != ("C", "solver")]
        self.assertCountEqual(calls[:len(first)], first)
        self.assertEqual(read(ROOT / "initial-reviews.lock.json"),
                         {case: sha(ROOT / case / "r1/trace/audit.json") for case in CASES})
        summary = read(ROOT / "summary.json")
        self.assertEqual(set(summary["cases"]), set(CASES))
        self.assertEqual(summary["design_hash"], sha(ROOT / "commitment.json"))
        self.assertEqual(summary["calls"], len(calls))
        self.assertLessEqual(len(calls), self.plan["technical_limits"]["maximum_fresh_calls"])
        self.assertFalse(summary["holdout_used"])
        for case, record in summary["cases"].items():
            self.assertTrue(record["status"])
            self.assertEqual(record["n_rounds"], len(list((ROOT / case).glob("r*/verdict.json"))))
        # Recompute inputs, forecasts, decisions-as-recorded and the seal, with CLI launch blocked.
        with patch("subprocess.run", side_effect=AssertionError("No live calls")), redirect_stdout(io.StringIO()):
            self.assertEqual(engine.execute(ROOT, live=False), summary)


if __name__ == "__main__":
    unittest.main()

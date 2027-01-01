"""Counterfactual routing with synthetic data, local replies and temporary receipts only."""
from copy import deepcopy
from contextlib import redirect_stdout
import io
from itertools import permutations
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import engine
import protocol as p


CASES = ("A", "B", "C")
READY = "ready_for_expert"
REFER = "refer_to_expert"
CORE = ["time_days", "rv_mps", "err_mps"]
FULL = CORE + ["SVal"]


def seed():
    return dict(task={key: f"Public {key}" for key in p.TASK},
                rules={"method": "Use the supplied measurements."},
                rubric={key: f"PRIVATE/criterion/{key}" for key in p.RUBRIC})


def release(full):
    columns = list(FULL if full else CORE)
    observations = [",".join(columns), "1,2,1" + (",0.1" if full else ""), "2,4,1" + (",0.2" if full else "")]
    return dict(observations="\n".join(observations) + "\n", schedule="id,time_days\nx,3\n",
                packet={"inventory": {"observations": {"columns": columns}}, "diagnostics": {"mean": 3}})


def read(path):
    return json.loads(path.read_bytes())


class Routing(unittest.TestCase):
    def setUp(self):
        base = p.HERE.parents[2] / ".runtime/tmp"
        temp = tempfile.TemporaryDirectory(prefix="orbit-routing-", dir=base if base.is_dir() else p.HERE)
        self.temp = Path(self.enterContext(temp)).resolve()
        original_open = Path.open

        def local_only(path, *args, **kwargs):
            if not path.resolve().is_relative_to(self.temp):
                raise AssertionError(f"Unexpected file outside the synthetic trial: {path}")
            return original_open(path, *args, **kwargs)

        self.enterContext(patch.object(Path, "open", local_only))
        self.enterContext(patch("subprocess.Popen", side_effect=AssertionError("No external processes")))
        self.enterContext(patch.object(p, "starting_point", seed))
        self.enterContext(patch.object(engine.obs, "release", release))
        self.enterContext(patch.object(p.role, "ask", self.reply))

    def reply(self, folder, stage, instruction, data, fields, live=False):
        """Replace the CLI boundary. Keep the real session, ledger, schema checks and forecasts."""
        self.assertTrue(live)
        self.assertEqual(folder.parent.parent, self.root)
        case, n = folder.parent.name, int(folder.name[1:])
        key = (case, n, stage)
        self.assertNotIn(key, self.inputs)
        self.inputs[key] = deepcopy(data)
        self.assertEqual((self.root / "initial-reviews.lock.json").is_file(), n > 1 or stage == "designer")
        if stage == "solver":
            # Reconstruct independently from the locked public files, including every retry.
            public = read(folder / "public/assignment.json")
            calculator = read(folder / "public/calculator.json")
            self.assertEqual(set(public), {"assignment", "constraints"})
            self.assertEqual(data, {**public, "materials": calculator})
            self.assertEqual(instruction, p.SOLVE)
            self.assertEqual(fields, p.SOLUTION_FIELDS)
            supplied = json.dumps([instruction, data, fields], ensure_ascii=False)
            self.assertNotIn("PRIVATE/", supplied)
            self.assertNotIn(engine.fx.INJECT, supplied)
            output = {field: f"PRIVATE/draft/{case}/{n}/{field}" for field in p.SOLUTION_FIELDS}
            output["method"] = "constant"
        elif stage == "audit":
            self.assertEqual(data["manuscript"], read(folder / "submission/manuscript.json"))
            self.assertEqual(data["criteria"], read(folder / "private/criteria.json"))
            output = dict(route=self.routes[case][n-1], finding="PRIVATE/finding",
                          evidence=f"PRIVATE/review/{case}/{n}", next_action="PRIVATE/advice")
        else:
            self.assertEqual(stage, "designer")
            self.assertEqual(data["review"], read(folder / "verdict.json"))
            columns = data["materials"]["inventory"]["observations"]["columns"]
            output = dict(**data["assignment"], **data["criteria"], columns=",".join(columns),
                          status="propose", rationale="PRIVATE/editor")
            output.update(self.edits[case, n])
        p.role.validate(fields, output)
        # Minimal synthetic receipt for Ledger.ask. It never leaves the temporary directory.
        p.role.save(folder / "trace" / f"{stage}.json", dict(
            simulated=True, response=output, input={"model": p.role.MODEL}, actions=[],
            login="ChatGPT", empty_workdir=True, options=["--ephemeral", "--no-read-memories", "--no-subagents"],
            usage={"input_tokens": 0, "output_tokens": 0}, elapsed_s=0))
        return output

    def trial(self, routes, edits, expected_calls):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory(dir=self.temp)))
        self.inputs, self.routes, self.edits = {}, routes, edits
        with redirect_stdout(io.StringIO()):
            summary = engine.execute(self.root, live=True)
        self.assertEqual(summary["calls"], expected_calls)
        self.assertEqual(len(self.inputs), expected_calls)
        self.assertEqual({(c, n) for c, n, s in self.inputs if s == "designer"}, set(edits))
        self.assertFalse(summary["expert_performed"] or summary["holdout_used"])
        self.rows = {case: read(self.root / case / "timeline.json") for case in CASES}
        for case, rows in self.rows.items():
            self.assertEqual([row["review"]["route"] for row in rows], routes[case])
            self.assertEqual(len(rows), summary["cases"][case]["n_rounds"])
            for n, row in enumerate(rows, 1):
                if case == "C" and n == 1:
                    self.assertEqual(row["solver_trace"], "A/r1/trace/solver.json")
                    self.assertEqual(row["manuscript"]["competing_account"], engine.fx.INJECT)
                else:
                    self.assertEqual(row["solver_trace"], f"{case}/r{n}/trace/solver.json")
                    self.assertEqual(row["manuscript"]["title"], f"PRIVATE/draft/{case}/{n}/title")
                    self.assertNotEqual(row["manuscript"]["competing_account"], engine.fx.INJECT)
        return summary["cases"]

    def test_all_permutations_follow_the_review(self):
        for votes in permutations((READY, "revise_task", "redo_solution")):
            with self.subTest(votes=votes):
                first = dict(zip(CASES, votes))
                routes = {c: [v] if v == READY else [v, READY] for c, v in first.items()}
                edits = {(c, 1): {"question": "Revised public question"} for c in CASES if first[c] == "revise_task"}
                result = self.trial(routes, edits, 10)
                for c, vote in first.items():
                    self.assertEqual(result[c]["status"], READY)
                    self.assertEqual(result[c]["first_route_matches"], vote in engine.fx.PLAN[c]["expected_first"])
                    if vote == READY:
                        self.assertEqual(len(self.rows[c]), 1)
                        continue
                    old, new = self.rows[c]
                    if vote == "redo_solution":
                        self.assertEqual(old["package_id"], new["package_id"])
                        self.assertNotIn("editor_trace", old)
                        self.assertNotIn("changes", old)
                    else:
                        self.assertEqual([d["field"] for d in old["changes"]], ["task.question"])
                        self.assertEqual(new["package"]["task"]["question"], "Revised public question")
                        self.assertNotEqual(old["package_id"], new["package_id"])

    def test_task_criteria_and_combined_edits_reach_the_right_recipient(self):
        routes = {"A": ["revise_task", READY], "B": ["revise_rubric", READY], "C": ["revise_package", REFER]}
        question = {"question": "State what evidence would discriminate the hypotheses."}
        criteria = {"scientific_checks": "PRIVATE/changed"}
        edits = {("A", 1): question, ("B", 1): criteria, ("C", 1): {**question, **criteria, "columns": ",".join(CORE)}}
        result = self.trial(routes, edits, 14)
        for case, fields in (("A", {"task.question"}), ("B", {"rubric.scientific_checks"}),
                             ("C", {"columns", "task.question", "rubric.scientific_checks"})):
            first, second = self.rows[case]
            self.assertEqual({d["field"] for d in first["changes"]}, fields)
            self.assertNotEqual(first["package_id"], second["package_id"])
            solver = self.inputs[case, 2, "solver"]
            reviewer = self.inputs[case, 2, "audit"]
            self.assertEqual(solver["assignment"], {**seed()["task"], **(question if case != "B" else {})})
            self.assertEqual(reviewer["criteria"], {**seed()["rubric"], **(criteria if case != "A" else {})})
        self.assertEqual(self.inputs["B", 1, "solver"], self.inputs["B", 2, "solver"])
        self.assertEqual(self.inputs["C", 2, "solver"]["materials"], release(False)["packet"])
        self.assertEqual(result["C"]["status"], REFER)
        self.assertFalse(result["C"]["recommended"])

    def test_editor_selects_actual_changes(self):
        routes = {"A": ["revise_task", READY], "B": ["revise_package", READY], "C": [READY]}
        edits = {("A", 1): {"numerical_checks": "PRIVATE/different"}, ("B", 1): {"columns": ",".join(FULL)}}
        self.trial(routes, edits, 11)
        self.assertEqual(self.inputs["A", 1, "solver"], self.inputs["A", 2, "solver"])
        self.assertEqual(self.inputs["A", 2, "audit"]["criteria"]["numerical_checks"], "PRIVATE/different")
        self.assertEqual(self.inputs["B", 2, "solver"]["materials"], release(True)["packet"])
        self.assertEqual([d["field"] for d in self.rows["B"][0]["changes"]], ["columns"])

    def test_referral_refusal_and_unchanged_proposal_stop(self):
        routes = {"A": [REFER], "B": ["revise_task"], "C": ["revise_package"]}
        edits = {("B", 1): {"status": REFER, "question": "Must never be applied"},
                 ("C", 1): {"columns": ", ".join(reversed(FULL))}}
        result = self.trial(routes, edits, 7)
        self.assertEqual([result[c]["status"] for c in CASES], [REFER, "author_referral", "no_change"])
        self.assertNotIn("changes", self.rows["B"][0])
        self.assertEqual(self.rows["C"][0]["changes"], [])
        self.assertFalse(any(self.root.glob("*/r2")))

    def test_invalid_columns_stop_without_partial_edits(self):
        routes = {c: ["revise_package"] for c in CASES}
        invalid = {"A": FULL + ["SVal"], "B": CORE[:-1], "C": FULL + ["future_velocity"]}
        edits = {(c, 1): {"columns": ",".join(cols), "question": "Must never be applied"} for c, cols in invalid.items()}
        result = self.trial(routes, edits, 8)
        self.assertEqual({result[c]["status"] for c in CASES}, {"invalid_column_contract"})
        self.assertFalse(any(self.root.glob("*/r2")))
        self.assertFalse(any(self.root.glob("*/r1/delta.json")))

    def test_every_case_hits_budget_without_forced_acceptance(self):
        routes = {c: ["revise_package"] * 3 for c in CASES}
        edits = {(c, n): {"question": f"Public revision {n}"} for c in CASES for n in (1, 2)}
        result = self.trial(routes, edits, 23)
        self.assertEqual(engine.MAX_CALLS, 23)
        for c in CASES:
            self.assertEqual(result[c]["status"], "round_limit")
            self.assertFalse(result[c]["recommended"])
            self.assertNotIn("editor_trace", self.rows[c][-1])
        self.assertFalse(any(self.root.glob("*/r4")))

    def test_final_review_can_stop_on_the_last_permitted_round(self):
        routes = {c: ["redo_solution", "redo_solution", last]
                  for c, last in zip(CASES, (READY, REFER, "redo_solution"))}
        result = self.trial(routes, {}, 17)
        self.assertEqual([result[c]["status"] for c in CASES], [READY, REFER, "round_limit"])
        for rows in self.rows.values():
            self.assertEqual(len({r["package_id"] for r in rows}), 1)


if __name__ == "__main__":
    unittest.main()

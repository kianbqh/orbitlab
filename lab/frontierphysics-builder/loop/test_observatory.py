"""Offline checks using just the two public CSVs."""
import csv
import io
import json
import math
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np

import observatory as obs


class ObservatoryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.original = (obs.PUBLIC / "observations.csv").read_text(encoding="utf-8")
        cls.schedule = (obs.PUBLIC / "schedule.csv").read_text(encoding="utf-8")
        cls.full = obs.release(True)
        # Replace the fourth column with nonnumeric text and prohibit any other data files.
        def public_only(path, *args, **kwargs):
            if path == obs.PUBLIC / "observations.csv":
                lines = cls.original.splitlines()
                return io.StringIO("\n".join([lines[0]] + [
                    row.rsplit(",", 1)[0] + ",unreadable" for row in lines[1:]
                ]))
            if path == obs.PUBLIC / "schedule.csv":
                return io.StringIO(cls.schedule)
            raise AssertionError(f"Unexpected read of {path}")

        with patch.object(Path, "open", public_only), \
             patch.object(obs.measure, "corr", side_effect=AssertionError("Unexpected correlation")), \
             patch.object(obs.measure, "fit", wraps=obs.measure.fit) as fit:
            cls.reduced = obs.release(False)
            cls.fit_shapes = [call.args[0].shape for call in fit.call_args_list]

    def test_projection_precedes_analysis(self):
        self.assertEqual(self.full["observations"], self.original)
        expected = "".join(line.rsplit(",", 1)[0] + "\n" for line in self.original.splitlines())
        self.assertEqual(self.reduced["observations"], expected)
        self.assertEqual(len(self.fit_shapes), 12)
        self.assertEqual({width for _, width in self.fit_shapes}, {3})
        self.assertNotRegex(json.dumps(self.reduced).lower(),
                            r"sval|activity|ca ii|correlation|pearson|missing|withheld|ablation")
        self.assertRaises(TypeError, obs.release, "false")

    def test_packet(self):
        for data, width in ((self.full, 4), (self.reduced, 3)):
            self.assertEqual(set(data), {"observations", "schedule", "packet"})
            self.assertEqual(data["schedule"], self.schedule)
            packet = data["packet"]
            self.assertEqual(set(packet), {"inventory", "protocol", "diagnostics"})
            self.assertEqual(json.loads(json.dumps(packet, allow_nan=False)), packet)
            inventory = packet["inventory"]
            for name, rows, groups in (("observations", 452, 167), ("schedule", 135, 56)):
                item = inventory[name]
                self.assertEqual((item["rows"], item["groups"]), (rows, groups))
                self.assertEqual(item["columns"], data[name].splitlines()[0].split(","))
                self.assertTrue(set(item["columns"]) <= inventory["units"].keys())
            self.assertEqual(len(inventory["observations"]["columns"]), width)
            self.assertIn("err_mps", inventory["units"])

    def test_original_diagnostics(self):
        full = self.full["packet"]["diagnostics"]
        reduced = self.reduced["packet"]["diagnostics"]
        self.assertEqual(set(reduced), {"results"})
        self.assertEqual(set(reduced["results"]), set(obs.measure.METHODS))
        self.assertEqual(full["activity"], dict(rv_SVal_r_by_group=-0.00624,
                                                early_r_first_100=-0.03131, early_r_last_67=0.09092,
                                                SVal_group_range=[0.070033, 0.151]))
        self.assertIn("Ca II", self.full["packet"]["inventory"]["units"]["SVal"])
        for method, r in zip(obs.measure.METHODS, (-0.00624, -0.01012, -0.05430, -0.05161)):
            expected = full["results"][method].copy()
            self.assertEqual(expected.pop("early_residual_SVal_r"), r)
            self.assertEqual(reduced["results"][method], expected)

    def test_forecasts_from_csv_only(self):
        early = np.loadtxt(io.StringIO(self.original), delimiter=",", skiprows=1)
        schedule = list(csv.DictReader(io.StringIO(self.schedule)))
        dates = np.array([float(row["time_days"]) for row in schedule])
        ids = [row["id"] for row in schedule]
        with patch.object(Path, "open", side_effect=AssertionError("Unexpected file read")):
            for method in obs.measure.METHODS:
                result = obs.predictions({**self.reduced, "packet": None}, method)
                self.assertEqual(result, obs.predictions(self.full, method))
                self.assertEqual(set(result), {"csv", "checks"})
                rows = list(csv.DictReader(io.StringIO(result["csv"])))
                self.assertTrue(result["csv"].startswith("id,rv_mps\n"))
                self.assertEqual([row["id"] for row in rows], ids)
                self.assertTrue(all(math.isfinite(float(row["rv_mps"])) for row in rows))
                forecast, period = obs.measure.fit(early, method)
                self.assertEqual([row["rv_mps"] for row in rows], [f"{x:.10f}" for x in forecast(dates)])
                self.assertEqual(result["checks"], dict(method=method, rows=135, groups=56,
                    all_finite=True, unique_ids=True, matches_schedule=True,
                    refit_period_days=round(period, 6) if period else None))
                json.dumps(result, allow_nan=False)

    def test_reject_bad_inputs(self):
        self.assertRaises(ValueError, obs.predictions, self.reduced, "unknown")
        for plan in ("a,3000\na,3001", "a,nan", "a,2519.9", ",3000"):
            data = {**self.reduced, "schedule": "id,time_days\n" + plan}
            self.assertRaises(ValueError, obs.predictions, data, "constant")


if __name__ == "__main__":
    unittest.main()

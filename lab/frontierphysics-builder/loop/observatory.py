"""Construct a public evidence packet and forecast from the released CSVs only."""
import csv
import io
import sys
from pathlib import Path

import numpy as np

V1 = Path(__file__).resolve().parents[1] / "v1"
sys.path.insert(0, str(V1))
try:
    import measure
finally:
    sys.path.pop(0)

PUBLIC = V1 / "runs" / "001" / "public"
OBS = ["time_days", "rv_mps", "err_mps"]
SCHEDULE = ["id", "time_days"]
PROTOCOL = (
    "Both files use the same relative time origin. Group exposures by floor(time_days). "
    "Fit velocities at the original times by least squares with equal weight per group, "
    "shared equally among exposures. All models include an intercept. Drift adds a linear "
    "trend, sine adds one sinusoid, and drift_sine adds both. For each fit, minimize training "
    "squared error over periods of 2 to 200 days on a uniform frequency grid with spacing "
    "at most 1/(8 x training span), then refine locally. "
    "Fold A fits groups 1-100 and evaluates 101-134. Fold B fits 1-134 and evaluates 135-167. "
    "RMSE in m/s is the square root of the mean of within-group mean squared errors. "
    "The pooled value covers all 67 validation groups. Refit on groups 1-167 for prediction "
    "at the scheduled times."
)


def _csv(header, rows):
    stream = io.StringIO()
    writer = csv.writer(stream, lineterminator="\n")
    writer.writerow(header)
    writer.writerows(rows)
    return stream.getvalue()


def _parse(observations, schedule):
    reader = csv.reader(io.StringIO(observations))
    columns = next(reader, [])
    if columns not in (OBS, OBS + ["SVal"]):
        raise ValueError("Unexpected observation columns")
    early = np.asarray(list(reader), dtype=float)
    if early.ndim != 2 or early.shape[1] != len(columns) or not np.isfinite(early).all():
        raise ValueError("Invalid observations")
    plan = csv.reader(io.StringIO(schedule))
    if next(plan, []) != SCHEDULE:
        raise ValueError("Unexpected schedule columns")
    ids, dates = zip(*plan, strict=True)
    dates = np.asarray(dates, dtype=float)
    if not all(i.strip() for i in ids) or len(ids) != len(set(ids)):
        raise ValueError("Schedule requires distinct, nonempty IDs")
    if not np.isfinite(dates).all() or np.floor(dates.min()) <= np.floor(early[:, 0].max()):
        raise ValueError("Schedule must contain finite dates in later groups")
    return early, ids, dates


def _summary(columns, times):
    return dict(columns=list(columns), rows=len(times), groups=len(np.unique(np.floor(times))),
                time_range_days=[float(times.min()), float(times.max())])


def _diagnostics(early):
    # The original quantify() requires four columns and computes correlations unconditionally.
    if early.shape[1] == 4:
        full = measure.quantify(early)
        return {"results": full["results"], "activity": full["activity"]}

    groups = measure.group_ids(early[:, 0])
    if groups.max() + 1 != measure.VALIDATION[-1][1]:
        raise ValueError("Unexpected number of development groups")
    results = {}
    for method in measure.METHODS:
        table = {}
        errors = []
        for label, (start, stop) in zip(("A", "B"), measure.VALIDATION, strict=True):
            predict, period = measure.fit(early[groups < start], method)
            valid = early[(groups >= start) & (groups < stop)]
            err = predict(valid[:, 0]) - valid[:, 1]
            errors.extend(measure.group_means(valid[:, 0], err ** 2))
            table[label] = dict(train_groups=start, valid_groups=stop - start,
                                train_period_days=round(period, 6) if period else None,
                                group_rmse_mps=round(measure.rmse(valid[:, 0], err), 5))
        table["pooled_rmse_mps"] = round(float(np.sqrt(np.mean(errors))), 5)
        _, period = measure.fit(early, method)
        table["early_refit_period_days"] = round(period, 6) if period else None
        results[method] = table
    return {"results": results}


def release(has_activity: bool) -> dict:
    """Only packet is intended for a model. The two CSV strings are for local computation."""
    if type(has_activity) is not bool:
        raise TypeError("Expected a boolean")
    columns = OBS + (["SVal"] if has_activity else [])
    with (PUBLIC / "observations.csv").open(encoding="utf-8", newline="") as source:
        # Project text fields before any numeric parsing, grouping or fitting.
        observations = _csv(columns, ([row[c] for c in columns] for row in csv.DictReader(source)))
    schedule = (PUBLIC / "schedule.csv").read_text(encoding="utf-8")
    early, _, dates = _parse(observations, schedule)
    units = dict(time_days="relative days", rv_mps="radial velocity in m/s",
                 err_mps="quoted velocity error in m/s", id="exposure identifier")
    protocol = PROTOCOL
    if has_activity:
        units["SVal"] = "dimensionless contemporaneous Ca II stellar activity index"
        protocol += (
            " Pearson r compares group means of SVal with velocities or full-development "
            "refit residuals (observed minus fitted). Correlations are descriptive."
        )
    inventory = dict(source="California Legacy Survey I, Table 6. One star, one instrument.",
                     observations=_summary(columns, early[:, 0]),
                     schedule=_summary(SCHEDULE, dates), units=units)
    packet = dict(inventory=inventory, protocol=protocol, diagnostics=_diagnostics(early))
    return dict(observations=observations, schedule=schedule, packet=packet)


def predictions(released, method) -> dict:
    """Fit the selected model from the supplied CSVs, ignoring the packet's summaries."""
    if method not in measure.METHODS:
        raise ValueError("Unknown method")
    early, ids, dates = _parse(released["observations"], released["schedule"])
    predict, period = measure.fit(early, method)
    values = predict(dates)
    table = _csv(["id", "rv_mps"], zip(ids, (f"{x:.10f}" for x in values), strict=True))
    # Check what a recipient reads, including the exact ID sequence and rounded values.
    rows = list(csv.DictReader(io.StringIO(table)))
    output_ids = tuple(row["id"] for row in rows)
    finite = bool(np.isfinite([float(row["rv_mps"]) for row in rows]).all())
    if output_ids != ids or not finite:
        raise ValueError("Prediction table does not match the schedule or has nonfinite values")
    checks = dict(method=method, rows=len(rows), groups=len(np.unique(np.floor(dates))),
                  all_finite=finite, unique_ids=len(set(output_ids)) == len(rows),
                  matches_schedule=output_ids == ids,
                  refit_period_days=round(period, 6) if period else None)
    return dict(csv=table, checks=checks)

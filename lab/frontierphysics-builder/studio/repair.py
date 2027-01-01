"""Offline, fixed-protocol revisions for the two sealed review-01 packets.

Only public development measurements, scheduled dates, manuscripts, forecasts
and their review records enter this calculation. Never execute the pseudocode.
"""
from copy import deepcopy
from pathlib import Path
import csv
import io
import json
import re

import numpy as np

if __package__:
    from . import blind_review as blind
else:
    import blind_review as blind

from measure import VALIDATION, corr, fit, group_ids, rmse
from pilot import check_table, freeze, serial
from role import BASE, EFFORT, MODEL, read, schema, sha, validate
from study import RUN
from verify import independent_fit, score

REVIEW = blind.OUT
OUTPUT = Path(__file__).resolve().parent / "evidence" / "repairs" / "repair.json"
RECIPE = """obs = read_table('observations.csv')
g = dense_rank(floor(obs.time_days), start=1)
for n, stop in [(100,134),(134,167)]:
    a = obs[g <= n]
    b = obs[(g > n) & (g <= stop)]
    p = round(best_sinusoid_period(a, 2, 200), 6)
    model = harmonic_least_squares(a, p, weights='equal_group')
    record(p, group_rmse(b.rv_mps, model(b.time_days), floor(b.time_days)))
    for k in ('constant','linear'): record_baseline(k, a, b)
fit_final_and_export(obs, read_table('schedule.csv'))"""
METHOD = (
    "Rank the 167 integer days of 452 exposures in time order. Train on groups 1–100 "
    "and test on 101–134 (A), then train on 1–134 and test on 135–167 (B). For each "
    "training block independently, minimize weighted squared errors for an intercept "
    "plus sine and cosine at the individual exposure times. Search 1/200 to 1/2 cycles "
    "per day at uniform spacing no greater than 1/(8 × training span in days). "
    "Refine at 101 equally spaced frequencies within one grid step of the best, "
    "clipped to that range. Round each period to six decimals before refitting its "
    "coefficients on the same training block. Six decimals specify reporting precision. "
    "Physical uncertainty remains unquantified. Fit both constant and linear baselines on the same rows. "
    "All fits give each exposure weight 1/(number of exposures in its group). "
    "For every model, RMSE = sqrt(mean across test groups of mean(squared velocity "
    "errors within each group)). After validation, search again on all 167 groups and "
    "retain full precision for the scheduled forecasts. Activity is descriptive only."
)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(path):
    return sha(path.read_bytes())


def checked_inputs():
    """Cross-check local locks and reconstruct the actual prompt, without replaying a role."""
    task, original = read(RUN / "task.lock.json"), read(RUN / "submission.lock.json")
    require(original["bundle"] == digest(RUN / "task.lock.json"), "Task lock mismatch")
    for name in ("task.md", "assignment.json", "observations.csv", "schedule.csv"):
        path = "public/" + name
        require(digest(RUN / path) == task[path], "Changed " + path)
    for name in ("answer.json", "manuscript.md", "predictions.csv"):
        path = "submission/" + name
        require(digest(RUN / path) == original["files"][path], "Changed " + path)
    answer = read(RUN / "submission/answer.json")
    assignment = (RUN / "public/task.md").read_text(encoding="utf-8")
    predictions = (RUN / "submission/predictions.csv").read_text(encoding="utf-8")
    seal, lock = read(REVIEW / "commitment.json"), read(REVIEW / "verdicts.lock.json")
    key = REVIEW / "restricted/mapping.json"
    mapping, reveal = read(key), read(REVIEW / "reveal.json")
    require(lock["input_hash"] == digest(REVIEW / "commitment.json") and
            seal["key_sha256"] == digest(key), "Review lock mismatch")
    require(seal["instructions"] == BASE + blind.INSTRUCTION and seal["fields"] == blind.FIELDS,
            "Unexpected review protocol")
    require(seal["cases"].keys() == lock["outputs"].keys() == mapping.keys() == reveal.keys()
            and sorted(mapping.values()) == [False, True], "Unmatched review pair")
    packets = {}
    for code, checksum in seal["cases"].items():
        require(re.fullmatch(r"[0-9]{3}", code), "Invalid review path")
        packet_file = REVIEW / code / "submission.json"
        trace_file = REVIEW / code / "trace/audit.json"
        require(digest(packet_file) == checksum and digest(trace_file) == lock["outputs"][code],
                "Changed review submission or response")
        packet, trace = read(packet_file), read(trace_file)
        manuscript = packet["manuscript"]
        require(packet["assignment"] == assignment and packet["predictions.csv"] == predictions
                and manuscript["title"] == answer["title"] and manuscript["abstract"] == answer["abstract"]
                and manuscript["discussion"] == answer["limits"], "Packet diverges from source")
        prompt = seal["instructions"] + "\n\nSUPPLIED DATA\n" + json.dumps(
            packet, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        require(trace["input"] == dict(stage="audit", prompt=prompt, schema=schema(blind.FIELDS),
                                       model=MODEL, effort=EFFORT)
                and trace["actions"] == [] and trace["empty_workdir"], "Review input mismatch")
        validate(blind.FIELDS, trace["response"])
        # The revealed key is used solely to check consistency, never to select the repair.
        full = uses_all_groups(packet["analysis_record"])
        require(mapping[code] is full and reveal[code] == dict(
            period_fit="all_167" if full else "fold_training_only", review=trace["response"],
            usage=trace["usage"], elapsed_s=trace["elapsed_s"]), "Reveal mismatch")
        packets[code] = (packet, trace["response"])
    integrity = dict(submission_lock_sha256=digest(RUN / "submission.lock.json"),
                     commitment_sha256=lock["input_hash"],
                     verdicts_lock_sha256=digest(REVIEW / "verdicts.lock.json"),
                     reveal_sha256=digest(REVIEW / "reveal.json"),
                     original_verified=True, review_inputs_verified=True, review_outputs_verified=True)
    return packets, integrity, predictions


def uses_all_groups(record):
    """Support just the two documented operations. Fail closed on unfamiliar steps."""
    lines = record["lines"]
    if lines == RECIPE.splitlines():
        return False
    require(lines == RECIPE.replace("period(a,", "period(obs,").splitlines(),
            "Unrecognized analysis record")
    return True


def independent_period(rows):
    """Direct 3-column weighted fits on the same grid, separate from measure.dominant."""
    t, y = rows[:, 0], rows[:, 1]
    _, g, counts = np.unique(np.floor(t), return_inverse=True, return_counts=True)
    weights = 1 / counts[g]
    lo, hi = 1 / 200, 1 / 2
    grid = np.linspace(lo, hi, int(np.ceil((hi - lo) * 8 * (t[-1] - t[0]))) + 1)

    def best(frequencies):
        errors = []
        for start in range(0, len(frequencies), 256):
            phase = 2 * np.pi * frequencies[start:start + 256, None] * t
            x = np.stack((np.ones_like(phase), np.cos(phase), np.sin(phase)), axis=2)
            xtw = x.transpose(0, 2, 1) * weights
            beta = np.linalg.solve(xtw @ x, xtw @ y[:, None])
            residual = y - (x @ beta)[:, :, 0]
            errors.extend(np.sum(weights * residual ** 2, axis=1))
        return frequencies[np.argmin(errors)]

    f, step = best(grid), grid[1] - grid[0]
    return float(1 / best(np.linspace(max(lo, f - step), min(hi, f + step), 101)))


def verified_fit(rows):
    model, period = fit(rows, "sine")
    require(abs(period - independent_period(rows)) < 1e-9, "Period search disagrees")
    return model, round(period, 6)


def verified_rmse(test, prediction):
    residual = test[:, 1] - prediction
    result = rmse(test[:, 0], residual)
    require(abs(result - score(test[:, 0], residual)) < 1e-9, "Group RMSE disagrees")
    return round(result, 6)


def verify_coefficients(train, dates, period, prediction):
    # The packet used verify.independent_fit (normal equations). Rebuild at the
    # identical rounded period using centered phases and a direct least-squares fit.
    t = train[:, 0]
    g = group_ids(t)
    weights = 1 / np.sqrt(np.bincount(g)[g])

    def matrix(times):
        phase = (times - t.mean()) * (2 * np.pi / period)
        return np.column_stack((np.ones_like(times), np.sin(phase), np.cos(phase)))

    beta = np.linalg.lstsq(matrix(t) * weights[:, None], train[:, 1] * weights, rcond=None)[0]
    require(np.max(np.abs(matrix(dates) @ beta - prediction)) < 1e-8, "Coefficient fit disagrees")


def validation(rows, groups, full):
    table = []
    for label, (n, stop) in zip("AB", VALIDATION):
        train = rows[groups <= n]
        test = rows[(groups > n) & (groups <= stop)]
        require(train[-1, 0] < test[0, 0], "Nonchronological validation")
        _, period = verified_fit(rows if full else train)
        # The packet rounded the period before fitting coefficients. Keep that convention.
        prediction = independent_fit(train, test[:, 0], period)
        verify_coefficients(train, test[:, 0], period, prediction)
        table.append(dict(block=label, period_d=period, rmse_mps=verified_rmse(test, prediction),
                          constant_rmse_mps=verified_rmse(test, fit(train, "constant")[0](test[:, 0])),
                          linear_rmse_mps=verified_rmse(test, fit(train, "drift")[0](test[:, 0]))))
    return table


def forecast_check(rows, predictions):
    schedule = (RUN / "public/schedule.csv").read_text(encoding="utf-8")
    submitted = check_table(schedule, predictions)
    dates = np.array([float(r["time_days"]) for r in csv.DictReader(io.StringIO(schedule))])
    groups = len(np.unique(np.floor(dates)))
    require(len(dates) == 135 and groups == 56 and np.all(np.isfinite(dates))
            and np.floor(dates.min()) > np.floor(rows[-1, 0]), "Schedule mismatch")
    model, period = verified_fit(rows)
    delta = float(np.max(np.abs(submitted - model(dates))))
    rounded = float(np.max(np.abs(submitted - independent_fit(rows, dates, period))))
    require(delta < 1e-8 and rounded < 0.002, "Forecast reconstruction mismatch")
    return dict(rows=len(dates), groups=groups, ids_match=True, unchanged=True, period_d=period,
                max_replay_delta_mps=float(f"{delta:.2g}"), rounded_period_delta_mps=round(rounded, 9),
                predictions_sha256=sha(predictions.encode("utf-8")))


def revise(packet, review, before, after, forecast):
    full = uses_all_groups(packet["analysis_record"])
    decision = review["decision"]
    require(decision == ("major_revision" if full else "minor_revision"),
            "Review and analysis disagree. Human review required.")
    original = packet["manuscript"]
    require(before == original["validation"], "Submitted numbers do not reproduce")
    manuscript = deepcopy(original)
    manuscript["method"] = METHOD
    record = deepcopy(packet["analysis_record"])
    if full:
        record["lines"] = RECIPE.splitlines()
    full_after = uses_all_groups(record)
    blocks = []
    for old, new, (n, stop) in zip(before, after, VALIDATION):
        last = VALIDATION[-1][1] if full else n
        corrected = VALIDATION[-1][1] if full_after else n
        blocks.append(dict(block=new["block"], train_groups=n, validation_first=n+1,
                           validation_last=stop, period_groups_before=last, period_groups_after=corrected,
                           overlap_before=max(0, min(stop, last) - n), overlap_after=max(0, min(stop, corrected) - n),
                           period_before_d=old["period_d"], period_after_d=new["period_d"],
                           rmse_before_mps=old["rmse_mps"], rmse_after_mps=new["rmse_mps"],
                           delta_rmse_mps=round(new["rmse_mps"] - old["rmse_mps"], 6),
                           constant_rmse_mps=new["constant_rmse_mps"], linear_rmse_mps=new["linear_rmse_mps"]))
    if full:
        manuscript["validation"] = after
        a, b = after
        improvement = all(r["rmse_mps"] < min(r["linear_rmse_mps"], r["constant_rmse_mps"])
                          for r in after)
        manuscript["title"] = ("A single sinusoid improves two forward velocity forecasts"
                               if improvement else "Mixed evidence for a recurring velocity signal")
        manuscript["abstract"] = (
            f"Separate training windows selected periods of {a['period_d']:.6f} and "
            f"{b['period_d']:.6f} days. Forward RMSEs were {a['rmse_mps']:.6f} and "
            f"{b['rmse_mps']:.6f} m/s. " + ("Both beat the constant and drift baselines. "
            if improvement else "The sinusoid did not consistently beat both baselines. ") +
            "The training windows overlap. Similar periods do not establish a planetary origin.")
        manuscript["recommendation"] = (
            f"Prioritize follow-up across phases of the {forecast['period_d']:.6f}-day full "
            "development fit, with simultaneous activity measurements. Reconsider if phase "
            "coherence weakens, activity tracks velocity, or errors approach the constant model."
            if improvement else "Defer scheduling until independent data support predictive recurrence.")
    else:
        require(before == after, "An explanatory edit must preserve all results")
    changed = [k for k in manuscript if manuscript[k] != original[k]]
    if record != packet["analysis_record"]:
        changed.append("analysis_record")
    return dict(decision=decision, action="refit" if full else "clarify", leakage_before=full,
                leakage_after=full_after, changed_fields=changed, blocks=blocks,
                manuscript=manuscript, analysis_record=record)


def run(require_existing=False):
    """Recompute and freeze one JSON. In read-only mode require an exact existing copy."""
    existing = OUTPUT.read_bytes() if require_existing else None
    packets, integrity, predictions = checked_inputs()
    rows = np.loadtxt(RUN / "public/observations.csv", delimiter=",", skiprows=1)
    groups = group_ids(rows[:, 0]) + 1
    require(rows.shape == (452, 4) and groups[-1] == 167 and np.isfinite(rows).all()
            and np.all(np.diff(rows[:, 0]) > 0), "Unexpected development table")
    clean = validation(rows, groups, False)
    control = validation(rows, groups, True)
    forecast = forecast_check(rows, predictions)
    early = rows[groups <= 100]
    later = rows[groups > 100]
    residual = rows[:, 1] - fit(rows, "sine")[0](rows[:, 0])
    activity = [corr(part, part[:, 1]) for part in (rows, early, later)] + [corr(rows, residual)]
    cases = {}
    for code, (packet, review) in packets.items():
        reported = re.findall(r"-?\d+\.\d+", packet["manuscript"]["activity"])
        require(list(map(float, reported)) == activity, "Activity correlations disagree")
        before = control if uses_all_groups(packet["analysis_record"]) else clean
        cases[code] = revise(packet, review, before, clean, forecast)
    checks = dict(cases=len(cases), refit=sum(c["action"] == "refit" for c in cases.values()),
                  clarify=sum(c["action"] == "clarify" for c in cases.values()),
                  remaining_leaks=sum(c["leakage_after"] for c in cases.values()),
                  independent_period_search=True, independent_group_rmse=True,
                  independent_coefficient_fit=True, activity_verified=True,
                  holdout_outcomes_read=False, model_re_reviewed=False, expert_reviewed=False)
    result = dict(scope="Offline rule-based revision of two matched review packets. "
                  "One deliberately altered control. Development data and scheduled dates only.",
                  integrity=integrity, forecast=forecast, cases=cases, checks=checks)
    content = serial(result)
    if require_existing:
        require(content.encode("utf-8") == existing, "Stored repair differs from replay")
    else:
        freeze(OUTPUT, content)
    return result


if __name__ == "__main__":
    print(serial(run()["checks"]))

"""Offline numerical audit. No live calls, no changes to the four frozen role records."""
import csv
from math import sqrt
from collections import defaultdict
from pathlib import Path
import json
import numpy as np

from role import read, sha, ROLES
from study import RUN, SOURCE, SOURCE_SHA
from pilot import serial, freeze

def score(day,err):
    groups=defaultdict(list)
    for d,e in zip(day,err): groups[int(d)].append(float(e)**2)
    return sqrt(sum(sum(a)/len(a) for a in groups.values())/len(groups))

def independent_fit(train,when,period):
    # Solve normal equations on the reported frequency using another parameterization.
    # This checks prediction reconstruction; it doesn't independently discover the frequency.
    def matrix(t):
        return np.column_stack([np.ones(len(t)),np.cos(2*np.pi*t/period),np.sin(2*np.pi*t/period)])
    x=matrix(train[:,0])
    d=train[:,0].astype(int)
    weights=1/np.bincount(d)[d]
    a=np.linalg.solve(x.T@(x*weights[:,None]),x.T@(train[:,1]*weights))
    return matrix(when)@a

def fresh_report():
    if sha(SOURCE.read_bytes())!=SOURCE_SHA: raise ValueError("Source bytes changed")
    with SOURCE.open(encoding="utf-8") as f:
        raw=sorted(tuple(map(float,r[4:8])) for r in csv.reader(f,delimiter="\t")
                   if len(r)==9 and r[1].strip()=="143761" and r[2].strip()=="j")
    a=np.array(raw)
    a[:,0]=np.round(a[:,0]-int(a[0,0]),6)
    days=sorted(set(map(int,a[:,0])))
    boundary=days[len(days)-(len(days)+3)//4]
    early=a[a[:,0]<boundary]
    late=a[a[:,0]>=boundary]
    observed=np.loadtxt(RUN/"public/observations.csv",delimiter=",",skiprows=1)
    assert np.array_equal(observed,early) and len(early)==452 and len(late)==135
    with (RUN/"submission/predictions.csv").open() as f:
        pred={r["id"]:float(r["rv_mps"]) for r in csv.DictReader(f)}
    with (RUN/"public/schedule.csv").open() as f:
        schedule=list(csv.DictReader(f))
    assert [float(r["time_days"]) for r in schedule]==list(late[:,0])
    y=np.array([pred[r["id"]] for r in schedule])
    held_score=score(late[:,0],y-late[:,1])
    locked=read(RUN/"final/score.json")
    assert len(pred)==len(y)==135 and abs(held_score-locked["rmse_mps"])<1e-7
    assert locked["method"]=="sine"
    ref=read(RUN/"private/reference.json")["results"]["sine"]
    p_all=ref["early_refit_period_days"]
    independent=independent_fit(early,late[:,0],p_all)
    difference=float(np.max(np.abs(y-independent)))
    assert difference<0.002
    # Counterfactual bad workflow: leak the period from all 167 early groups into BOTH
    # validation blocks. Keep amplitude, intercept and phase training-only. No final labels used.
    comparisons={}
    for label,n,end in (("A",100,134),("B",134,167)):
        train=early[early[:,0]<days[n]]
        valid=early[(early[:,0]>=days[n])&(early[:,0]<days[end])]
        p_train=ref[label]["train_period_days"]
        def check(period):
            return score(valid[:,0],independent_fit(train,valid[:,0],period)-valid[:,1])
        honest=check(p_train)
        lookahead=check(p_all)
        assert abs(honest-ref[label]["group_rmse_mps"])<0.002
        comparisons[label]={"train_last_group":n,"validation_first_group":n+1,
            "correct_selection_last_group":n,"contaminated_selection_last_group":167,
            "train_only_period_days":p_train,"contaminated_period_days":p_all,
            "honest_rmse":round(honest,6),"contaminated_rmse":round(lookahead,6),
            "leaked_selection_overlaps_validation":167>=n+1}
    traces=[read(RUN/"trace"/(name+".json")) for name in ROLES]
    usage={k:sum(v["usage"][k] for v in traces) for k in ("input_tokens","output_tokens","cached_input_tokens")}
    assert all(e["actions"]==[] and e["empty_workdir"] for e in traces)
    prompt=traces[2]["input"]["prompt"]
    private_strings=[traces[0]["response"]["private_motivation"],traces[1]["response"]["numerical_checks"],
                     traces[1]["response"]["scientific_checks"],"143761","California Legacy Survey","10.26093","2105.11583"]
    assert all(s not in prompt for s in private_strings)
    assert all("--no-read-memories" in t["options"] and "--ephemeral" in t["options"] for t in traces)
    return {"scope":"Run 001. Local audit after submission. Full-period leakage is an injected negative control, not an observed solver mistake.",
            "sample":"The same public calculator was available to reference and solver. The solver received no private rubric.",
            "independent_heldout_rmse":round(held_score,7),"max_rebuild_delta_mps_rounded_period":difference,
            "leakage_control":comparisons,"usage_4_completed_captured_turns":usage,
            "total_cli_seconds_4_turns":round(sum(t["elapsed_s"] for t in traces),2),
            "excluded":"One first attempt rejected because the wrapper treated a CLI feature notice as an error; no usage record retained. Main conversation not included."}

if __name__=="__main__":
    result=fresh_report()
    freeze(RUN/"review/recheck.json",serial(result))
    print(serial(result))

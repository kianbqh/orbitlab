"""Fixed workflow, with live calls opt-in and offline replay by default."""
import argparse, csv, io, json, math, re
from pathlib import Path
import numpy as np
from role import HERE, ROLES, sha, read
from study import split, RUN, SOURCE_SHA, PAPER, CATALOG
from workflow import prepare, reference, solve, audit
from measure import fit, group_ids, quantify, rmse, METHODS

def serial(v):
    return json.dumps(v,ensure_ascii=False,indent=2,allow_nan=False,sort_keys=True)+"\n"

def freeze(file,text):
    b=text.encode("utf-8")
    if file.exists():
        if file.read_bytes()!=b: raise ValueError("Artifact changed: "+str(file))
    else:
        file.parent.mkdir(exist_ok=True,parents=True)
        with file.open("xb") as stream: stream.write(b)
    return sha(b)

def make_csv(header,rows):
    s=io.StringIO()
    w=csv.writer(s,lineterminator="\n")
    w.writerow(header.split())
    w.writerows(rows)
    return s.getvalue()

def task_text(p):
    a=p["assignment"]
    return (f"# {a['title']}\n\n{a['question']}\n\n## Evidence\n\n{a['evidence']}\n\n"
            f"## Materials and scoring\n\n{p['variables']} {p['facts']['units']} {p['details']} "
            f"{p['facts']['limitations']}\n\n## Submission\n\n{a['deliverables']}\n\n"
            "Submit predictions.csv (id,rv_mps) and a short scientific report. "
            "Observations and schedule use the same relative time origin.\n")

def check_table(schedule,estimates):
    ids=[r["id"] for r in csv.DictReader(io.StringIO(schedule))]
    vals={}
    for r in csv.DictReader(io.StringIO(estimates)):
        if set(r)!={"id","rv_mps"} or r["id"] in vals: raise ValueError("Bad prediction row")
        v=float(r["rv_mps"])
        if not math.isfinite(v): raise ValueError("Non-finite prediction")
        vals[r["id"]]=v
    if len(ids)!=len(set(ids)) or set(ids)!=set(vals): raise ValueError("ID coverage")
    return np.array([vals[i] for i in ids])

def run(runpath,live=False,through="audit",evaluate=False):
    early,future=split()
    dates=future[:,0].copy()
    del future
    def keep(rel,text):
        return freeze(runpath/rel,text)
    p,reason=prepare(runpath,early,dates,live)
    guide=reference(runpath,p,reason,early,live)
    if guide["status"]!="ready":
        return {"route":"return_to_designer","reason":guide["reason"]}
    ids=[f"obs_{i+1:03d}" for i in range(len(dates))]
    schedule=make_csv("id time_days",zip(ids,dates))
    obs=make_csv("time_days rv_mps err_mps SVal",early)
    # Always round trip through the solver's public table.
    released=np.loadtxt(io.StringIO(obs),delimiter=",",skiprows=1)
    if not np.array_equal(released,early): raise ValueError("Public observations changed")
    bundle={
      "public/task.md":task_text(p),"public/assignment.json":serial(p),
      "public/observations.csv":obs,"public/schedule.csv":schedule,
      "private/rubric.json":serial(guide),"private/reference.json":serial(quantify(early))}
    hashes={name:keep(name,txt) for name,txt in bundle.items()}
    marker=keep("task.lock.json",serial(hashes))
    if through=="reference": return {"frozen":marker}
    answer=solve(runpath,read(runpath/"public/assignment.json"),released,live)
    pred,period=fit(released,answer["method"])
    table=make_csv("id rv_mps",zip(ids,[f"{v:.10f}" for v in pred(dates)]))
    submitted=check_table(schedule,table)
    text="# "+answer["title"]+"\n\n"+"\n\n".join("## "+k.title()+"\n\n"+answer[k] for k in ("abstract","methods","results","limits","decision"))+"\n"
    files={"submission/manuscript.md":text,"submission/answer.json":serial(answer),
           "submission/predictions.csv":table}
    sealed={n:keep(n,v) for n,v in files.items()}
    commit=keep("submission.lock.json",serial({"files":sealed,"bundle":marker}))
    checks={"method":answer["method"],"forecast_count":len(submitted),"unique_ids":len(ids),
            "time_groups":len(set(dates.astype(int))),"all_finite":True,
            "same_id_set_as_schedule":True,"refit_period_days":None if period is None else round(period,6),
            "forecasts":"Created by the local routine selected in the submission from early measurements and future dates only. No withheld outcome scores."}
    keep("submission/checks.json",serial(checks))
    if through=="solver": return {"frozen":commit,"checks":checks,"submission":answer}
    verdict=audit(runpath,p,guide,answer,quantify(early),checks,live)
    lock=keep("audit/verdict.json",serial(verdict))
    if not evaluate: return verdict
    if verdict["route"]!="accept_for_expert_review":
        raise ValueError("Review first. No holdout disclosure.")
    if live: raise ValueError("Evaluate separately from live work")
    return final_check(runpath,early,dates,submitted,commit,lock,answer["method"])

def final_check(runpath,early,dates,submitted,commit,lock,method):
    # This is the only calculation permitted to use the final velocity column.
    _,late=split()
    if not np.array_equal(dates,late[:,0]): raise ValueError("Schedule changed")
    truth=late[:,1]
    def score(v):
        # Independent scalar check against vectorized fixture
        groups={}
        for ti,x,y in zip(dates,v,truth):
            groups.setdefault(int(ti),[]).append((float(x)-float(y))**2)
        scalar=math.sqrt(sum(sum(e)/len(e) for e in groups.values())/len(groups))
        if not math.isclose(scalar,rmse(dates,v-truth),rel_tol=1e-11): raise ValueError("Score mismatch")
        return round(scalar,7)
    out={"method":method,"submission_lock":commit,"audit_lock":lock,"rows":len(late),
         "groups":len(set(dates.astype(int))),"rmse_mps":score(submitted),
         "training_mean_rmse_mps":score(fit(early,"constant")[0](dates)),
         "training_drift_rmse_mps":score(fit(early,"drift")[0](dates)),
         "source_sha256":SOURCE_SHA,"paper":PAPER,"catalog":CATALOG}
    freeze(runpath/"final/score.json",serial(out))
    return out

if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--run",default="001",help="new run ID for a new set of calls")
    ap.add_argument("--live",action="store_true",help="spend ChatGPT plan usage on missing stages")
    ap.add_argument("--through",choices=("reference","solver","audit"),default="audit")
    ap.add_argument("--evaluate",action="store_true",help="offline only, with locked submission and audit")
    opt=ap.parse_args()
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,40}",opt.run): ap.error("Invalid ID")
    if opt.evaluate and (opt.live or opt.through!="audit"): ap.error("Use --evaluate alone")
    print(serial(run(HERE/"runs"/opt.run,opt.live,opt.through,opt.evaluate)))

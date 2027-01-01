"""Assemble the offline studio from frozen evidence. No network or model access."""
import argparse
import base64
import io
import json
import os
from pathlib import Path
import re
import sys
import zipfile
os.environ["OPENBLAS_NUM_THREADS"] = "1"
sys.dont_write_bytecode = True
from blind_review import OUT as FIRST, RUN, read, sha
from review_ablation import OUT as SECOND
from study import split, SOURCE_SHA
from measure import fit, rmse
import numpy as np

HERE = Path(__file__).resolve().parent
UI = HERE / "ui"
OUTPUT = HERE.parents[2]/"output"
PAGE = OUTPUT/"FrontierPhysics-Studio.html"
PDF = OUTPUT/"pdf/FrontierPhysics-Pilot-001.pdf"
EVIDENCE = OUTPUT/"FrontierPhysics-Evidence.zip"
SCRIPTS = ["base", "charts", "flow", "details", "reviews", "archive", "runner",
           "circuit", "loop", "loop_live", "app"]
STYLES = ["theme", "flow", "views", "responsive", "circuit", "loop"]

def check(condition, message):
    if not condition:
        raise ValueError(message)

def read_text(p):
    return p.read_bytes().decode("utf-8")

def digest(p):
    return sha(p.read_bytes())

def to_json(data):
    return json.dumps(data, ensure_ascii=False, separators=(",",":"), allow_nan=False)

def b64(b):
    return base64.b64encode(b).decode("ascii")

def evidence_data(*, public=False):
    """A strict allow-list, no .bridge, secrets, local paths or hidden outcome table."""
    files = {}
    def put(path, name):
        text = read_text(path)
        check(not re.search(r"(?:[A-Z]:[\\/]+(?:Users|CodexData|AIBuildAI)[\\/]+|sk-[\w-]{30,}|@ucsd\.edu|Bearer [\w-]{30,})", text, re.I), "Unexpected local or credential data")
        check(name not in files, "Duplicate archive path")
        files[name] = {"text":text,"bytes":len(text.encode()), "hash": digest(path)}
    def add(name):
        put(RUN/name, name)
    for lock in ("task.lock.json","submission.lock.json"):
        add(lock)
        content = read(RUN/lock)
        for name, value in content.get("files",content).items():
            check(not Path(name).is_absolute() and ".." not in Path(name).parts and digest(RUN/name)==value, "File failed lock: "+name)
            add(name)
    check(digest(RUN/"task.lock.json")==read(RUN/"submission.lock.json")["bundle"], "Task lock mismatch")
    score = read(RUN/"final/score.json")
    check(score["audit_lock"]==digest(RUN/"audit/verdict.json") and score["submission_lock"]==digest(RUN/"submission.lock.json"),"Scoring locks")
    for name in ("audit/verdict.json","submission/checks.json","review/recheck.json","final/score.json"):
        add(name)
    for role in ("designer","reference","solver","audit"):
        add("trace/"+role+".json")
    for phase,path in enumerate((FIRST,SECOND),start=1):
        proto = read(path/"commitment.json")
        lock = read(path/"verdicts.lock.json")
        reveal = read(path/"reveal.json")
        check(digest(path/"commitment.json")==lock["input_hash"], "Review input lock")
        check(digest(FIRST/"restricted/mapping.json")==proto["key_sha256"], "Review key changed")
        for key,value in proto["cases"].items():
            d = path/key
            check(digest(d/"submission.json")==value and digest(d/"trace/audit.json")==lock["outputs"][key], "Review lock "+key)
            submitted = read(d/"submission.json")
            role = read(d/"trace/audit.json")
            check(role["input"]["prompt"]==proto["instructions"]+"\n\nSUPPLIED DATA\n"+to_json(submitted), "Prompt mismatch")
            check(role["response"]==reveal[key]["review"] and not role["actions"] and role["empty_workdir"],"Review record mismatch")
            if phase==2:
                a = read(FIRST/key/"submission.json")
                a.pop("analysis_record")
                check(a==submitted, "Changed data beyond ablation")
            for file in ("submission.json","trace/audit.json"):
                put(d/file, f"review-0{phase}/{key}/{file}")
        for file in ("commitment.json","verdicts.lock.json","reveal.json","sealed_at.txt"):
            put(path/file,f"review-0{phase}/{file}")
    put(FIRST/"restricted/mapping.json","review-01/restricted/mapping.json")
    put(HERE/"evidence"/"repairs"/"repair.json","repairs/repair.json")
    put(HERE/"evidence"/"period-sweep.json","analysis/period-sweep.json")
    check(SOURCE_SHA==score["source_sha256"],"Source mismatch")
    observations = np.loadtxt(RUN/"public/observations.csv",skiprows=1,delimiter=",")
    if public:
        # The release includes the locked observations and the recorded score only.
        early = observations
    else:
        early,late = split()
        check(np.array_equal(early,observations),"Early public rows")
        predicted = np.loadtxt(RUN/"submission/predictions.csv",skiprows=1,usecols=1,delimiter=",")
        check(round(rmse(late[:,0],predicted-late[:,1]),7)==score["rmse_mps"], "Rebuilt score")
    # A sample of the early fit for a phase plot. No outcome velocities are embedded.
    predict,period = fit(early,"sine")
    curve = predict(np.linspace(0,period,161))
    return {"files":files,"curve":np.round(curve,6).tolist(),"period":period}

def evidence_zip(pack):
    blob = io.BytesIO()
    with zipfile.ZipFile(blob, "w", compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        def add(name,data):
            info = zipfile.ZipInfo(name, (2026,12,30,6,0,0))
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info,data)
        for key, item in pack["files"].items():
            add(key,item["text"].encode("utf8"))
        add(PDF.name,PDF.read_bytes())
        add("READ_ME.md", (HERE/"evidence_guide.md").read_bytes())
        inventory = "".join(f"{sha(z.read(item))}  {item.filename}\n" for item in z.infolist())
        add("SHA256SUMS.txt", inventory)
    return blob.getvalue()

def build(*, public=False):
    if public:
        print("Using the public observations and archived score. No holdout score recomputed.")
    pack = evidence_data(public=public)
    sys.path.insert(0,str(HERE.parent/"loop"))
    from delivery import package
    pack["loop"], loop_files = package()
    for key, binary in loop_files.items():
        check(key not in pack["files"], "Duplicate loop path")
        pack["files"][key] = {"text": binary.decode("utf-8"), "bytes":len(binary), "hash":sha(binary)}
    z = evidence_zip(pack)
    pack["archive"] = b64(z)
    pack["paper"] = b64(PDF.read_bytes())
    pack["pdfHash"] = digest(PDF)
    markup = read_text(UI/"index.html")
    css = "\n".join(read_text(UI/(file+".css")) for file in STYLES)
    js = "\n".join(read_text(UI/(file+".js")) for file in SCRIPTS)
    check("</script" not in js.lower(),"Unsafe script terminator")
    html = (markup.replace("/*STYLES*/",css).replace("/*APPLICATION*/",js)
            .replace("<!--RUN_DATA-->",to_json(pack).replace("<","\\u003c")))
    check(not re.search(r"<(?:script|img|link)\b[^>]+(?:src|href)\s*=\s*['\"]https?://",html,re.I),"External resource")
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for target, data in ((PAGE,html.encode("utf-8")),(EVIDENCE,z)):
        temp = target.with_name("."+target.name+".tmp")
        temp.write_bytes(data)
        temp.replace(target)
        print(target, len(data), "bytes", sha(data)[:16])
    print("Tracked text artifacts:",len(pack["files"]))
    return PAGE

if __name__=="__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--public", action="store_true",
                        help="Build from the recorded release without reading the full catalog or rescoring.")
    build(public=parser.parse_args().public)

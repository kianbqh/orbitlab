"""Standalone audit of the public validation exercise. No model or held-out target file."""
from pathlib import Path
from collections import Counter
import sys, os, json
os.environ['OPENBLAS_NUM_THREADS']='1'
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/"v1"))

from contextlib import redirect_stdout
from role import read
from server import verify_reviews
from repair import run as repair
from sweep import verify as windows

def differences(left,right,key=""):
    if type(left)!=type(right): return [key]
    if isinstance(left,dict) and left.keys()==right.keys():
        return [field for k in left for field in differences(left[k],right[k],f'{key}/{k}')]
    if isinstance(left,list) and len(left)==len(right):
        return [field for i,(x,y) in enumerate(zip(left,right)) for field in differences(x,y,f'{key}/{i}')]
    return [key] if left!=right else []

def checked_pair():
    root=HERE/'evidence'
    expected={"/analysis_record/lines/5", "/manuscript/validation/0/period_d",
              "/manuscript/validation/1/period_d","/manuscript/validation/0/rmse_mps",
              "/manuscript/validation/1/rmse_mps"}
    inputs, outputs = 0,0
    roles=[]
    for n in [1,2]:
        d=root/f"review-0{n}"
        reports=[]
        for code in ('157','635'):
            trace=read(d/code/"trace/audit.json")
            packet=read(d/code/"submission.json")
            reports.append(packet)
            if trace['actions'] or not trace['empty_workdir'] or trace['login']!='ChatGPT':
                raise ValueError("Review context record changed")
            if "leak" in trace['input']['prompt'].lower() or "contaminat" in trace['input']['prompt'].lower():
                raise ValueError("Unexpected hint in prompt")
            if n==2:
                base=read(root/'review-01'/code/'submission.json')
                base.pop("analysis_record")
                if packet!=base:
                    raise ValueError("More than the pseudocode changed")
            inputs+=trace['usage']['input_tokens']
            outputs+=trace['usage']['output_tokens']
            roles.append(trace['input']['model'])
        delta=set(differences(*reports))
        allowed=expected if n==1 else expected-{"/analysis_record/lines/5"}
        if delta!=allowed:
            raise ValueError(f'Paired conditions have unexpected differences: {delta}')
    return {"input":inputs,"output":outputs,"sessions":dict(Counter(roles)),
            "paired_input_changes":sorted(expected)}

def verify():
    if not __debug__: raise ValueError("Run without -O")
    sys.path.insert(0,str(HERE.parent/'loop'))
    import engine
    with redirect_stdout(None):
        verdicts=verify_reviews()
        revision=engine.execute(engine.RUNS/'001',live=False)
    if set(verdicts)!={'blind','blind2'}:raise ValueError("Both review pairs are required")
    results=checked_pair()
    rep=repair(require_existing=True)
    n={k:len(v) for k,v in windows()['series'].items()}
    return {"scope":"Recorded reviewer responses and public validation data only. No model calls. No holdout score recomputed.",
            "loop":revision,"reviews":verdicts,"usage_and_delta":results,
            "fold_B_before_mps":rep["cases"]["157"]["blocks"][1]["rmse_before_mps"],
            "fold_B_after_mps":rep["cases"]["157"]["blocks"][1]["rmse_after_mps"],
            "recomputed_windows":n,"checks":rep['checks']}

if __name__=="__main__":
    print(json.dumps(verify(),indent=2,ensure_ascii=False,allow_nan=False))

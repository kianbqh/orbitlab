"""Create a local source bundle from a fixed file list. No raw catalog or personal state."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from hashlib import sha256
import json, os, sys, subprocess, tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
V1 = HERE.parent/"v1"
ZIP = ROOT/"output/OrbitLab-Prototype.zip"
def paths():
    for name in ['README.md','requirements.txt','.gitignore','.gitattributes',
                 'docs/revision-loop.png','打开研究工作台.cmd']:
        yield ROOT/name
    yield HERE/'source_guide.md'
    for fn in ['pilot.py','role.py','study.py','measure.py','workflow.py','verify.py','test_pilot.py']:
        yield V1/fn
    for rel in ['task.lock.json','submission.lock.json','audit/verdict.json',
        'public/task.md','public/observations.csv','public/assignment.json','public/schedule.csv',
        'private/rubric.json','private/reference.json','submission/answer.json',
        'submission/checks.json','submission/manuscript.md','submission/predictions.csv',
        'final/score.json','review/recheck.json','trace/designer.json','trace/solver.json',
        'trace/reference.json','trace/audit.json']:
        yield V1/'runs'/'001'/rel
    for fn in ['blind_review.py','review_ablation.py','repair.py','build.py','sweep.py','server.py',
               'verify_public.py','launch.py','test_repair.py','test_server.py','evidence_guide.md','README.md',
               'qa/check.cjs','qa/peek.cjs','qa/demo.cjs','source_pack.py','test_bundle.py']:
        yield HERE/fn
    for fn in ['index.html','base.js','charts.js','flow.js','details.js','reviews.js','archive.js',
               'runner.js','app.js','theme.css','flow.css','views.css','responsive.css']:
        yield HERE/'ui'/fn
    for d in ['review-01','review-02']:
        for fn in ['commitment.json','verdicts.lock.json','reveal.json','sealed_at.txt',
                   '157/submission.json','157/trace/audit.json','635/submission.json','635/trace/audit.json']:
            yield HERE/'evidence'/d/fn
    yield HERE/'evidence/review-01/restricted/mapping.json'
    yield HERE/'evidence/period-sweep.json'
    yield HERE/'evidence/repairs/repair.json'
    for name in ('loop.js','loop_live.js','circuit.js','loop.css','circuit.css'):
        yield HERE/'ui'/name
    for name in ('test_loop_service.py','qa/loop_check.cjs','qa/loop_demo.cjs','qa/loop_result.json','qa/autoplay.json'):
        yield HERE/name
    loop=HERE.parent/'loop'
    for name in ('engine.py','fixtures.py','ledger.py','observatory.py','protocol.py','delivery.py',
                 'test_blind.py','test_observatory.py','test_routing.py','README.md'):
        yield loop/name
    sys.path.insert(0,str(loop))
    from delivery import acceptable
    folder=loop/'runs'/'001'
    seal=json.loads((folder/'seal.json').read_text(encoding='utf8'))
    yield folder/'seal.json'
    for name,digest in seal['files'].items():
        file=folder/name
        if not acceptable(name) or file.is_symlink() or sha256(file.read_bytes()).hexdigest()!=digest:
            raise ValueError('Invalid loop archive input')
        yield file
    yield ROOT/'output/FrontierPhysics-Studio.html'
    yield ROOT/'output/pdf/FrontierPhysics-Pilot-001.pdf'
    yield ROOT/'output/FrontierPhysics-Evidence.zip'

def pack():
    inventory={}
    for p in paths():
        if p.is_symlink() or not p.resolve().is_relative_to(ROOT.resolve()):
            raise ValueError("Outside project: "+p.name)
        rel=p.relative_to(ROOT).as_posix()
        if rel in inventory or any(t in rel.lower() for t in ('.bridge','memory.md','cfa.txt','.venv','auth.json')):
            raise ValueError("Unexpected archive entry")
        inventory[rel]=p.read_bytes()
    inventory['SHA256SUMS.txt']=''.join(f'{sha256(inventory[name]).hexdigest()}  {name}\n' for name in sorted(inventory)).encode()
    target=ZIP.with_suffix('.new.zip')
    with ZipFile(target,'w',compression=ZIP_DEFLATED,compresslevel=8) as z:
        for name,data in inventory.items():z.writestr('OrbitLab/'+name,data)
    with ZipFile(target) as z:
        if z.testzip():raise ValueError('Archive failed checksum')
        temporary=ROOT/'.runtime/tmp'
        temporary.mkdir(parents=True,exist_ok=True)
        with tempfile.TemporaryDirectory(dir=temporary,prefix='orbit-check-') as temp:
            z.extractall(temp)
            app=Path(temp)/'OrbitLab'
            for name,data in inventory.items():
                if (app/name).read_bytes()!=data: raise ValueError("Archive changed")
            if (app/'tmp/california-legacy-survey/cfa.txt').exists():raise ValueError('Unexpected catalog')
            here=app/'lab/frontierphysics-builder/studio'
            checked=subprocess.run([sys.executable,'-B','-I','-c',
              "import sys;sys.path.insert(0,'.');from verify_public import verify;import json;print(json.dumps(verify()))"],
              cwd=here,capture_output=True,timeout=120,env={**os.environ,"OPENBLAS_NUM_THREADS":"1"})
            if checked.returncode:raise RuntimeError(checked.stderr.decode('utf-8','replace')[-1000:])
            results=json.loads(checked.stdout)
            if results['recomputed_windows']!={'A':68,'B':34} or results['checks']['remaining_leaks']!=0:
                raise ValueError('Extracted audit mismatch')
            if results['loop']['calls']!=10 or set(results['loop']['cases'])!={'A','B','C'}:
                raise ValueError('Extracted loop mismatch')
    target.replace(ZIP)
    return {'file':ZIP.name,'size':ZIP.stat().st_size,'entries':len(inventory),
            'sha256':sha256(ZIP.read_bytes()).hexdigest(),'verified_after_extraction':True}

if __name__=='__main__':
    print(json.dumps(pack(),indent=2))

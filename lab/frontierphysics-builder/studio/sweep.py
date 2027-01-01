"""Local teaching aid for the two reported comparisons. Uses public observations only."""
from pathlib import Path
import os, sys
os.environ['OPENBLAS_NUM_THREADS']='1'
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v1'))
from role import sha, read
from measure import fit, group_ids, rmse
from verify import independent_fit, score
from pilot import serial
import numpy as np
PUBLIC=HERE.parent/'v1'/'runs'/'001'
TARGET=HERE/'evidence'/'period-sweep.json'

def compute():
    path=PUBLIC/'public'/'observations.csv'
    digest=sha(path.read_bytes())
    if digest!=read(PUBLIC/'task.lock.json')['public/observations.csv']:
        raise ValueError("Source changed")
    dataset=np.loadtxt(path,delimiter=',',skiprows=1)
    groups=group_ids(dataset[:,0])+1
    if len(dataset)!=452 or max(groups)!=167:
        raise ValueError("Expected the locked early data only")
    rows={"A":[],"B":[]}
    for end in range(100,168):
        sample=dataset[groups<=end]
        _,raw=fit(sample,'sine')
        chosen=round(raw,6)
        for fold,n,last in (('A',100,134),('B',134,167)):
            if end<n:continue
            training=dataset[groups<=n]
            validation=dataset[(groups>n)&(groups<=last)]
            error=independent_fit(training,validation[:,0],chosen)-validation[:,1]
            value=round(rmse(validation[:,0],error),6)
            if value!=round(score(validation[:,0],error),6):
                raise ValueError("RMSE implementation mismatch")
            rows[fold].append({"end":end,"period":chosen,"rmse":value,
                              "overlap":min(end,last)-n,"later":max(0,end-last)})
    reference=read(HERE/'evidence'/'repairs'/'repair.json')["cases"]["157"]["blocks"]
    for block in reference:
        series=rows[block['block']]
        for i,cond in ((0,'after'),(-1,'before')):
            if (series[i]['period']!=block['period_'+cond+'_d'] or
                    series[i]['rmse']!=block['rmse_'+cond+'_mps']):
                raise ValueError("Endpoint differs from the matched submission")
    return {"description":"Post-review visualization. A 2-200 day frequency search uses the first end early groups. Round the period to 6 decimals and refit all sinusoid coefficients on the fixed legitimate training fold. Error is equal-day RMSE in m/s. Intermediate windows were never shown to any reviewer. All selections past the training cutoff violate the chronological rule.",
            "source_sha256":digest,"series":rows}

def verify():
    data=compute()
    if TARGET.read_bytes()!=serial(data).encode("utf-8"):
        raise ValueError("Unexpected period sweep")
    return data

if __name__=='__main__':
    data=compute()
    if TARGET.exists():
        if read(TARGET)!=data:raise ValueError("Sweep target differs")
    else:
        TARGET.write_bytes(serial(data).encode("utf-8"))
    for block, vals in data["series"].items():
        print(block,len(vals),vals[0],vals[-1],min(v['rmse'] for v in vals),max(v['rmse'] for v in vals))

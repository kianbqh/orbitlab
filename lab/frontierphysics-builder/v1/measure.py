"""A small public numerical toolbox, not code supplied by an LLM.
The design and the rubric are not inputs to these calculations.
"""
import numpy as np
METHODS=("constant","drift","sine","drift_sine")
VALIDATION=((100,134),(134,167))
PROTOCOL=(
    "Every integer-day group has equal total weight, shared equally among its exposures. "
    "Fit by least squares using the original exposure times. Four illustrative models: "
    "constant; drift (intercept plus linear trend); sine (intercept plus one sinusoid); "
    "drift_sine (linear trend plus one sinusoid). Search 2-200 days by minimizing training "
    "squared error on a uniform frequency grid spaced by at most 1/(8 x training span), "
    "then refine locally. Each training fold repeats the search. No tuning on later outcomes. "
    "Fold A trains on the first 100 groups, tests on the next 34. Fold B fits the first 134, "
    "tests the last 33 of the 167 early groups. Report equal-group RMSE for each. Pooled "
    "development error weights the two folds by group count. Use all 167 groups only for final refit. "
    "Activity checks are descriptive Pearson correlations of group means, not independent significance tests. "
    "These models are a compact tool menu for the pilot; other scientific solutions are possible."
)

def group_ids(t):
    return np.unique(np.floor(t).astype(int),return_inverse=True)[1]

def group_means(t,x):
    idx=group_ids(t)
    return np.bincount(idx,weights=x)/np.bincount(idx)

def rmse(t,err):
    return float(np.sqrt(group_means(t,err**2).mean()))

def dominant(t,y,base,w):
    # Weighted regression after projecting out baseline columns. Refinement is training-only.
    q=np.linalg.qr(base*w[:,None],mode="reduced")[0]
    r=w*y-q@(q.T@(w*y))
    def profile(freq):
        phase=(2*np.pi*t[:,None])*freq[None,:]
        s=np.sin(phase)*w[:,None]
        c=np.cos(phase)*w[:,None]
        s-=q@(q.T@s)
        c-=q@(q.T@c)
        a,b,d=(s*s).sum(0),(s*c).sum(0),(c*c).sum(0)
        h,k=r@s,r@c
        det=a*d-b*b
        return np.divide(d*h*h-2*b*h*k+a*k*k,det,out=np.full_like(det,-np.inf),where=det>1e-12)
    lo,hi=1/200,1/2
    grid=np.linspace(lo,hi,int(np.ceil((hi-lo)*8*np.ptp(t)))+1)
    scores=np.concatenate([profile(grid[i:i+512]) for i in range(0,len(grid),512)])
    f=grid[scores.argmax()]
    delta=grid[1]-grid[0]
    fine=np.linspace(max(lo,f-delta),min(hi,f+delta),101)
    return float(fine[np.argmax(profile(fine))])

def fit(rows,method):
    if method not in METHODS: raise ValueError("unknown model")
    t,y=rows[:,0],rows[:,1]
    g=group_ids(t)
    w=1/np.sqrt(np.bincount(g)[g])
    base=np.ones((len(t),1))
    epoch=t.mean()
    if method in ("drift","drift_sine"):
        base=np.column_stack([base,t-epoch])
    f=None
    if method in ("sine","drift_sine"):
        f=dominant(t-epoch,y,base,w)
        phase=2*np.pi*(t-epoch)*f
        base=np.column_stack([base,np.sin(phase),np.cos(phase)])
    coef=np.linalg.lstsq(base*w[:,None],w*y,rcond=None)[0]
    def predict(newt):
        tt=newt-epoch
        val=np.full_like(tt,coef[0],dtype=float)
        if method in ("drift","drift_sine"): val+=coef[1]*tt
        if f:
            phase=2*np.pi*tt*f
            val+=coef[-2]*np.sin(phase)+coef[-1]*np.cos(phase)
        return val
    return predict, (None if f is None else float(1/f))

def corr(rows,values):
    return round(float(np.corrcoef(group_means(rows[:,0],values),group_means(rows[:,0],rows[:,3]))[0,1]),5)

def quantify(early):
    g=group_ids(early[:,0])
    if g.max()+1!=VALIDATION[-1][1]: raise ValueError("Wrong development data")
    reference={}
    for model in METHODS:
        table={}
        sse=0
        for label,(i,j) in zip(("A","B"),VALIDATION):
            train=early[g<i]
            valid=early[(g>=i)&(g<j)]
            if not train[:,0].max()<valid[:,0].min(): raise ValueError("Not forward validation")
            pred,period=fit(train,model)
            err=pred(valid[:,0])-valid[:,1]
            score=rmse(valid[:,0],err)
            sse+=(j-i)*score**2
            table[label]=dict(train_groups=i,valid_groups=j-i,train_period_days=round(period,6) if period else None,
                              group_rmse_mps=round(score,5))
        table["pooled_rmse_mps"]=round(float(np.sqrt(sse/(VALIDATION[-1][1]-VALIDATION[0][0]))),5)
        pred,period=fit(early,model)
        table["early_refit_period_days"]=round(period,6) if period else None
        table["early_residual_SVal_r"]=corr(early,early[:,1]-pred(early[:,0]))
        reference[model]=table
    activity={"rv_SVal_r_by_group":corr(early,early[:,1]),
              "early_r_first_100":corr(early[g<100],early[g<100,1]),
              "early_r_last_67":corr(early[g>=100],early[g>=100,1]),
              "SVal_group_range":[round(float(x),6) for x in [min(group_means(early[:,0],early[:,3])),max(group_means(early[:,0],early[:,3]))]]}
    return {"protocol":PROTOCOL,"units":"velocity RMSE in m/s; periods in days",
            "results":reference,"activity":activity}

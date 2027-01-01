"""Reproducible case drawn from the California Legacy Survey. No API or network."""
import csv
from pathlib import Path
import numpy as np
from role import ROOT,HERE,sha,ask,read

SOURCE=ROOT/"tmp/california-legacy-survey/cfa.txt"
SOURCE_SHA="c30032daed3bec8bac0cac5f6b9704645de3503717f7e74ed85e8636411abcd3"
PAPER="https://arxiv.org/abs/2105.11583"
CATALOG="https://doi.org/10.26093/cds/vizier/bb-7z-8"
RUN=HERE/"runs"/"001"
STUDY_CARD={
    "basis":"Rosenthal et al. (2021), California Legacy Survey I, Table 6. The survey studies radial velocities of nearby stars and considers activity as a competing explanation of apparent signals. This is a new single-instrument subset exercise, not a reproduction of the catalogue.",
    "scope":"Anonymized one-star time series, velocities and their quoted errors in m/s, irregular multi-exposure dates, and a contemporaneous Ca II activity proxy SVal. Future dates available, no future measurements or activity data.",
    "paper":PAPER,"catalogue":CATALOG}
def split():
    raw=SOURCE.read_bytes()
    if sha(raw)!=SOURCE_SHA: raise ValueError("Check original data provenance")
    lines=raw.decode("utf-8").splitlines()
    start=lines.index("Seq\tCPS\tInst\tObID\tBJD\tRVel\te_RVel\tSVal\tcts")
    obs=[]
    for row in csv.reader(lines[start+1:],delimiter="\t"):
        if len(row)==9 and row[1].strip()=="143761" and row[2].strip()=="j":
            obs.append([float(v) for v in row[4:8]])
    arr=np.asarray(sorted(obs))
    if not np.isfinite(arr).all() or min(arr[:,2])<=0 or len(np.unique(arr[:,0]))!=len(arr):
        raise ValueError("Invalid time series")
    arr[:,0]=np.round(arr[:,0]-np.floor(arr[0,0]),6)
    groups=np.unique(arr[:,0].astype(int))
    n=len(groups)*3//4
    mask=arr[:,0].astype(int)<groups[n]
    if (len(groups),n,int(mask.sum()),int((~mask).sum()))!=(223,167,452,135):
        raise ValueError("Unexpected split")
    return arr[mask].copy(),arr[~mask].copy()

def manifest(early,dates):
    return dict(rows=len(early),groups=len(set(early[:,0].astype(int))),time_span_days=round(float(np.ptp(early[:,0])),2),
                future_rows=len(dates),future_groups=len(set(dates.astype(int))),
                units="time in relative days, velocities and quoted errors in m/s. Multiple exposures with the same integer part of the time form one group.",
                forecast="one finite velocity per scheduled ID. Score: square root of mean over groups of each group's mean squared error. Use whole earlier groups for training and later groups for internal validation. No final scores for development.",
                limitations="Use only supplied data. No external lookups or object identification. Do not presume a planet or a positive result.")

def design(run,early,dates,live):
    instruction=(
     "You design one open-ended scientific research task. Choose the central scientific question and a falsifiable contrast yourself from the study brief. Make it useful for an observer, beyond copying published numbers. "
     "In addition to scientific interpretation, require quantitative predictions at all scheduled dates, a chronological internal test, a plausible alternative and a condition that could change the conclusion. Forecast inputs must exist at prediction time. "
     "Require a short manuscript. Leave method choice open, allow negative results. Do not identify the object, paper or dataset. Avoid prescribing numerical targets or solutions. "
     "This constrained pilot's calculation tools can compare a constant, linear drift and fitted sinusoidal models with or without a linear background, look at early activity correlations, and evaluate two forward validation blocks. Don't require other calculations. "
     "Return title, scientific question, requested evidence, deliverables, and a separate private motivation for the designer. Keep the whole object under 230 words.")
    return ask(run,"designer",instruction,{"source_card":STUDY_CARD,"data":manifest(early,dates)},
               dict.fromkeys(("title","question","evidence","deliverables","private_motivation")),live)

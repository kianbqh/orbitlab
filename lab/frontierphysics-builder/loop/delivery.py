"""Read-only export of the sealed run. Reject extra paths, raw traces and unverified files."""
import json
from pathlib import Path
import re
import engine

STATIC = {'commitment.json','initial-reviews.lock.json','events.json','calls.json','summary.json','seal.json'}
ALLOWED = {
    'public/assignment.json', 'public/observations.csv', 'public/schedule.csv',
    'public/calculator.json', 'private/criteria.json', 'submission/checks.json',
    'submission/manuscript.json', 'submission/predictions.csv', 'trace/audit.json',
    'trace/designer.json', 'trace/solver.json', 'package.lock.json','delta.json',
    'submission.lock.json', 'verdict.json'
}


def acceptable(key):
    if key in STATIC or re.fullmatch(r'[ABC]/timeline\.json', key):
        return True
    match = re.fullmatch(r'[ABC]/r[123]/(.+)', key)
    return bool(match and match[1] in ALLOWED)


def package(folder=None):
    folder = Path(folder or engine.RUNS / '001')
    replay = engine.Session(folder, False, None)
    summary = replay.execute()
    files, traces = {}, {}
    for key, digest in replay.book.files.items():
        path = folder / key
        if not acceptable(key) or not path.resolve().is_relative_to(folder.resolve()):
            raise ValueError('Not approved for release: '+key)
        b = path.read_bytes()
        if engine.p.role.sha(b) != digest:
            raise ValueError('Evidence changed during export')
        s = b.decode('utf-8')
        if re.search(r'(?i)(?:[A-Z]:[\\/]+(?:Users|CodexData|AIBuildAI)[\\/]+|sk-[\w-]{28,}|@ucsd\.edu|Bearer [\w-]{25,}|\.bridge[/\\])', s):
            raise ValueError('Local identifier in evidence')
        files['loop/001/'+key] = b
        if '/trace/' in key:
            traces[key] = json.loads(s)
    compact = {'summary': summary, 'events':replay.book.events, 'traces':traces,
               'plan':replay.plan, 'fingerprint':replay.book.files['seal.json']}
    return compact, files

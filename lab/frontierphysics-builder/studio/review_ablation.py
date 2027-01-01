"""Second paired review. The only input change is removal of analysis_record.
IDs remain local and are not supplied to the isolated sessions.
"""
from concurrent.futures import ThreadPoolExecutor
import argparse, json
from blind_review import (OUT as FIRST, INSTRUCTION, BASE, FIELDS, ask, frozen, sha,
                          freeze, read, stamp, serial)
OUT = FIRST.with_name("review-02")
def digest(p):
    return sha(p.read_bytes())

def prepare():
    first = read(FIRST / "commitment.json")
    prior = read(FIRST / "verdicts.lock.json")
    if digest(FIRST/"commitment.json") != prior["input_hash"]:
        raise ValueError("First protocol lock mismatch")
    if first["instructions"] != BASE+INSTRUCTION or first["fields"] != FIELDS:
        raise ValueError("Common review protocol changed")
    cases = {}
    for code, original in first["cases"].items():
        a = FIRST/code/"submission.json"
        if digest(a) != original or digest(FIRST/code/"trace/audit.json") != prior["outputs"][code]:
            raise ValueError("First review mismatch")
        packet = read(a)
        del packet["analysis_record"]
        if set(packet) != {"assignment","manuscript","predictions.csv"}:
            raise ValueError("Unexpected packet")
        cases[code] = frozen(OUT/code/"submission.json", packet)
    frozen(OUT/"commitment.json", {
        **first, "cases":cases, "parent_lock":digest(FIRST/"verdicts.lock.json"),
        "change":"Remove analysis_record only. Same review instructions, schema and all other content. New context for each submission.",
        "coding":"Distinguish an explicit diagnosis from a request for clarification or unspecified doubts. A repeat period alone does not prove how it was fitted. Track an unsupported finding on the training-only submission separately."
    })
    return list(cases)

def review(code, live):
    folder = OUT/code
    packet = read(folder/"submission.json")
    ask(folder, "audit", INSTRUCTION, packet, FIELDS, live)
    trace = read(folder/"trace/audit.json")
    previous = read(FIRST/code/"trace/audit.json")
    head, data = previous["input"]["prompt"].split("\n\nSUPPLIED DATA\n",1)
    pruned = json.loads(data)
    del pruned["analysis_record"]
    expected = head+"\n\nSUPPLIED DATA\n"+json.dumps(pruned,ensure_ascii=False,separators=(",",":"))
    if (pruned != packet or trace["input"] != {**previous["input"],"prompt":expected}
            or trace["options"] != previous["options"] or trace["actions"]
            or not trace["empty_workdir"] or trace["login"] != "ChatGPT"):
        raise ValueError("Review inputs differ beyond the controlled change")
    return digest(folder/"trace/audit.json")

def run(live=False):
    codes = prepare()
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda code:review(code,live),codes))
    frozen(OUT/"verdicts.lock.json",{"input_hash":digest(OUT/"commitment.json"),
                                     "outputs":dict(zip(codes,results))})
    timestamp = OUT/"sealed_at.txt"
    if not timestamp.exists():
        freeze(timestamp,stamp())
    keyfile = FIRST/"restricted/mapping.json"
    if digest(keyfile) != read(OUT/"commitment.json")["key_sha256"]:
        raise ValueError("Mapping changed")
    key = read(keyfile)
    verdicts = {c:read(OUT/c/"trace/audit.json") for c in codes}
    reveal = {c:{"period_fit":"all_167" if key[c] else "fold_training_only",
                 "review":verdicts[c]["response"],"usage":verdicts[c]["usage"],
                 "elapsed_s":verdicts[c]["elapsed_s"]} for c in codes}
    frozen(OUT/"reveal.json",reveal)
    return reveal

if __name__ == "__main__":
    cmd = argparse.ArgumentParser(description=__doc__)
    cmd.add_argument("--live",action="store_true",help="Use Codex for the missing reviews only")
    print(serial(run(cmd.parse_args().live)))

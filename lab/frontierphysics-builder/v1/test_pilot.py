"""Offline only. Uses recorded responses or tiny fixtures; never launches a model."""
import os, unittest
from unittest.mock import patch
from pathlib import Path
import numpy as np
import tempfile
from role import read,parse,safe_env,sha,ROLES,ROOT
from study import RUN,SOURCE,split
from pilot import run,check_table,freeze
from measure import rmse,fit,quantify
from verify import fresh_report

requires_catalog = unittest.skipUnless(SOURCE.is_file(), "Requires the original catalog")

def setUpModule():
    (ROOT / ".runtime/tmp").mkdir(parents=True, exist_ok=True)

def public_inputs():
    early = np.loadtxt(RUN / "public/observations.csv", delimiter=",", skiprows=1)
    dates = np.loadtxt(RUN / "public/schedule.csv", delimiter=",", skiprows=1, usecols=(1,))
    return early, dates[:, None]

class TestPilot(unittest.TestCase):
    @requires_catalog
    def test_replay(self):
        with patch("role.subprocess.run",side_effect=RuntimeError("no external command")):
            self.assertEqual(run(RUN,evaluate=True),read(RUN/"final/score.json"))

    def test_unauthorized_live(self):
        with tempfile.TemporaryDirectory(dir=ROOT/".runtime/tmp") as d:
            with patch("role.subprocess.run",side_effect=AssertionError), patch("pilot.split",public_inputs):
                with self.assertRaisesRegex(RuntimeError,"--live"):
                    run(Path(d))

    def test_strict_cli(self):
        msg={"type":"item.completed","item":{"type":"agent_message","text":'{"result":"ok"}'}}
        end={"type":"turn.completed","usage":{"input_tokens":1}}
        warning={"type":"item.completed","item":{"type":"error","message":"Under-development features enabled: skip_host_skill_discovery."}}
        self.assertEqual(parse([warning,msg,end])[0]["result"],"ok")
        for kind in ("error","command_execution","mcp_tool_call","web_search"):
            with self.assertRaises(ValueError):
                parse([{"type":"item.completed","item":{"type":kind}},msg,end])
        with self.assertRaises(ValueError): parse([msg])

    def test_no_secrets_or_shared_thread(self):
        env={"OPENAI_API_KEY":"fixture","CODEX_API_KEY":"fixture","OPENAI_BASE_URL":"fixture",
             "CODEX_THREAD_ID":"old","CODEX_SESSION_ID":"old","CUSTOM_API_KEY":"fixture"}
        with patch.dict(os.environ,env):
            self.assertTrue(set(safe_env()).isdisjoint(env))
        for role in ROLES:
            record=read(RUN/"trace"/(role+".json"))
            self.assertEqual(record["login"],"ChatGPT")
            for flag in ("--ephemeral","--no-read-memories","--no-subagents","--ignore-user-config",
                         "memories.generate_memories=false","forced_login_method=chatgpt","read-only","shell_tool","disabled"):
                self.assertIn(flag,record["options"])
            self.assertFalse(record["actions"])

    def test_locks(self):
        for name in ("task.lock.json","submission.lock.json"):
            mapping=read(RUN/name)
            for rel,d in mapping.get("files",mapping).items():
                self.assertEqual(sha((RUN/rel).read_bytes()),d)
        with tempfile.TemporaryDirectory(dir=ROOT/".runtime/tmp") as d:
            f=Path(d)/"f";freeze(f,"original")
            with self.assertRaises(ValueError): freeze(f,"changed")

    def test_groups(self):
        x,y=public_inputs()
        if SOURCE.is_file():
            early,future=split()
            np.testing.assert_array_equal(x,early)
            np.testing.assert_array_equal(y[:,0],future[:,0])
        self.assertLess(int(x[-1,0]),int(y[0,0]))
        self.assertAlmostEqual(rmse(np.array([1.1,1.2,2.]),np.array([1.,1.,3.])),5**.5)
        self.assertEqual(len(x),452)
        self.assertEqual(len(y),135)

    def test_predictions(self):
        h="id,rv_mps\n"
        for body in ("a,5\n","a,1\na,2\n","a,1\nb,nan\n","a,1\nc,3\n"):
            with self.assertRaises(ValueError): check_table("id\na\nb\n",h+body)
        np.testing.assert_equal(check_table("id\na\nb\n",h+"b,7\na,3\n"),[3,7])

    def test_fold_A_no_lookahead(self):
        early,_=public_inputs()
        cutoff=np.unique(early[:,0].astype(int))[134]
        early[early[:,0]>=cutoff,1]+=700
        results=quantify(early)["results"]
        original=read(RUN/"private/reference.json")["results"]
        for k in results: self.assertEqual(original[k]["A"],results[k]["A"])

    @requires_catalog
    def test_independent_audit(self):
        r=fresh_report()
        self.assertLess(r["max_rebuild_delta_mps_rounded_period"],.002)
        for pair in r["leakage_control"].values():
            self.assertLess(pair["correct_selection_last_group"],pair["validation_first_group"])
            self.assertTrue(pair["leaked_selection_overlaps_validation"])

if __name__=="__main__": unittest.main()

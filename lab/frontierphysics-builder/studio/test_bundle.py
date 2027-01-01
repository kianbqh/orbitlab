"""Checks for the self-contained web report and paired evidence. Offline."""
import base64,io,json,re,unittest,zipfile
from hashlib import sha256
from pathlib import Path
from unittest.mock import patch
import build
from verify_public import checked_pair
from role import read
from launch import installed

class Bundle(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html=build.PAGE.read_text(encoding="utf8")
        cls.payload=json.loads(re.search(r'<script type="application/json" id="dataset">(.*?)</script>',cls.html,re.S).group(1))

    def test_public_build_never_reads_the_source_table(self):
        with patch.object(build, "split", side_effect=AssertionError("Raw data requested")):
            public = build.evidence_data(public=True)
        self.assertEqual(public["files"], {key: item for key, item in self.payload["files"].items()
                                           if not key.startswith("loop/")})
        self.assertAlmostEqual(public["period"], self.payload["period"], places=5)
        self.assertEqual(len(public["curve"]), len(self.payload["curve"]))

    def test_review_pair_and_usage(self):
        audit=checked_pair()
        self.assertEqual(audit["input"],73436)
        self.assertEqual(audit["output"],1255)
        self.assertEqual(audit["sessions"],{"gpt-6.3-astra":4})
        self.assertEqual(len(audit["paired_input_changes"]),5)

    def test_blindness_and_common_protocol(self):
        traces=[read(directory/case/"trace/audit.json")
          for directory in (build.FIRST,build.SECOND) for case in ("157","635")]
        for t in traces:
            before,data=t["input"]["prompt"].split("\n\nSUPPLIED DATA\n",1)
            self.assertEqual(before,read(build.FIRST/"commitment.json")["instructions"])
            self.assertEqual(t["input"]["schema"],traces[0]["input"]["schema"])
            self.assertEqual(t["options"],traces[0]["options"])
            self.assertNotRegex(before.lower(),r'leak|contaminat|cheat|paired|counterfactual|period|validation|lookahead')
            self.assertNotIn('private_guide',data)
            self.assertNotIn('leakage',data)
            self.assertNotIn('challenge',json.loads(data))
            self.assertIn('--ephemeral',t['options'])
            self.assertIn('--no-read-memories',t['options'])
            self.assertEqual(t["actions"],[])

    def test_zip_embedded_with_exact_hashes(self):
        blob=base64.b64decode(self.payload['archive'])
        self.assertEqual(blob,build.EVIDENCE.read_bytes())
        with zipfile.ZipFile(io.BytesIO(blob)) as z:
            inventory=z.read("SHA256SUMS.txt").decode("utf-8").splitlines()
            self.assertIsNone(z.testzip())
            self.assertEqual(len(z.namelist()),len(inventory)+1)
            self.assertEqual({line[66:] for line in inventory},set(z.namelist())-{"SHA256SUMS.txt"})
            for line in inventory:
                self.assertEqual(sha256(z.read(line[66:])).hexdigest(),line[:64])
            for name,item in self.payload['files'].items():
                self.assertEqual(item['text'].encode('utf-8'),z.read(name))
                self.assertEqual(item['hash'],sha256(z.read(name)).hexdigest())
            self.assertEqual(z.read(build.PDF.name),base64.b64decode(self.payload['paper']))

    def test_assets_and_privacy(self):
        self.assertNotRegex(self.html,r'<(?:script|link|img)\b[^>]+(?:src|href)\s*=\s*["\']https?://')
        self.assertNotRegex(self.html,r'(?i)\.bridge[/\\]|@ucsd\.edu|C:\\+Users\\+|sk-[a-zA-Z0-9_-]{28,}')
        base={k for k in self.payload['files'] if not k.startswith('loop/')}
        self.assertEqual(len(base),38)
        loop={k.removeprefix('loop/001/'):v for k,v in self.payload['files'].items() if k.startswith('loop/001/')}
        self.assertEqual(len(loop),75)
        sealed=json.loads(loop['seal.json']['text'])['files']
        self.assertEqual({k:v['hash'] for k,v in loop.items() if k!='seal.json'},sealed)
        self.assertEqual(json.loads(loop['summary.json']['text']),self.payload['loop']['summary'])
        self.assertEqual(json.loads(loop['events.json']['text']),self.payload['loop']['events'])
        self.assertEqual(len(self.payload['loop']['traces']),10)
        for k,v in self.payload['loop']['traces'].items():
            self.assertEqual(v,json.loads(loop[k]['text']))
        for key,item in loop.items():
            if key.endswith('.csv'):
                self.assertIn(item['text'].splitlines()[0],{'id,time_days','id,rv_mps','time_days,rv_mps,err_mps','time_days,rv_mps,err_mps,SVal'})
        for name in self.payload['files']:
            self.assertNotRegex(name, r'(?i)\.\.|^/|session|memory\.md|truth|cfa\.txt|\.env')
        csvs={k for k in base if k.endswith('.csv')}
        self.assertEqual(csvs,{'public/observations.csv','public/schedule.csv','submission/predictions.csv'})
        self.assertEqual(len(self.payload['files']['public/observations.csv']['text'].splitlines()),453)
        self.assertEqual(len(self.payload['files']['public/schedule.csv']['text'].splitlines()),136)
        self.assertEqual(self.payload['files']['public/schedule.csv']['text'].splitlines()[0],'id,time_days')
        self.assertFalse({'truth','future','holdout','outcomes'}&set(self.payload))

    def test_sweep_endpoints(self):
        data=json.loads(self.payload["files"]["analysis/period-sweep.json"]['text'])
        cases=json.loads(self.payload["files"]["repairs/repair.json"]['text'])['cases']
        for row in cases["157"]["blocks"]:
            arr=data['series'][row['block']]
            self.assertEqual([x["end"]for x in arr],list(range(row['train_groups'],168)))
            self.assertEqual(arr[0]["rmse"],row["rmse_after_mps"])
            self.assertEqual(arr[-1]["rmse"],row["rmse_before_mps"])
            self.assertEqual(sum(x['overlap']==0 for x in arr),1)
            self.assertTrue(all(x["overlap"]+x["later"]==x["end"]-row['train_groups'] for x in arr))

if __name__=='__main__':unittest.main()

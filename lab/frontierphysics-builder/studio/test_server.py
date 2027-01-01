"""Loopback replay tests and simulated live branches. No Codex or external network calls."""
from contextlib import ExitStack
import hashlib
import http.client
import json
from pathlib import Path
import sys
import tempfile
import threading
import time
import unittest
from unittest.mock import patch

import server

sys.path.insert(0, str(server.V1))
import numpy as np
import pilot
import role
import workflow
from study import SOURCE


def setUpModule():
    (server.ROOT / ".runtime/tmp").mkdir(parents=True, exist_ok=True)


class TestHTTP(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(dir=server.ROOT / ".runtime/tmp")
        self.addCleanup(self.temp.cleanup)
        self.page = Path(self.temp.name) / "page.html"
        self.page.write_text("<title>复核</title>", encoding="utf-8")
        self.http = server.create_server(port=0, page=self.page)
        self.addCleanup(self.http.server_close)
        thread = threading.Thread(target=self.http.serve_forever, args=(0.02,), daemon=True)
        thread.start()
        self.addCleanup(self.http.shutdown)
        self.origin = f"http://{server.HOST}:{self.http.server_port}"
        self.verify = dict(mode="verify", nonce=self.http.studio.nonce)

    def request(self, method="GET", path="/api/state", data=None, **headers):
        connection = http.client.HTTPConnection(server.HOST, self.http.server_port, timeout=5)
        try:
            if not isinstance(data, (bytes, type(None))):
                data = json.dumps(data).encode("utf-8")
            connection.request(method, path, data, headers=headers)
            resp = connection.getresponse()
            self.assertIsNone(resp.getheader("Access-Control-Allow-Origin"))
            self.assertEqual(resp.getheader("Cache-Control"), "no-store")
            body = resp.read()
            if "application/json" in resp.getheader("Content-Type"):
                body = json.loads(body)
            return resp.status, body
        finally:
            connection.close()

    def post(self, obj, **headers):
        defaults = {"Origin": self.origin, "Content-Type": "application/json; charset=utf-8"}
        return self.request("POST", "/api/start", obj, **{**defaults, **headers})

    def test_scope(self):
        self.assertEqual(self.http.server_address[0], "127.0.0.1")
        self.assertEqual(self.request(path="/"), (200, self.page.read_bytes()))
        self.assertEqual(self.request()[1]["status"], "idle")
        for path in ("/api/start", "/api/state?query", "/../server.py", "/evidence", "/%2e%2e/"):
            self.assertEqual(self.request(path=path)[0], 404)
        self.assertEqual(self.request(Host="elsewhere.example")[0], 403)
        self.assertEqual(self.request(Origin="null")[0], 403)
        self.assertEqual(self.request(**{"Sec-Fetch-Site": "cross-site"})[0], 403)
        self.assertEqual(self.request("OPTIONS", "/api/start")[0], 501)
        self.page.unlink()
        self.assertEqual(self.request(path="/")[0], 503)

    def test_denied_requests_cannot_start_work(self):
        with patch.object(server, "reserve_run", side_effect=AssertionError), \
                patch.object(self.http.studio, "collect", side_effect=AssertionError):
            self.assertEqual(self.request("POST", "/api/start", self.verify)[0], 403)
            self.assertEqual(self.post(self.verify, Origin="https://elsewhere.example")[0], 403)
            self.assertEqual(self.post(self.verify, Host="elsewhere.example")[0], 403)
            self.assertEqual(self.post(self.verify, **{"Content-Type": "text/plain"})[0], 415)
            self.assertEqual(self.post(b" " * 1025)[0], 413)
            for bad in ([], b"{", b'{"mode":"live","mode":"verify"}', dict(self.verify, run="../001"),
                        dict(self.verify, command="whoami"), dict(self.verify, mode="other")):
                self.assertEqual(self.post(bad)[0], 400)
            for bad in (dict(mode="verify"), dict(self.verify, nonce="过期"), dict(self.verify, nonce="bad"),
                        dict(self.verify, mode="live"), dict(self.verify, mode="live", confirm=True)):
                self.assertEqual(self.post(bad)[0], 403)
            self.assertEqual(self.request()[1]["status"], "idle")

    def test_approved_live_is_mocked_and_fresh(self):
        root = Path(self.temp.name)
        (root / "001").mkdir()
        (root / "009").mkdir()
        called = threading.Event()

        def stub(mode, run):
            if (mode, run) == ("live", "010"):
                called.set()

        with patch.object(server, "RUNS", root), patch.object(self.http.studio, "collect", stub):
            status, body = self.post(dict(self.verify, mode="live", confirm="USE_CODEX_PLAN"))
            self.assertEqual((status, body["run"]), (202, "010"))
            self.assertTrue(called.wait(2))
            self.assertTrue((root / "010").is_dir())
            self.assertEqual(self.post(self.verify)[0], 409)
            self.assertEqual(server.reserve_run(), "011")

    @unittest.skipUnless(SOURCE.is_file(), "Requires the original catalog for holdout scoring")
    def test_offline_replay_from_raw_source_and_frozen_evidence(self):
        def fingerprint():
            return {p: (hashlib.sha256(p.read_bytes()).digest(), p.stat().st_mtime_ns)
                    for root in (server.RUNS / "001", server.HERE / "evidence")
                    for p in root.rglob("*") if p.is_file()}

        before = fingerprint()
        status, data = self.post(self.verify)
        self.assertEqual((status, data["status"], data["run"]), (202, "running", "001"))
        self.assertEqual(self.post(self.verify)[0], 409)
        deadline = time.monotonic() + 90
        while data["status"] == "running" and time.monotonic() < deadline:
            time.sleep(0.1)
            data = self.request()[1]
        self.assertEqual(data["status"], "done", data["error"])
        result = data["result"]
        self.assertEqual(result["source"]["rows"], 452)
        self.assertEqual(result["checks"]["forecast_count"], 135)
        self.assertEqual(result["score"]["rmse_mps"], 5.1121605)
        self.assertEqual(result["sweep_points"], 102)
        self.assertEqual(result["recheck"]["independent_heldout_rmse"], result["score"]["rmse_mps"])
        self.assertEqual(result["usage"], dict(calls=4, elapsed_s=88.28, input_tokens=68829,
                                                output_tokens=1289, cached_input_tokens=0))
        self.assertEqual(len(result["blind"]), 2)
        if (server.HERE / "evidence/review-02/reveal.json").is_file():
            self.assertEqual(result["blind"].keys(), result["blind2"].keys())
        self.assertEqual(result["repair"]["remaining_leaks"], 0)
        expected = ["source", "designer", "reference", "solver", "audit", "score", "blind", "repair"]
        self.assertEqual([(e["step"], e["state"]) for e in data["events"]],
                         [(s, t) for s in expected for t in ("running", "done")])
        self.assertNotIn("SUPPLIED DATA", str(result))
        self.assertNotIn("private_motivation", str(result))
        self.assertEqual(before, fingerprint())


class TestWorkflow(unittest.TestCase):
    def test_missing_second_review_does_not_trigger_it(self):
        import blind_review
        import review_ablation
        with tempfile.TemporaryDirectory(dir=server.ROOT / ".runtime/tmp") as d, \
                patch.object(server, "HERE", Path(d)), \
                patch.object(blind_review, "run") as first, \
                patch.object(review_ablation, "run", side_effect=AssertionError) as second:
            self.assertEqual(set(server.verify_reviews()), {"blind"})
            first.assert_called_once_with(False)
            second.assert_not_called()

    def test_worker_start_failure_releases_the_lock(self):
        service = server.Studio()
        with patch.object(threading.Thread, "start", side_effect=RuntimeError("private details")):
            for _ in range(2):
                status, data = service.start(dict(mode="verify", nonce=service.nonce))
                self.assertEqual(status, 503)
                self.assertNotIn("private details", data["error"])
                self.assertEqual(service.snapshot()["status"], "error")

    def test_compare_only(self):
        with tempfile.TemporaryDirectory(dir=server.ROOT / ".runtime/tmp") as d:
            file = Path(d) / "missing"
            with self.assertRaises(FileNotFoundError):
                server.compare_only(file, "new")
            self.assertFalse(file.exists())
            file.write_bytes(b"original")
            with self.assertRaises(ValueError):
                server.compare_only(file, "changed")
            self.assertEqual(file.read_bytes(), b"original")

    def test_failure_is_redacted(self):
        for mode in ("live", "verify"):
            error = server.error_text(RuntimeError("secret-user-id"), "audit", mode)
            self.assertNotIn("secret-user-id", error)

    def simulated_run(self, early_return=False, fifth=False):
        """Stub both the pilot and the role boundary, with no access to real runs."""
        events, result = [], {}

        def emit(step, state, message, **data):
            events.append((step, state))
            result.update(data)

        checks = {"forecast_count": 1}
        trace = dict(actions=[], login="ChatGPT", empty_workdir=True, elapsed_s=1.5,
                     usage=dict(input_tokens=20, output_tokens=5, cached_input_tokens=0))
        records = {
            "designer": dict(title="title", question="question", evidence="example",
                             deliverables="report", private_motivation="private"),
            "reference": dict(status="repair" if early_return else "ready", reason="example"),
            "solver": dict(method="constant", title="a solution"),
            "audit": dict(route="expert_needed", finding="test"),
        }

        def fake_pilot(folder, *, live, through, evaluate):
            self.assertEqual((live, through, evaluate), (True, "audit", False))
            early = np.array([[1., 1., 1., 1.], [2., 2., 2., 2.]])
            brief, reason = pilot.prepare(folder, early, np.array([3.]), live)
            guide = pilot.reference(folder, brief, reason, early, live)
            if guide["status"] != "ready":
                return dict(route="return_to_designer", reason=guide["reason"])
            answer = pilot.solve(folder, brief, early, live)
            verdict = pilot.audit(folder, brief, guide, answer, {}, checks, live)
            if fifth:
                workflow.ask(folder, "audit", "", {}, {}, True)
            return verdict

        with ExitStack() as stack:
            root = Path(stack.enter_context(tempfile.TemporaryDirectory(dir=server.ROOT / ".runtime/tmp")))
            (root / "002").mkdir()
            stack.enter_context(patch.object(server, "RUNS", root))
            stack.enter_context(patch("subprocess.run", side_effect=AssertionError("CLI prohibited")))
            stack.enter_context(patch.object(pilot, "run", side_effect=fake_pilot))
            stack.enter_context(patch.object(workflow, "quantify", return_value={}))
            stack.enter_context(patch.object(role, "read", side_effect=lambda p: checks if p.name == "checks.json" else trace))
            calls = stack.enter_context(patch.object(role, "ask", side_effect=lambda p, key, *args: records[key]))
            if fifth:
                with self.assertRaisesRegex(ValueError, "Unexpected role"):
                    server.run_workflow("live", "002", emit)
            else:
                server.run_workflow("live", "002", emit)
            self.assertEqual(calls.call_count, 2 if early_return else 4)
        return events, result

    def test_live_simulation_stops_at_audit(self):
        events, result = self.simulated_run()
        self.assertEqual(result["route"], "expert_needed")
        self.assertEqual(result["usage"]["calls"], 4)
        self.assertEqual(result["checks"]["forecast_count"], 1)
        for step in ("score", "blind", "repair"):
            self.assertIn((step, "skipped"), events)
            self.assertNotIn(step, result)

    def test_reference_can_stop_the_run(self):
        events, result = self.simulated_run(early_return=True)
        self.assertIn(("solver", "skipped"), events)
        self.assertIn(("audit", "skipped"), events)
        self.assertEqual(result["route"], "return_to_designer")
        self.assertEqual(result["usage"]["calls"], 2)

    def test_fifth_call_is_blocked(self):
        self.simulated_run(fifth=True)


if __name__ == "__main__":
    unittest.main()

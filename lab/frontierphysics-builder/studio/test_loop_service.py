"""Local-only service checks. The spawned test process always supplies a fake loop engine."""
from concurrent.futures import ThreadPoolExecutor
from functools import partial
import multiprocessing
import os
from pathlib import Path
import sys
import tempfile
import threading
import time
from types import SimpleNamespace
import unittest
from unittest.mock import MagicMock, patch

import launch
import server


def setUpModule():
    (server.ROOT / ".runtime/tmp").mkdir(parents=True, exist_ok=True)


EVENTS = [
    dict(seq=1, case="A", round=1, step="solve", state="running", detail={}),
    dict(seq=2, case="A", round=1, step="solve", state="done", detail={"output": ["示例"]}),
    dict(seq=3, case="B", round=2, step="new_step", state="done", detail={"ok": True}),
]


def simulated_worker(mode, run, pipe, *, root, resume):
    """Runs inside the service's real spawn/Pipe boundary with no CLI or project data."""
    server.LOOP_RUNS = root
    os.environ.update(OPENAI_API_KEY="fake", CODEX_API_KEY="fake")

    def execute(directory, *, live, notify):
        assert directory == root / ("002" if live else "001")
        assert live is (mode == "loop_live")
        assert str(server.LOOP) in sys.path and sys.dont_write_bytecode
        assert all(os.environ[k] == str(server.ROOT / ".runtime/tmp") for k in ("TEMP", "TMP", "TMPDIR"))
        assert not {"OPENAI_API_KEY", "CODEX_API_KEY"}.intersection(os.environ)
        notify(EVENTS[0])
        if not resume.wait(15):
            raise RuntimeError("Test did not release the worker")
        for event in EVENTS[1:]:
            notify(event)
        return {"live": live, "n": len(EVENTS)}

    with patch.dict(sys.modules, engine=SimpleNamespace(execute=execute)), \
            patch("subprocess.run", side_effect=AssertionError("CLI prohibited")):
        server.worker(mode, run, pipe)


class LoopService(unittest.TestCase):
    def setUp(self):
        temp = self.enterContext(tempfile.TemporaryDirectory(dir=server.ROOT / ".runtime/tmp"))
        self.runs = Path(temp) / "runs"
        self.enterContext(patch.object(server, "LOOP_RUNS", self.runs))
        self.enterContext(patch.object(server, "RUNS", Path(temp) / "v1"))
        self.studio = server.Studio()
        self.verify = dict(mode="loop_verify", nonce=self.studio.nonce)
        self.live = dict(mode="loop_live", nonce=self.studio.nonce, confirm="START_BLIND_LOOP")

    def wait_for(self, condition):
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            state = self.studio.snapshot()
            if condition(state):
                return state
            time.sleep(0.02)
        self.fail(str(self.studio.snapshot()))

    def test_streaming_replay_and_simulated_live(self):
        (self.runs / "001").mkdir(parents=True)
        collect = self.studio.collect
        for request, run in ((self.verify, "001"), (self.live, "002")):
            resume = multiprocessing.get_context("spawn").Event()
            worker = partial(simulated_worker, root=self.runs, resume=resume)

            def simulate(mode, number):
                with patch.object(server, "worker", worker):
                    collect(mode, number)

            with self.subTest(run=run), patch.object(self.studio, "collect", simulate):
                code, start = self.studio.start(request)
                self.assertEqual((code, start["run"], start["status"]), (202, run, "running"))
                self.assertTrue(start["loop_support"])
                self.assertEqual(start["result"], {"loop_events": []})
                try:
                    state = self.wait_for(lambda s: s["result"]["loop_events"] or s["status"] != "running")
                    self.assertEqual(state["result"], {"loop_events": EVENTS[:1]})
                    self.assertEqual(state["step"], "solve")
                    state["result"]["loop_events"].clear()
                    self.assertEqual(self.studio.start(self.live)[0], 409)
                    self.assertEqual(self.studio.start(dict(self.verify, mode="verify"))[0], 409)
                finally:
                    resume.set()
                end = self.wait_for(lambda s: s["status"] != "running")
                self.assertEqual(end["status"], "done", end["error"])
                self.assertEqual(end["result"], dict(loop_events=EVENTS, loop_summary={"live": run == "002", "n": 3}))
                self.assertEqual(sorted(p.name for p in self.runs.iterdir()), ["001"] if run == "001" else ["001", "002"])
                self.assertFalse(server.RUNS.exists())

    def test_invalid_requests_never_allocate_or_start(self):
        with patch.object(server.threading.Thread, "start") as start:
            for obj in (dict(self.live, nonce="wrong"), dict(self.live, confirm=True),
                        dict(self.live, confirm=server.CONFIRM), dict(self.live, mode="live"),
                        dict(self.verify, mode="loop_live"), dict(self.verify, nonce="过期")):
                self.assertEqual(self.studio.start(obj)[0], 403)
            for obj in (dict(self.verify, confirm=server.LOOP_CONFIRM), dict(self.live, run="002"),
                        dict(self.verify, mode=[]), dict(self.verify, path="../v1"), dict(self.verify, live=True)):
                self.assertEqual(self.studio.start(obj)[0], 400)
            start.assert_not_called()
        self.assertFalse(self.runs.exists())
        self.assertEqual(self.studio.snapshot()["status"], "idle")

    def test_atomic_numbers_and_missing_parent(self):
        with patch.object(server.threading.Thread, "start"):
            code, body = self.studio.start(self.live)
        self.assertEqual((code, body["run"]), (202, "002"))
        (self.runs / "009").mkdir()
        with ThreadPoolExecutor(max_workers=6) as pool:
            numbers = list(pool.map(server.reserve_run, [self.runs] * 12))
        self.assertEqual(sorted(numbers), [f"{i:03d}" for i in range(10, 22)])
        self.assertFalse(server.RUNS.exists())

    def test_bad_directory_cannot_call_engine_or_create_archive(self):
        engine = MagicMock()
        with patch.dict(sys.modules, engine=engine):
            with self.assertRaises(ValueError):
                server.run_loop("loop_verify", "001", MagicMock())
            self.assertFalse(self.runs.exists())
            (self.runs / "001").mkdir(parents=True)
            (self.runs / "002" / "occupied").mkdir(parents=True)
            for mode, run in (("loop_verify", "002"), ("loop_live", "001"), ("loop_live", "002"),
                              ("loop_live", "../003"), ("loop_live", "003"), ("live", "001")):
                with self.assertRaises(ValueError):
                    server.run_loop(mode, run, MagicMock())
            engine.execute.assert_not_called()

    def test_reservation_failure_does_not_start_or_leak_diagnostics(self):
        with patch.object(server, "reserve_run", side_effect=PermissionError("private detail")), \
                patch.object(server.threading.Thread, "start") as start:
            code, response = self.studio.start(self.live)
            self.assertEqual(code, 500)
            self.assertNotIn("private detail", str(response))
            start.assert_not_called()
        self.assertEqual(self.studio.snapshot()["status"], "idle")

    def test_single_event_payloads_and_redacted_failures(self):
        (self.runs / "001").mkdir(parents=True)
        (self.runs / "002").mkdir()
        for mode, run in (("loop_live", "002"), ("loop_verify", "001")):
            for invalid in (None, float("nan"), "exception"):
                def execute(directory, *, live, notify):
                    notify(EVENTS[0])
                    if invalid == "exception":
                        raise RuntimeError("private detail")
                    return None if invalid is None else {"value": invalid}

                pipe = MagicMock()
                with patch.dict(sys.modules, engine=SimpleNamespace(execute=execute)), patch.dict(os.environ), \
                        patch.object(sys, "path", sys.path.copy()), patch.object(sys, "dont_write_bytecode", True):
                    server.worker(mode, run, pipe)
                first, last = [c.args[0] for c in pipe.send.call_args_list]
                self.assertEqual(first[3], {"loop_event": EVENTS[0]})
                self.assertEqual(last[:2], ("solve", "error"))
                self.assertNotIn("private detail", str(last))
                self.assertEqual(last[3], {})

    def test_launch_requires_matching_page_and_loop_support(self):
        page = MagicMock()
        page.read_bytes.return_value = b"<title>Example</title>"
        http = self.enterContext(server.create_server(port=0, page=page))
        threading.Thread(target=http.serve_forever, args=(0.02,), daemon=True).start()
        self.addCleanup(http.shutdown)
        with patch.object(server, "PAGE", http.page):
            self.assertTrue(launch.installed(http.server_port))
            legacy = http.studio.snapshot()
            del legacy["loop_support"]
            with patch.object(http.studio, "snapshot", return_value=legacy):
                self.assertFalse(launch.installed(http.server_port))
        with patch.object(server, "PAGE") as updated:
            updated.read_bytes.return_value = b"<title>Changed</title>"
            self.assertFalse(launch.installed(http.server_port))
        self.assertEqual(http.studio.snapshot()["status"], "idle")


if __name__ == "__main__":
    unittest.main()

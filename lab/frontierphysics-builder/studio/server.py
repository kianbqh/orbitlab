"""Local FrontierPhysics Studio. Serving the page never starts a research run."""
import argparse
from contextlib import ExitStack, contextmanager, redirect_stderr, redirect_stdout
from copy import deepcopy
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import math
import multiprocessing
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import threading
import time


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
V1 = HERE.parent / "v1"
RUNS = V1 / "runs"
LOOP = HERE.parent / "loop"
LOOP_RUNS = LOOP / "runs"
LOOP_MODES = ("loop_verify", "loop_live")
PAGE = ROOT / "output" / "FrontierPhysics-Studio.html"
HOST = "127.0.0.1"
CONFIRM = "USE_CODEX_PLAN"
LOOP_CONFIRM = "START_BLIND_LOOP"


def reserve_run(root=None):
    """Reserve a new folder atomically, including when two local servers coexist."""
    if root is None:
        root = RUNS
    ids = [int(p.name) for p in root.iterdir() if re.fullmatch(r"[0-9]{1,9}", p.name)]
    n = max(ids + [1]) + 1
    while n < 10**9:
        path = root / f"{n:03d}"
        try:
            path.mkdir()
            return path.name
        except FileExistsError:
            n += 1
    raise OSError("No available run number")


def compare_only(file, text):
    """Replacement for v1's create-if-missing freeze function during replay."""
    from role import sha
    raw = file.read_bytes()
    if raw != text.encode("utf-8"):
        raise ValueError("Evidence differs")
    return sha(raw)


@contextmanager
def replace(module, name, value):
    original = getattr(module, name)
    setattr(module, name, value)
    try:
        yield
    finally:
        setattr(module, name, original)


def run_workflow(mode, run, emit):
    """Run in an isolated process. Forward only outputs intended for the reader."""
    import pilot
    import role
    import study
    import workflow

    live = mode == "live"
    path = RUNS / run
    if not __debug__:
        raise RuntimeError("Assertions disabled")
    if live:
        if not re.fullmatch(r"[0-9]{3,9}", run) or int(run) < 2 or any(path.iterdir()):
            raise ValueError("Expected a fresh run")
    elif mode != "verify" or run != "001":
        raise ValueError("Unknown replay")

    roles = {}
    stages = iter(("designer", "reference", "solver", "audit"))

    def ask(folder, name, instruction, evidence, fields, enabled=False):
        # Enforce the call budget before any CLI invocation, even on workflow changes.
        if folder != path or name != next(stages, None) or enabled is not live:
            raise ValueError("Unexpected role request")
        return role.ask(folder, name, instruction, evidence, fields, enabled)

    def stage(name, function, message):
        def invoke(*args, **kwargs):
            artifacts = {"checks": role.read(path / "submission/checks.json")} if name == "audit" else {}
            emit(name, "running", message, **artifacts)
            output = function(*args, **kwargs)
            record = role.read(path / "trace" / (name + ".json"))
            usage = {k: record["usage"][k] for k in ("input_tokens", "output_tokens", "cached_input_tokens")}
            if any(type(v) is not int or v < 0 for v in usage.values()):
                raise ValueError("Invalid recorded usage")
            if record["actions"] or not record["empty_workdir"] or record["login"] != "ChatGPT":
                raise ValueError("Role isolation check failed")
            seconds = record["elapsed_s"]
            if not math.isfinite(seconds) or seconds < 0:
                raise ValueError("Invalid recorded duration")
            roles[name] = dict(usage, elapsed_s=seconds)
            totals = {k: sum(r[k] for r in roles.values()) for k in usage}
            totals.update(calls=len(roles), elapsed_s=round(sum(r["elapsed_s"] for r in roles.values()), 2))
            if name == "designer":
                data = {"assignment": output[0]["assignment"]}
                detail = "公开问题与交付要求已生成" if live else "公开题面与出题记录一致"
            elif name == "reference":
                data = {"reference": output}
                detail = "可行性检查通过" if output["status"] == "ready" else "参考分析要求退回出题"
            elif name == "solver":
                data = {"answer": output}
                detail = "已取得试做稿和方法选择"
            else:
                data = {"audit": output, "route": output["route"]}
                detail = "审核建议已记录"
            emit(name, "done", detail, roles=dict(roles), usage=totals, **data)
            return output
        return invoke

    prepare = stage("designer", pilot.prepare, "调用出题角色" if live else "核对出题输入和已存回答")
    audit = stage("audit", pilot.audit, "调用审核角色" if live else "复核审核依据与原始意见")

    def after_split(folder, early, dates, enabled):
        facts = study.manifest(early, dates)
        emit("source", "done", f"原表校验通过，开发 {len(early)} 条，留出 {len(dates)} 条", source=facts)
        return prepare(folder, early, dates, enabled)

    def before_score(*args):
        if live:
            raise ValueError("No live evaluation")
        emit("score", "running", "复算已揭晓的 001 留出分数和独立重建误差")
        return final_check(*args)

    final_check = pilot.final_check
    with ExitStack() as stack:
        for module in (study, workflow):
            stack.enter_context(replace(module, "ask", ask))
        if not live:
            stack.enter_context(replace(pilot, "freeze", compare_only))
        for key, function in (
            ("prepare", after_split),
            ("reference", stage("reference", pilot.reference, "计算开发集诊断并检查题目可行性")),
            ("solve", stage("solver", pilot.solve, "从公开材料试做" if live else "核对公开输入和原试做稿")),
            ("audit", audit),
            ("final_check", before_score),
        ):
            stack.enter_context(replace(pilot, key, function))
        outcome = pilot.run(path, live=live, through="audit", evaluate=not live)

    if live:
        if outcome["route"] == "return_to_designer":
            emit("solver", "skipped", "参考分析退回，未启动试做", route=outcome["route"], reason=outcome["reason"])
            emit("audit", "skipped", "没有试做稿，未启动审核")
        emit("score", "skipped", "新试跑不揭晓留出成绩")
        emit("blind", "skipped", "不新增盲审调用")
        emit("repair", "skipped", "新试跑停在审核或退回环节")
        return

    if "rmse_mps" not in outcome:
        raise ValueError("Archived workflow did not reach scoring")
    import verify
    report = verify.fresh_report()
    compare_only(path / "review/recheck.json", pilot.serial(report))
    if report["independent_heldout_rmse"] != outcome["rmse_mps"]:
        raise ValueError("Score disagreement")
    emit("score", "done", f"独立复核一致，RMSE {outcome['rmse_mps']:.4f} m/s", score=outcome, recheck=report)

    emit("blind", "running", "重建两份匿名材料，核对盲审记录和封存摘要")
    reviews = verify_reviews()
    emit("blind", "done", f"{sum(map(len, reviews.values()))} 份盲审记录复核一致", **reviews)

    emit("repair", "running", "重算修订案例和 102 个选期窗口并核对存档")
    import repair
    import sweep
    checks = repair.run(require_existing=True)["checks"]
    points = sum(len(v) for v in sweep.verify()["series"].values())
    emit("repair", "done", "修订复算与全部选期窗口一致", repair=checks, sweep_points=points)


def verify_reviews():
    """Only replay completed review sets. Never initiate missing reviews."""
    import blind_review
    import role
    mapping = role.read(blind_review.OUT / "restricted/mapping.json")
    if len(mapping) != 2 or any(not re.fullmatch(r"[0-9]{3}", code) for code in mapping):
        raise ValueError("Invalid review codes")

    def summary(folder):
        reveal = role.read(folder / "reveal.json")
        return {k: dict(period_fit=v["period_fit"], decision=v["review"]["decision"]) for k, v in reveal.items()}

    second = (HERE / "evidence/review-02/reveal.json").is_file()
    if second:
        import review_ablation
    with replace(blind_review, "freeze", compare_only):
        blind_review.run(False)
        reviews = {"blind": summary(blind_review.OUT)}
        if second:
            with replace(review_ablation, "freeze", compare_only):
                review_ablation.run(False)
            reviews["blind2"] = summary(review_ablation.OUT)
    return reviews


def run_loop(mode, run, emit):
    """Replay only 001, or pass an empty, independently reserved directory to the engine."""
    if not __debug__:
        raise RuntimeError("Assertions disabled")
    live = mode == "loop_live"
    if live:
        if not re.fullmatch(r"[0-9]{3,9}", run) or int(run) < 2:
            raise ValueError("Expected a fresh loop run")
    elif mode != "loop_verify" or run != "001":
        raise ValueError("Unknown loop replay")
    path = LOOP_RUNS / run
    if not path.is_dir() or path.resolve() != LOOP_RUNS.resolve() / run or (live and any(path.iterdir())):
        raise ValueError("Invalid loop directory")

    import engine

    def notify(event):
        step, state = event["step"], event["state"]
        if not isinstance(step, str) or not step or state not in ("running", "done"):
            raise ValueError("Invalid loop event")
        emit(step, state, "步骤执行中" if state == "running" else "步骤完成", loop_event=event)

    summary = engine.execute(path, live=live, notify=notify)
    if not isinstance(summary, dict):
        raise ValueError("Invalid loop summary")
    emit("loop", "done", "闭环运行完成" if live else "闭环复核完成", loop_summary=summary)


def error_text(exc, step, mode):
    if isinstance(exc, ModuleNotFoundError):
        return "缺少运行模块，请使用项目的 Python 3.11 环境并检查脚本与 NumPy。"
    if str(exc) == "Assertions disabled":
        return "离线核对需要启用断言，请去掉 Python 的 -O 选项。"
    if mode == "loop_verify":
        return "闭环复核失败，请检查 001 的记录是否齐全、内容是否一致。未改写存档。"
    if step == "source" and mode != "loop_live":
        return "原表或切分校验失败，请检查项目内的 CLS 原表 cfa.txt 及运行目录。"
    if mode == "verify":
        return "复核失败，请检查当前步骤的冻结文件是否齐全、内容是否一致。未改写存档。"
    if str(exc) == "Codex CLI missing":
        return "找不到 Codex CLI，请检查安装和命令路径。"
    if str(exc).startswith("ChatGPT sign-in not confirmed"):
        return "未确认 ChatGPT 登录，请先在 Codex CLI 登录。没有切换至 API。"
    if isinstance(exc, subprocess.TimeoutExpired):
        return "Codex 调用超时，已停止。部分调用可能已消耗额度，请检查本轮记录。"
    return "试跑中断，请检查当前角色记录、Codex 登录和可用额度。未自动重试。"


def worker(mode, run, pipe):
    step = "loop" if mode in LOOP_MODES else "source"

    def emit(key, state, message, **data):
        nonlocal step
        json.dumps(data, allow_nan=False)
        step = key
        pipe.send((key, state, message, data))

    # Suppress all raw CLI diagnostics and archived prompts in this process.
    with pipe, redirect_stdout(None), redirect_stderr(None):
        try:
            sys.path[:0] = [str(V1), str(HERE)]
            sys.dont_write_bytecode = True
            os.environ["OPENBLAS_NUM_THREADS"] = "1"
            (ROOT / ".runtime/tmp").mkdir(parents=True, exist_ok=True)
            for name in ("TEMP", "TMP", "TMPDIR"):
                os.environ[name] = str(ROOT / ".runtime/tmp")
            if mode in LOOP_MODES:
                sys.path.insert(0, str(LOOP))
                for name in ("OPENAI_API_KEY", "CODEX_API_KEY"):
                    os.environ.pop(name, None)
                run_loop(mode, run, emit)
            else:
                run_workflow(mode, run, emit)
            pipe.send(None)
        except Exception as exc:
            emit(step, "error", error_text(exc, step, mode))


class Studio:
    def __init__(self):
        self.nonce = secrets.token_urlsafe(32)
        self.lock = threading.Lock()
        self.state = dict(nonce=self.nonce, loop_support=True, status="idle", mode="verify", run="001",
                          step="", events=[], result={}, error="")

    def snapshot(self):
        with self.lock:
            return deepcopy(self.state)

    def start(self, request):
        nonce = request.get("nonce")
        if not isinstance(nonce, str) or not nonce.isascii() or not secrets.compare_digest(nonce, self.nonce):
            return 403, {"error": "会话已失效，请刷新页面。"}
        mode = request.get("mode")
        if mode not in ("verify", "live", *LOOP_MODES):
            return 400, {"error": "仅接受规定的运行方式和字段。"}
        confirmation = {"live": CONFIRM, "loop_live": LOOP_CONFIRM}.get(mode)
        if confirmation and request.get("confirm") != confirmation:
            return 403, {"error": "新试跑必须再次确认使用 ChatGPT 额度。"}
        expected = {"nonce", "mode", "confirm"} if confirmation else {"nonce", "mode"}
        if request.keys() != expected:
            return 400, {"error": "仅接受规定的运行方式和字段。"}
        with self.lock:
            if self.state["status"] == "running":
                return 409, {"error": "已有任务在运行，请等本轮结束。"}
            try:
                if mode == "loop_live":
                    LOOP_RUNS.mkdir(exist_ok=True)
                    run = reserve_run(LOOP_RUNS)
                else:
                    run = reserve_run() if mode == "live" else "001"
            except OSError:
                return 500, {"error": "无法为新试跑预留独立目录，请检查可写空间。"}
            self.started = time.monotonic()
            loop = mode in LOOP_MODES
            step = "loop" if loop else "source"
            self.state.update(status="running", mode=mode, run=run, step=step, events=[],
                              result={"loop_events": []} if loop else {}, error="")
            self.record(step, "running", "启动独立进程，准备闭环流程" if loop else "启动独立进程，核验 CLS 原表和时间切分")
            try:
                threading.Thread(target=self.collect, args=(mode, run), daemon=True).start()
            except RuntimeError:
                self.record(step, "error", "无法启动后台任务，请检查可用系统资源。")
                self.state["status"] = "error"
                return 503, {"error": self.state["error"]}
            return 202, deepcopy(self.state)

    def record(self, step, state, message, data=None):
        if state != "skipped":
            self.state["step"] = step
        self.state["events"].append(dict(step=step, state=state, message=message,
                                         elapsed_s=round(time.monotonic() - self.started, 3)))
        if data and "loop_event" in data:
            self.state["result"]["loop_events"].append(data["loop_event"])
        elif data:
            self.state["result"].update(data)
        if state == "error":
            self.state["error"] = message

    def collect(self, mode, run):
        success = False
        try:
            ctx = multiprocessing.get_context("spawn")
            receiver, sender = ctx.Pipe(duplex=False)
            child = ctx.Process(target=worker, args=(mode, run, sender))
            with receiver, sender:
                child.start()
                sender.close()
                try:
                    while True:
                        item = receiver.recv()
                        if item is None:
                            success = True
                            break
                        with self.lock:
                            self.record(*item)
                        if item[1] == "error":
                            break
                finally:
                    child.join()
                    success = success and child.exitcode == 0
                    child.close()
        except Exception:
            success = False
        finally:
            with self.lock:
                if not success and not self.state["error"]:
                    self.record(self.state["step"], "error", "运行进程意外停止，请检查项目环境及该轮记录。")
                self.state["status"] = "done" if success else "error"


def unique_fields(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("Duplicate field")
    return obj


class Handler(BaseHTTPRequestHandler):
    server_version = "Studio"
    sys_version = ""
    timeout = 5

    def log_message(self, *args):
        pass

    def send_error(self, code, *args, **kwargs):
        self.reply(code, {"error": "请求不受支持。"})

    def reply(self, code, data):
        html = isinstance(data, bytes)
        body = data if html else json.dumps(data, ensure_ascii=False, allow_nan=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ("text/html" if html else "application/json") + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; "
                         "form-action 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; "
                         "connect-src 'self'; img-src data: blob:; font-src data:")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def trusted(self):
        hosts = self.headers.get_all("Host", [])
        origins = self.headers.get_all("Origin", [])
        if len(hosts) != 1 or hosts[0] not in (f"{HOST}:{self.server.server_port}", f"localhost:{self.server.server_port}"):
            return False
        if self.command == "GET" and self.path == "/" and not origins:
            return True
        if self.headers.get("Sec-Fetch-Site") not in (None, "none", "same-origin"):
            return False
        return origins == ["http://" + hosts[0]] or (not origins and self.command == "GET")

    def do_GET(self):
        if not self.trusted():
            return self.send_error(403)
        if self.path == "/api/state":
            return self.reply(200, self.server.studio.snapshot())
        if self.path != "/":
            return self.send_error(404)
        try:
            page = self.server.page.read_bytes()
        except OSError:
            return self.reply(503, {"error": "找不到工作台页面，请先生成 HTML 文件。"})
        self.reply(200, page)

    def do_POST(self):
        if not self.trusted():
            return self.send_error(403)
        if self.path != "/api/start":
            return self.send_error(404)
        if len(self.headers.get_all("Content-Type", [])) != 1 or self.headers.get_content_type() != "application/json":
            return self.send_error(415)
        lengths = self.headers.get_all("Content-Length", [])
        if "Transfer-Encoding" in self.headers or len(lengths) != 1 or not re.fullmatch(r"[0-9]{1,4}", lengths[0]):
            return self.send_error(400)
        size = int(lengths[0])
        if size > 1024:
            return self.send_error(413)
        try:
            body = self.rfile.read(size)
            obj = json.loads(body.decode("utf-8"), object_pairs_hook=unique_fields)
            if len(body) != size or not isinstance(obj, dict):
                return self.send_error(400)
        except (ValueError, RecursionError):
            return self.send_error(400)
        self.reply(*self.server.studio.start(obj))


def create_server(port=18765, page=PAGE):
    server = ThreadingHTTPServer((HOST, port), Handler)
    server.studio = Studio()
    server.page = page
    return server


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=18765)
    args = parser.parse_args()
    if not 0 <= args.port <= 65535:
        parser.error("port must be between 0 and 65535")
    with create_server(args.port) as server:
        print(f"http://{HOST}:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

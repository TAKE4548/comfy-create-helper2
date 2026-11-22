"""Lane B runner: real browser <-> real backend (FastAPI) <-> temporary SQLite.

Lane B only. This is not Gate 3. Run triggers (approved 2026-11-21): API/DB changes, changes to
the frontend API/WS client or the Vite proxy, changes to the backend startup configuration,
E2E infrastructure changes, and before a release.

By default the backend binds an available ephemeral port on 127.0.0.1 (never 8000 or 5173) and
passes SYSTEM_BASE_URL=http://127.0.0.1:<port> to Playwright. Pass --port <N> (or --port=<N>) to
require a specific port; if that port is already in use or forbidden, the runner exits non-zero.
The backend runs with a temporary working directory, database, snapshot, log and frontend build
directory. External services (ComfyUI, LM Studio) point at a closed port so connections are
refused. Ports 8000 and 5173, the production db/ and frontend/dist are never used.
Exit code is Playwright's, or non-zero if setup fails.
"""

import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "frontend"
BACKEND = ROOT / "backend"
PYTHON = BACKEND / ".venv" / "Scripts" / "python.exe"
HOST = "127.0.0.1"
FORBIDDEN_PORTS = frozenset({8000, 5173})
READY_TIMEOUT_SECONDS = 90


def port_open(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        probe.settimeout(0.5)
        return probe.connect_ex((HOST, port)) == 0


def free_closed_port() -> int:
    """Reserve a free port and close it at once, so connections to it are refused."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind((HOST, 0))
        return int(sock.getsockname()[1])


def parse_runner_args(argv: list[str]) -> tuple[int | None, list[str]]:
    """Extract optional --port <N> / --port=<N> and return (port, remaining Playwright args)."""
    requested_port: int | None = None
    extra: list[str] = []
    idx = 0
    while idx < len(argv):
        arg = argv[idx]
        if arg == "--port":
            if idx + 1 >= len(argv):
                raise ValueError("--port requires a port number")
            raw_port = argv[idx + 1]
            idx += 2
        elif arg.startswith("--port="):
            raw_port = arg.split("=", 1)[1]
            idx += 1
        else:
            extra.append(arg)
            idx += 1
            continue

        try:
            parsed = int(raw_port)
        except ValueError as exc:
            raise ValueError(f"invalid --port value: {raw_port}") from exc
        if parsed < 1 or parsed > 65535:
            raise ValueError(f"--port out of range (1-65535): {parsed}")
        requested_port = parsed
    return requested_port, extra


def resolve_backend_port(requested_port: int | None) -> int:
    """Validate an explicit --port or allocate an available ephemeral port on 127.0.0.1."""
    if requested_port is not None:
        if requested_port in FORBIDDEN_PORTS:
            raise ValueError(f"port {requested_port} is forbidden for lane B")
        if port_open(requested_port):
            raise ValueError(f"port {requested_port} is already in use; stop the other process first")
        return requested_port

    for _ in range(16):
        candidate = free_closed_port()
        if candidate not in FORBIDDEN_PORTS and not port_open(candidate):
            return candidate
    raise RuntimeError("failed to allocate an available ephemeral port")


def stop_tree(proc: subprocess.Popen[bytes]) -> None:
    subprocess.run(["taskkill", "/T", "/F", "/PID", str(proc.pid)],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def health_ok(port: int) -> bool:
    try:
        with urllib.request.urlopen(f"http://{HOST}:{port}/health", timeout=2) as res:
            return bool(res.status == 200)
    except OSError:
        return False


def run(work_root: Path, port: int, extra: list[str]) -> int:
    (work_root / "work").mkdir()
    (work_root / "db").mkdir()
    dist = work_root / "dist"
    build = subprocess.run(
        ["npm.cmd", "exec", "--", "vite", "build", "--outDir", str(dist), "--emptyOutDir"],
        cwd=FRONTEND)
    if build.returncode != 0:
        print("frontend build failed", file=sys.stderr)
        return 1
    closed = free_closed_port()
    env = os.environ.copy()
    env.update({
        "DATABASE_URL": f"sqlite:///{(work_root / 'db' / 'lane_b.db').as_posix()}",
        "SNAPSHOT_DIR": str(work_root / "db" / "snapshots"),
        "LOG_DIR": str(work_root / "logs"),
        "FRONTEND_DIST_DIR": str(dist),
        "COMFY_URL": f"http://{HOST}:{closed}",
        "LLM_BASE_URL": f"http://{HOST}:{closed}/v1",
    })
    server_log = open(work_root / "server.log", "wb")
    server = subprocess.Popen(
        [str(PYTHON), "-u", "-m", "uvicorn", "app.main:app", "--loop", "asyncio:SelectorEventLoop",
         "--app-dir", str(BACKEND), "--host", HOST, "--port", str(port)],
        cwd=work_root / "work", env=env, stdout=server_log, stderr=subprocess.STDOUT)
    try:
        deadline = time.monotonic() + READY_TIMEOUT_SECONDS
        while not health_ok(port):
            if server.poll() is not None or time.monotonic() > deadline:
                print("backend did not become ready", file=sys.stderr)
                return 1
            time.sleep(0.5)
        pw_env = os.environ.copy()
        pw_env["SYSTEM_BASE_URL"] = f"http://{HOST}:{port}"
        return subprocess.run(
            ["npm.cmd", "exec", "--", "playwright", "test", "--config", "playwright.system.config.ts",
             *extra],
            cwd=FRONTEND, env=pw_env).returncode
    finally:
        stop_tree(server)
        server_log.close()


def main() -> int:
    try:
        requested_port, extra = parse_runner_args(sys.argv[1:])
        port = resolve_backend_port(requested_port)
    except (ValueError, RuntimeError) as exc:
        print(str(exc), file=sys.stderr)
        return 1

    work_root = Path(tempfile.mkdtemp(prefix="ps-lane-b-"))
    try:
        return run(work_root, port, extra)
    finally:
        shutil.rmtree(work_root, ignore_errors=True)
        if work_root.exists():
            print(f"failed to remove temporary directory: {work_root}", file=sys.stderr)


if __name__ == "__main__":
    sys.exit(main())

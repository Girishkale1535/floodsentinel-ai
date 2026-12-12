"""
FloodSentinel AI — Unified Application Runner
Launches both Backend (FastAPI/Uvicorn) and Frontend (Vite/React) concurrently
with real-time colored output and clean graceful shutdown.
"""

import os
import sys
import subprocess
import signal
import time
import threading
from pathlib import Path

ROOT_DIR = Path(__file__).parent.resolve()
BACKEND_DIR = ROOT_DIR / "backend"
FRONTEND_DIR = ROOT_DIR / "frontend"
VENV_DIR = BACKEND_DIR / ".venv"

# Virtual environment python resolution
if sys.platform == "win32":
    VENV_PYTHON = VENV_DIR / "Scripts" / "python.exe"
    VENV_SITE_PACKAGES = VENV_DIR / "Lib" / "site-packages"
    NPM_CMD = "npm.cmd"
else:
    VENV_PYTHON = VENV_DIR / "bin" / "python"
    VENV_SITE_PACKAGES = next((VENV_DIR / "lib").glob("python*/site-packages"), VENV_DIR / "lib")
    NPM_CMD = "npm"

processes = []


def _can_run_python(exe: Path) -> bool:
    """Return True if the given Python executable can be launched."""
    if not exe.exists():
        return False
    try:
        res = subprocess.run(
            [str(exe), "-c", "pass"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=10,
        )
        return res.returncode == 0
    except Exception:
        return False


def _read_pyvenv_home() -> Path | None:
    """Read the base interpreter directory from .venv/pyvenv.cfg."""
    cfg = VENV_DIR / "pyvenv.cfg"
    if not cfg.exists():
        return None
    for line in cfg.read_text(encoding="utf-8", errors="ignore").splitlines():
        if line.strip().lower().startswith("home"):
            _, _, val = line.partition("=")
            home_dir = Path(val.strip())
            candidate = home_dir / ("python.exe" if sys.platform == "win32" else "python3")
            if candidate.exists():
                return candidate
            candidate_alt = home_dir / "python"
            if candidate_alt.exists():
                return candidate_alt
    return None


def resolve_backend_runtime() -> tuple[str, dict]:
    """
    Resolve the Python executable and environment for the backend.
    Falls back to the base interpreter + venv site-packages if the venv
    launcher executable is blocked by Windows Application Control.
    """
    env = os.environ.copy()
    if _can_run_python(VENV_PYTHON):
        return str(VENV_PYTHON), env

    base_python = _read_pyvenv_home()
    python_exe = str(base_python) if base_python and _can_run_python(base_python) else sys.executable

    extra_paths = [str(BACKEND_DIR)]
    if VENV_SITE_PACKAGES.exists():
        extra_paths.append(str(VENV_SITE_PACKAGES))
    existing_pp = env.get("PYTHONPATH", "")
    if existing_pp:
        extra_paths.append(existing_pp)
    env["PYTHONPATH"] = os.pathsep.join(extra_paths)
    return python_exe, env


def stream_logs(pipe, prefix, color_code):
    try:
        for line in iter(pipe.readline, ''):
            if not line:
                break
            print(f"\033[{color_code}m[{prefix}]\033[0m {line.rstrip()}")
    except Exception:
        pass


def cleanup(sig=None, frame=None):
    print("\n\033[93m[FloodSentinel]\033[0m Shutting down all servers...")
    for p in processes:
        try:
            if sys.platform == "win32":
                subprocess.call(['taskkill', '/F', '/T', '/PID', str(p.pid)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            else:
                p.terminate()
        except Exception:
            pass
    print("\033[92m[FloodSentinel]\033[0m All processes terminated. Goodbye!")
    sys.exit(0)


def main():
    signal.signal(signal.SIGINT, cleanup)
    signal.signal(signal.SIGTERM, cleanup)

    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

    print("\033[96m" + "=" * 65 + "\033[0m")
    print("\033[96m       FloodSentinel AI - Flood Prediction & Evacuation Platform\033[0m")
    print("\033[96m" + "=" * 65 + "\033[0m\n")

    python_exe, backend_env = resolve_backend_runtime()

    print("\033[94m[Runner]\033[0m Starting FastAPI Backend on http://localhost:8000...")
    backend_proc = subprocess.Popen(
        [python_exe, "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8000", "--reload"],
        cwd=str(BACKEND_DIR),
        env=backend_env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding='utf-8',
        errors='replace',
        bufsize=1,
    )
    processes.append(backend_proc)

    t_backend = threading.Thread(target=stream_logs, args=(backend_proc.stdout, "BACKEND", "36"), daemon=True)
    t_backend.start()

    # Give backend a moment to boot
    time.sleep(1.5)

    print("\033[94m[Runner]\033[0m Starting Vite Frontend on http://localhost:5173...")
    frontend_proc = subprocess.Popen(
        [NPM_CMD, "run", "dev"],
        cwd=str(FRONTEND_DIR),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding='utf-8',
        errors='replace',
        bufsize=1,
    )
    processes.append(frontend_proc)

    t_frontend = threading.Thread(target=stream_logs, args=(frontend_proc.stdout, "FRONTEND", "35"), daemon=True)
    t_frontend.start()

    print("\n\033[92m[OK] Both services are running!\033[0m")
    print("  * Web Dashboard:    \033[94mhttp://localhost:5173\033[0m")
    print("  * Backend API:      \033[94mhttp://localhost:8000\033[0m")
    print("  * Swagger API Docs: \033[94mhttp://localhost:8000/docs\033[0m")
    print("\n\033[90mPress Ctrl+C at any time to stop all services.\033[0m\n")

    try:
        while True:
            time.sleep(0.5)
            # Check if any process terminated unexpectedly
            for p in processes:
                if p.poll() is not None:
                    print(f"\033[91m[Warning]\033[0m A service exited with code {p.returncode}")
                    cleanup()
    except KeyboardInterrupt:
        cleanup()


if __name__ == "__main__":
    main()

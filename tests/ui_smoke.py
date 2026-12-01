"""AsmLens UI smoke test.

Starts the FastAPI server against a real project, serves the frontend from
web/ with /api proxied, renders the page in headless Edge, and asserts that the
main view came up (project loaded, canvases present, no error banner).

Usage:
    python tests/ui_smoke.py [project_dir]

Exit code 0 = pass, 1 = fail.
"""
import json
import os
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
API_PORT = 8900
UI_PORT = 8901
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
DEFAULT_PROJECT = Path(r"D:\cursor_workspace\asmlens_delivery\arth_20261116\bundle_asmlens_bundle_20261129_220936\project")


class Proxy(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(WEB), **kw)

    def log_message(self, *a):
        pass

    def do_GET(self):
        if self.path.startswith("/api"):
            url = f"http://127.0.0.1:{API_PORT}{self.path}"
            try:
                with urllib.request.urlopen(url, timeout=60) as r:
                    data = r.read()
                self.send_response(r.status)
                self.send_header("Content-Type", r.headers.get("Content-Type", "application/json"))
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
            except Exception as exc:  # noqa: BLE001
                self.send_response(502)
                self.end_headers()
                self.wfile.write(str(exc).encode())
            return
        if self.path.startswith("/static/"):
            self.path = self.path[len("/static"):]
        return super().do_GET()


def wait_health(timeout=90):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{API_PORT}/api/health", timeout=2) as r:
                return json.loads(r.read())
        except Exception:
            time.sleep(0.5)
    return None


def main() -> int:
    project = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_PROJECT
    if not project.is_dir():
        print(f"FAIL: project not found: {project}")
        return 1

    env = dict(os.environ)
    env["PYTHONPATH"] = str(ROOT / "server")
    api = subprocess.Popen(
        [sys.executable, "-m", "asmlens", "serve", "-p", str(project),
         "--host", "127.0.0.1", "--port", str(API_PORT)],
        cwd=str(ROOT), env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    httpd = None
    try:
        health = wait_health()
        if not health:
            print("FAIL: server did not become healthy")
            return 1

        httpd = ThreadingHTTPServer(("127.0.0.1", UI_PORT), Proxy)
        threading.Thread(target=httpd.serve_forever, daemon=True).start()

        out = Path(tempfile.mkdtemp(prefix="asmlens_smoke_"))
        shot = out / "main.png"
        dom_file = out / "dom.html"

        subprocess.run([
            EDGE, "--headless=new", "--disable-gpu", "--disable-http-cache",
            "--window-size=1400,950", "--virtual-time-budget=20000",
            f"--screenshot={shot}", f"http://127.0.0.1:{UI_PORT}/",
        ], capture_output=True, text=True, timeout=180)

        dom = subprocess.run([
            EDGE, "--headless=new", "--disable-gpu", "--disable-http-cache",
            "--virtual-time-budget=20000", "--dump-dom", f"http://127.0.0.1:{UI_PORT}/",
        ], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=180).stdout
        dom_file.write_text(dom, encoding="utf-8")

        checks = []
        proj = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{API_PORT}/api/project", timeout=30).read())
        checks.append(("project loaded", not proj.get("empty")))
        checks.append(("chromosomes present", len(proj.get("chromosomes") or []) > 0))
        checks.append(("overview canvas", 'id="overviewQuery"' in dom))
        checks.append(("track host", 'id="tracks"' in dom))
        checks.append(("canvases >= 2", dom.count("<canvas") >= 2))
        checks.append(("no load error", "加载失败" not in dom))
        checks.append(("screenshot created", shot.is_file() and shot.stat().st_size > 20000))

        print(f"artifacts: {out}")
        failed = [name for name, ok in checks if not ok]
        for name, ok in checks:
            print(("PASS  " if ok else "FAIL  ") + name)
        return 0 if not failed else 1
    finally:
        if httpd:
            httpd.shutdown()
        api.terminate()
        try:
            api.wait(timeout=10)
        except Exception:
            api.kill()


if __name__ == "__main__":
    raise SystemExit(main())

"""Runs the tests in headless Edge or Chrome and prints the result.
Usage: python tests/run.py"""
import functools, http.server, pathlib, shutil, subprocess, sys, tempfile, threading

here = pathlib.Path(__file__).parent
sys.path.insert(0, str(here.parent))
import build

found = [shutil.which(n) for n in ("msedge", "chrome", "chromium", "google-chrome")] + [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
]
exe = next((p for p in found if p and pathlib.Path(p).exists()), None)
if not exe:
    sys.exit("No Edge or Chrome found.")

tests = "\n".join((here / n).read_text(encoding="utf-8") for n in ("solutions.js", "tests.js"))
html = ("<!doctype html><meta charset=utf-8><title>Heist School tests</title><body>" + build.scripts(["../src/sql.js"] + build.CORE)
        + "<script>\n" + build.safe(tests) + "</script>").encode()
PARTS = 2  # separate browsers, each taking half the jobs
results, done = {}, threading.Event()


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200); self.send_header("Content-Type", "text/html; charset=utf-8"); self.end_headers(); self.wfile.write(html)

    def do_POST(self):
        results[self.path] = self.rfile.read(int(self.headers["Content-Length"])).decode()
        self.send_response(200); self.end_headers()
        if len(results) == PARTS: done.set()

    def log_message(self, *a): pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    procs = [subprocess.Popen([exe, "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
                               "--disable-sync", "--disable-background-networking", "--disable-component-update", f"--user-data-dir={tmp}/{i}",
                               f"http://127.0.0.1:{server.server_port}/?part={i}&of={PARTS}"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
             for i in range(PARTS)]
    ok = done.wait(60)
    for p in procs: p.terminate()
    for p in procs: p.wait(10)
sys.stdout.reconfigure(encoding="utf-8")
for k in sorted(results): print(results[k])
if not ok:
    sys.exit("Some tests never finished (a script error on the page?).")
sys.exit(1 if any("FAILED" in r for r in results.values()) else 0)

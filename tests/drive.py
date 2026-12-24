"""A tiny remote control for headless Edge or Chrome (real mouse and keyboard events), standard library only."""
import atexit, base64, json, os, pathlib, shutil, socket, struct, subprocess, tempfile, threading, time, urllib.request

PATHS = [shutil.which(n) for n in ("msedge", "chrome", "chromium", "google-chrome")] + [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
]


class Drive:
    def __init__(self, url, width=1440, height=900, reduced=False, limit=35):
        exe = next(p for p in PATHS if p and pathlib.Path(p).exists())
        self.tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.proc = subprocess.Popen([exe, "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
                                      "--disable-sync", "--disable-background-networking", "--disable-component-update", "--remote-debugging-port=0",
                                      f"--user-data-dir={self.tmp.name}", f"--window-size={width},{height}", "about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        # Whatever goes wrong, never outlive the limit, and never leave a browser running.
        atexit.register(self._kill)
        self.guard = threading.Timer(limit, self._give_up); self.guard.daemon = True; self.guard.start()
        port_file = pathlib.Path(self.tmp.name, "DevToolsActivePort")
        for _ in range(100):
            if port_file.exists() and port_file.read_text().strip(): break
            time.sleep(0.1)
        port = int(port_file.read_text().split()[0])
        for _ in range(50):
            tabs = [t for t in json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/json")) if t["type"] == "page"]
            if tabs: break
            time.sleep(0.1)
        self.sock = socket.create_connection(("127.0.0.1", port), timeout=20)
        path = tabs[0]["webSocketDebuggerUrl"].split(str(port), 1)[1]
        key = base64.b64encode(os.urandom(16)).decode()
        self.sock.sendall(f"GET {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n".encode())
        reply = b""
        while not reply.endswith(b"\r\n\r\n"): reply += self._read(1)
        self.n, self.errors = 0, []
        for m in ("Page.enable", "Runtime.enable"): self.call(m)
        self.call("Emulation.setDeviceMetricsOverride", width=width, height=height, deviceScaleFactor=1, mobile=False)
        if reduced: self.call("Emulation.setEmulatedMedia", features=[{"name": "prefers-reduced-motion", "value": "reduce"}])
        self.call("Page.navigate", url=url)
        self.wait("!!document.querySelector('#app *')", 15)

    def _give_up(self):
        print("gave up: time limit reached", flush=True); self._kill(); os._exit(2)

    def _kill(self):
        if self.proc.poll() is not None: return
        if os.name == "nt": subprocess.run(["taskkill", "/T", "/F", "/PID", str(self.proc.pid)], capture_output=True)
        else: self.proc.kill()

    def _read(self, n):
        out = b""
        while len(out) < n:
            part = self.sock.recv(n - len(out))
            if not part: raise ConnectionError("the browser closed the connection")
            out += part
        return out

    def _frame(self):
        data = b""
        while True:
            a, b = self._read(2)
            n = b & 127
            if n == 126: n = struct.unpack(">H", self._read(2))[0]
            elif n == 127: n = struct.unpack(">Q", self._read(8))[0]
            data += self._read(n)
            if a & 128: return data

    def call(self, method, **params):
        self.n += 1
        raw = json.dumps({"id": self.n, "method": method, "params": params}).encode()
        mask = os.urandom(4)
        head = bytes([129]) + (bytes([128 | len(raw)]) if len(raw) < 126 else bytes([254]) + struct.pack(">H", len(raw)) if len(raw) < 65536 else bytes([255]) + struct.pack(">Q", len(raw)))
        self.sock.sendall(head + mask + bytes(c ^ mask[i % 4] for i, c in enumerate(raw)))
        while True:
            m = json.loads(self._frame())
            if m.get("method") == "Runtime.exceptionThrown":
                d = m["params"]["exceptionDetails"]; self.errors.append(d.get("exception", {}).get("description", d["text"]))
            if m.get("id") == self.n:
                if "error" in m: raise RuntimeError(m["error"])
                return m["result"]

    def js(self, code):
        r = self.call("Runtime.evaluate", expression=code, awaitPromise=True, returnByValue=True)
        if "exceptionDetails" in r: raise RuntimeError(r["exceptionDetails"].get("exception", {}).get("description"))
        return r["result"].get("value")

    def wait(self, test, seconds=8):
        end = time.time() + seconds
        while time.time() < end:
            if self.js(test): return True
            time.sleep(0.05)
        raise TimeoutError(test)

    def click(self, x, y):
        for t in ("mouseMoved", "mousePressed", "mouseReleased"):
            self.call("Input.dispatchMouseEvent", type=t, x=x, y=y, button="left" if t != "mouseMoved" else "none", clickCount=1)

    def press(self, text):
        """Click the visible button or tab with this text."""
        spot = f"""(() => {{ const b = [...document.querySelectorAll('button, summary')].filter(b => b.offsetParent && !b.disabled && b.textContent.trim().startsWith({json.dumps(text)})).at(-1);
          if (!b) return null; b.scrollIntoView({{block: 'nearest'}}); const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }})()"""
        self.wait(f"!!{spot}")
        self.click(*self.js(spot))

    def type(self, text): self.call("Input.insertText", text=text)

    def key(self, name, code=None, mods=0):
        vk = {"Enter": 13, "Tab": 9, "Escape": 27, "a": 65}[name]
        extra = {"text": "\r"} if name == "Enter" and not mods else {}
        self.call("Input.dispatchKeyEvent", type="keyDown", key=name, code=code or name, windowsVirtualKeyCode=vk, modifiers=mods, **extra)
        self.call("Input.dispatchKeyEvent", type="keyUp", key=name, code=code or name, windowsVirtualKeyCode=vk, modifiers=mods)

    def shot(self, path):
        pathlib.Path(path).write_bytes(base64.b64decode(self.call("Page.captureScreenshot", format="png")["data"]))

    def close(self):
        self.guard.cancel()
        try: self.call("Browser.close")
        except Exception: pass
        try: self.proc.wait(5)
        except subprocess.TimeoutExpired: self._kill()
        self.tmp.cleanup()

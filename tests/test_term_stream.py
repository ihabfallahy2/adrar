import base64
import http.client
import importlib.util
import json
import os
import shutil
import subprocess
import tempfile
import threading
import time
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class Stream:
    """Minimal SSE client."""

    def __init__(self, port, token, name, extra=""):
        self.c = http.client.HTTPConnection("127.0.0.1", port, timeout=1)
        self.c.request("GET", f"/api/term/stream?name={name}{extra}", headers={"X-Atlas-Token": token})
        self.r = self.c.getresponse()
        self.buf = b""
        self.out = b""
        self.id = None
        if self.r.status == 200:
            ev = self.event()
            self.id = json.loads(ev[1])["id"]

    def event(self):
        while b"\n\n" not in self.buf:
            ch = self.r.fp.readline()
            if not ch:
                return None
            self.buf += ch
        raw, self.buf = self.buf.split(b"\n\n", 1)
        kind, data = "message", ""
        for line in raw.decode().splitlines():
            if line.startswith("event: "):
                kind = line[7:]
            elif line.startswith("data: "):
                data = line[6:]
        return kind, data

    def read_until(self, needle, timeout=8):
        end = time.time() + timeout
        while needle not in self.out and time.time() < end:
            try:
                ev = self.event()
            except OSError:
                continue
            if ev is None:
                break
            if ev[0] == "message":
                self.out += base64.b64decode(ev[1])
        return needle in self.out

    def close(self):
        self.r.close()
        self.c.close()


@unittest.skipUnless(shutil.which("tmux"), "tmux not installed")
class TermStream(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        cls.sock = f"atlas-test-{os.getpid()}"
        cls.keys = ("HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "ATLAS_TMUX_SOCKET", "ATLAS_TMUX_PREFIX")
        cls.old = {k: os.environ.get(k) for k in cls.keys}
        os.environ.update({"HOME": str(cls.tmp), "XDG_CONFIG_HOME": str(cls.tmp / "c"),
                           "XDG_STATE_HOME": str(cls.tmp / "s"), "ATLAS_TMUX_SOCKET": cls.sock})
        os.environ.pop("ATLAS_TMUX_PREFIX", None)
        spec = importlib.util.spec_from_file_location("atlas_command_term", ROOT / "atlas_command.py")
        cls.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.m)
        cls.token = cls.m.get_token()
        cls.m.Handler.token = cls.token
        cls.m.Handler.bound_host = "127.0.0.1"
        cls.srv = ThreadingHTTPServer(("127.0.0.1", 0), cls.m.Handler)
        cls.port = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        cls.name = cls.m.PREFIX + "shell-test"
        subprocess.run(["tmux", "-L", cls.sock, "new-session", "-d", "-s", cls.name, "-x", "100", "-y", "30",
                        "env", "PS1=$ ", "bash", "--norc", "--noprofile"], check=True)

    @classmethod
    def tearDownClass(cls):
        subprocess.run(["tmux", "-L", cls.sock, "kill-server"], capture_output=True)
        cls.srv.shutdown()
        cls.srv.server_close()
        for k, v in cls.old.items():
            os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def tearDown(self):
        for s in list(self.m.STREAMS.values()):
            s.close()

    def post(self, path, body, token=True, origin=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        h = {"Content-Type": "application/json"}
        if token:
            h["X-Atlas-Token"] = self.token
        if origin:
            h["Origin"] = origin
        c.request("POST", path, body=json.dumps(body), headers=h)
        r = c.getresponse()
        r.read()
        c.close()
        return r.status

    def tmux(self, *a):
        return subprocess.run(["tmux", "-L", self.sock, *a], capture_output=True, text=True).stdout.strip()

    def test_input_and_output(self):
        s = Stream(self.port, self.token, self.name)
        try:
            self.assertEqual(s.r.status, 200)
            self.assertEqual(len(s.id), 32)
            self.assertEqual(self.post("/api/term/input", {"id": s.id, "data": "echo mark$((20+22))\r"}), 200)
            self.assertTrue(s.read_until(b"mark42"), s.out)
        finally:
            s.close()

    def test_resize(self):
        s = Stream(self.port, self.token, self.name)
        try:
            self.assertEqual(self.post("/api/term/resize", {"id": s.id, "cols": 77, "rows": 21}), 200)
            end = time.time() + 5
            while time.time() < end and self.tmux("display", "-p", "-t", self.name, "#{window_width}") != "77":
                time.sleep(0.1)
            self.assertEqual(self.tmux("display", "-p", "-t", self.name, "#{window_width}"), "77")
            self.assertIn(self.tmux("display", "-p", "-t", self.name, "#{window_height}"), ("20", "21"))   # minus the status line
        finally:
            s.close()

    def test_resize_bounds_and_bad_input(self):
        s = Stream(self.port, self.token, self.name)
        try:
            for cols, rows in ((19, 24), (501, 24), (80, 4), (80, 201), ("80", 24), (True, 24)):
                self.assertEqual(self.post("/api/term/resize", {"id": s.id, "cols": cols, "rows": rows}), 400)
            self.assertEqual(self.post("/api/term/input", {"id": s.id, "data": 5}), 400)
            self.assertEqual(self.post("/api/term/input", {"id": s.id, "data": "x" * 65537}), 413)
            self.assertEqual(self.post("/api/term/input", {"id": "0" * 32, "data": "x"}), 404)
            self.assertEqual(self.post("/api/term/input", {"id": 5, "data": "x"}), 404)
        finally:
            s.close()

    def test_auth_and_guard(self):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        c.request("GET", f"/api/term/stream?name={self.name}")
        r = c.getresponse()
        r.read()
        self.assertEqual(r.status, 401)
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        c.request("GET", f"/api/term/stream?name={self.name}", headers={"X-Atlas-Token": self.token, "Host": "evil.example"})
        r = c.getresponse()
        r.read()
        self.assertEqual(r.status, 403)
        self.assertEqual(self.post("/api/term/input", {"id": "x", "data": "y"}, token=False), 403)
        self.assertEqual(self.post("/api/term/input", {"id": "x", "data": "y"}, origin="http://evil.example"), 403)

    def test_invalid_and_unknown_terminal(self):
        for name, code in (("bad name", 400), ("nope", 400), (self.m.PREFIX + "missing", 404)):
            s = Stream(self.port, self.token, name.replace(" ", "%20"))
            self.assertEqual(s.r.status, code, name)
            s.close()

    def test_limit_and_cleanup(self):
        streams = [Stream(self.port, self.token, self.name) for _ in range(self.m.MAX_STREAMS)]
        try:
            self.assertEqual(len(self.m.STREAMS), self.m.MAX_STREAMS)
            extra = Stream(self.port, self.token, self.name)
            self.assertEqual(extra.r.status, 429)
            extra.close()
            pids = [s.proc.pid for s in self.m.STREAMS.values()]
        finally:
            for s in streams:
                s.close()
        end = time.time() + 8
        while time.time() < end and self.m.STREAMS:
            time.sleep(0.1)
        self.assertEqual(self.m.STREAMS, {})

        def alive(pid):
            try:
                return Path(f"/proc/{pid}/stat").read_text().split()[2] != "Z"
            except (OSError, IndexError):
                return False
        # the attach clients are killed asynchronously: wait for them instead of checking at once
        end = time.time() + 8
        while time.time() < end and any(alive(p) for p in pids):
            time.sleep(0.1)
        self.assertEqual([p for p in pids if alive(p)], [])
        # the session itself survives and other clients are untouched
        self.assertIn(self.name, self.tmux("list-sessions", "-F", "#{session_name}"))

    def test_session_end_closes_stream(self):
        name = self.m.PREFIX + "short-lived"
        subprocess.run(["tmux", "-L", self.sock, "new-session", "-d", "-s", name, "sleep", "30"], check=True)
        s = Stream(self.port, self.token, name)
        try:
            self.tmux("kill-session", "-t", name)
            end = time.time() + 8
            kind = None
            while time.time() < end:
                ev = s.event()
                if ev is None or ev[0] == "end":
                    kind = ev
                    break
            self.assertTrue(kind is None or kind[0] == "end")
            end = time.time() + 5
            while time.time() < end and self.m.STREAMS:
                time.sleep(0.1)
            self.assertEqual(self.m.STREAMS, {})
        finally:
            s.close()

    def test_vendor_files_served(self):
        for n in ("xterm.js", "xterm.css", "addon-fit.js"):
            c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
            c.request("GET", "/ui/vendor/xterm/" + n)
            r = c.getresponse()
            body = r.read()
            self.assertEqual(r.status, 200, n)
            self.assertEqual(body, (ROOT / "ui" / "vendor" / "xterm" / n).read_bytes())


if __name__ == "__main__":
    unittest.main()

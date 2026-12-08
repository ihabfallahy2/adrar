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


@unittest.skipUnless(shutil.which("tmux"), "tmux not installed")
class RunTerminals(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        cls.sock = f"run{os.getpid()}"
        cls.keys = ("HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "ATLAS_TMUX_SOCKET", "SHELL")
        cls.old = {k: os.environ.get(k) for k in cls.keys}
        os.environ.update({"HOME": str(cls.tmp), "XDG_CONFIG_HOME": str(cls.tmp / "c"), "XDG_STATE_HOME": str(cls.tmp / "s"),
                           "ATLAS_TMUX_SOCKET": cls.sock, "SHELL": "/bin/sh"})
        spec = importlib.util.spec_from_file_location("atlas_command_run", ROOT / "atlas_command.py")
        cls.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.m)
        cls.token = cls.m.get_token()
        cls.m.Handler.token = cls.token
        cls.m.Handler.bound_host = "127.0.0.1"
        cls.srv = ThreadingHTTPServer(("127.0.0.1", 0), cls.m.Handler)
        cls.port = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        subprocess.run(["tmux", "-L", cls.sock, "kill-server"], capture_output=True)
        cls.srv.shutdown()
        cls.srv.server_close()
        for k, v in cls.old.items():
            os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def post(self, path, body, token=True):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        h = {"Content-Type": "application/json"}
        if token:
            h["X-Atlas-Token"] = self.token
        c.request("POST", path, json.dumps(body), h)
        r = c.getresponse()
        data = json.loads(r.read() or b"{}")
        c.close()
        return r.status, data

    def find(self, name, timeout=15):   # generous: the loop returns as soon as the terminal shows up, tmux is slow under load
        end = time.time() + timeout
        while time.time() < end:
            t = next((x for x in self.m.list_terminals() if x["name"] == name), None)
            if t:
                return t
            time.sleep(0.1)

    def test_validation_and_auth(self):
        self.assertIn(self.post("/api/run", {"cwd": str(self.tmp)}, token=False)[0], (401, 403))
        self.assertEqual(self.post("/api/run", {"cwd": str(self.tmp / "nope")})[0], 400)
        self.assertEqual(self.post("/api/run", {"cwd": str(self.tmp / "s" / "x.txt")})[0], 400)
        self.assertEqual(self.post("/api/run", {})[0], 400)
        self.assertEqual(self.post("/api/run", {"cwd": str(self.tmp), "command": "x" * 501})[0], 400)
        self.assertEqual(self.post("/api/run", {"cwd": str(self.tmp), "command": "a\nb"})[0], 400)
        self.assertEqual(self.post("/api/run", {"cwd": str(self.tmp), "command": 5})[0], 400)
        self.assertEqual(self.post("/api/run", {"cwd": str(self.tmp), "parent": "a b;c"})[0], 400)

    def test_run_command_lists_as_shell_and_kill(self):
        st, d = self.post("/api/run", {"cwd": str(self.tmp), "command": "echo hi; exit 3", "label": "echo hi", "parent": "claude:abc"})
        self.assertEqual(st, 200, d)
        name = d["name"]
        self.assertRegex(name, rf"^{self.m.PREFIX}run-[0-9a-f]{{6}}$")
        end = time.time() + 15
        t = self.find(name)
        self.assertIsNotNone(t)
        while t and not t["dead"] and time.time() < end:   # remain-on-exit keeps the pane after the command ends
            time.sleep(0.1)
            t = self.find(name)
        self.assertEqual(t["agent"], "shell")
        self.assertTrue(t["run"] and t["dead"])
        self.assertEqual(t["exit"], 3)
        self.assertEqual(t["parent"], "claude:abc")
        self.assertEqual(t["label"], "echo hi")
        self.assertFalse(t["attention"] or t["working"])
        self.assertIsNone(t["session"])
        self.assertEqual(os.path.realpath(t["cwd"]), os.path.realpath(self.tmp))
        # never an agent: not in the agent lists nor the status summary, not restored
        self.assertFalse(any(self.m.AGENTS[a].matches_terminal(name) for a in self.m.AGENTS))
        self.assertEqual([b for b in self.m.brief(self.m.list_terminals()) if b["name"] == name], [])
        self.m.save_open()
        self.assertFalse(any(e["name"] == name for e in self.m.read_open()))
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        c.request("GET", "/api/sessions", headers={"X-Atlas-Token": self.token})
        j = json.loads(c.getresponse().read())
        self.assertNotIn(name, [x["name"] for x in j["terminals"]])
        self.assertIn(name, [x["name"] for x in j["shells"]])
        self.assertEqual(self.post("/api/kill", {"name": name})[0], 200)
        end = time.time() + 15
        while self.find(name, 0.1) and time.time() < end:
            time.sleep(0.1)
        self.assertIsNone(self.find(name, 0.1))

    def test_interactive_shell_running(self):
        st, d = self.post("/api/run", {"cwd": str(self.tmp)})
        self.assertEqual(st, 200)
        t = self.find(d["name"])
        self.assertFalse(t["dead"])
        self.assertIsNone(t["exit"])
        self.assertIsNone(t["parent"])
        self.post("/api/kill", {"name": d["name"]})


if __name__ == "__main__":
    unittest.main()

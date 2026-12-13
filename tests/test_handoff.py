import http.client
import importlib.util
import json
import os
import shutil
import subprocess
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def row(kind, ts, cwd, content, **extra):
    return {"type": kind, "timestamp": ts, "cwd": cwd, "entrypoint": "cli", "message": {"role": kind, "content": content, **extra}}


class HandoffNoAI(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        cls.keys = ("HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME")
        cls.old = {k: os.environ.get(k) for k in cls.keys}
        os.environ.update({"HOME": str(cls.tmp), "XDG_CONFIG_HOME": str(cls.tmp / "c"), "XDG_STATE_HOME": str(cls.tmp / "s")})
        spec = importlib.util.spec_from_file_location("adrar_handoff", ROOT / "adrar.py")
        cls.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.m)
        cls.token = cls.m.get_token()
        cls.m.Handler.token = cls.token
        cls.m.Handler.bound_host = "127.0.0.1"
        cls.srv = ThreadingHTTPServer(("127.0.0.1", 0), cls.m.Handler)
        cls.port = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        cls.repo = cls.tmp / "proj"
        cls.repo.mkdir()
        g = lambda *a: subprocess.run(["git", "-c", "user.email=t@t", "-c", "user.name=t", *a], cwd=cls.repo, capture_output=True)
        g("init", "-q", "-b", "main")
        (cls.repo / "a.txt").write_text("a")
        g("add", ".")
        g("commit", "-qm", "init")
        g("checkout", "-qb", "feature/7-x")
        cls.write("abc", cls.repo)

    @classmethod
    def write(cls, stem, cwd, users=None):
        c = str(cwd)
        rows = [{"type": "ai-title", "aiTitle": "Sign-up validation"},
                row("user", "2026-01-01T10:00:00Z", c, "ORIGINAL REQUEST " + "r" * 5000)]
        for i in range(12):
            rows.append(row("user", f"2026-01-01T10:{i + 1:02d}:00Z", c, f"user message {i} " + "u" * 2500))
            rows.append(row("assistant", f"2026-01-01T10:{i + 1:02d}:30Z", c, [{"type": "text", "text": f"agent reply {i} " + "a" * 900}], model="claude-x"))
            for path in ("/w/one.py", "/w/two.py") if i % 2 else ("/w/one.py", f"/w/f{i}.py"):
                rows.append(row("assistant", f"2026-01-01T10:{i + 1:02d}:40Z", c, [{"type": "tool_use", "id": f"t{i}{path}", "name": "Edit", "input": {"file_path": path}}], model="claude-x"))
        d = cls.tmp / ".claude" / "projects" / "p"
        d.mkdir(parents=True, exist_ok=True)
        (d / f"{stem}.jsonl").write_text("\n".join(json.dumps(r) for r in rows) + "\n")

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()
        for k, v in cls.old.items():
            os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def req(self, method, path, body=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        h = {"X-Adrar-Token": self.token}
        if body is not None:
            h["Content-Type"] = "application/json"
        c.request(method, path, json.dumps(body) if body is not None else None, h)
        r = c.getresponse()
        data = json.loads(r.read() or b"{}")
        c.close()
        return r.status, data

    def test_draft_content_and_budgets(self):
        m = self.m
        st, d = self.req("GET", "/api/handoff?id=claude:abc")
        self.assertEqual(st, 200)
        t = d["text"]
        self.assertEqual(d["agent"], "claude")
        self.assertTrue(t.startswith(m.HANDOFF_MARK))
        self.assertIn("without any AI", t)
        self.assertIn("Sign-up validation", t)
        self.assertIn("ORIGINAL REQUEST", t)
        self.assertLessEqual(len(t), m.HANDOFF_TOTAL)
        self.assertNotIn("r" * (m.HANDOFF_REQUEST_CLIP + 200), t)
        self.assertNotIn("u" * (m.HANDOFF_USER_CLIP + 200), t)
        self.assertNotIn("a" * (m.HANDOFF_AGENT_CLIP + 200), t)
        self.assertIn("user message 11", t)
        self.assertNotIn("user message 0 ", t)
        self.assertLess(t.index("user message 10"), t.index("user message 11"))   # oldest first
        self.assertEqual(t.count("/w/one.py"), 1)
        self.assertLess(t.index("/w/two.py"), t.index("/w/one.py") + 1000)
        self.assertIn("Git branch: feature/7-x", t)
        self.assertIn("Previous session: claude:abc", t)
        self.assertTrue(t.rstrip().endswith("wait for my instructions."))
        self.assertLessEqual(len(m.handoff_files([{"k": "tool", "name": "Write", "text": f"/x/{i}"} for i in range(100)])), m.HANDOFF_FILES)

    def test_no_branch_line_outside_git(self):
        plain = self.tmp / "plain"
        plain.mkdir()
        self.write("nogit", plain)
        t = self.req("GET", "/api/handoff?id=claude:nogit")[1]["text"]
        self.assertNotIn("Git branch", t)

    def test_unknown_and_validation(self):
        self.assertEqual(self.req("GET", "/api/handoff?id=claude:nope")[0], 404)
        self.assertEqual(self.req("GET", "/api/handoff")[0], 404)
        self.assertEqual(self.req("POST", "/api/handoff", {"text": "x"})[0], 400)
        self.assertEqual(self.req("POST", "/api/handoff", {"id": "claude:abc", "text": 5})[0], 400)
        self.assertEqual(self.req("POST", "/api/handoff", {"id": "claude:abc"})[0], 400)
        self.assertEqual(self.req("POST", "/api/handoff", {"id": "claude:abc", "text": "  "})[0], 400)
        self.assertEqual(self.req("POST", "/api/handoff", {"id": "claude:abc", "text": "x" * (self.m.HANDOFF_POST_MAX + 1)})[0], 400)

    def test_start_adds_marker_and_closes_old_terminal(self):
        m, calls = self.m, []
        saved = (m.launch, m.send_first, m.list_terminals, m.tmux, m.forget_open)
        try:
            m.launch = lambda agent, cwd, args, *a, **k: calls.append(("launch", agent, cwd)) or "adrar-claude-new"
            m.send_first = lambda name, agent, text, **k: calls.append(("send", name, text)) or True
            m.list_terminals = lambda: [{"name": "adrar-claude-old", "session": "claude:abc"}]
            m.tmux = lambda *a, **k: calls.append(("tmux", a))
            m.forget_open = lambda n: calls.append(("forget", n))
            st, d = self.req("POST", "/api/handoff", {"id": "claude:abc", "text": "hello", "close": True})
            self.assertEqual((st, d), (200, {"name": "adrar-claude-new", "sent": True, "closed": True}))
            self.assertEqual(calls[0], ("launch", "claude", str(self.repo)))
            self.assertEqual(calls[1][2], m.HANDOFF_MARK + "\nhello")
            self.assertIn(("forget", "adrar-claude-old"), calls)
            calls.clear()
            st, d = self.req("POST", "/api/handoff", {"id": "claude:abc", "text": "hello"})
            self.assertFalse(d["closed"])
            self.assertFalse([c for c in calls if c[0] in ("tmux", "forget")])
        finally:
            m.launch, m.send_first, m.list_terminals, m.tmux, m.forget_open = saved

    def test_draft_makes_no_network_or_gh_call(self):
        seen = []
        real = subprocess.run
        subprocess.run = lambda cmd, *a, **k: seen.append(cmd) or real(cmd, *a, **k)
        try:
            self.req("GET", "/api/handoff?id=claude:abc")
        finally:
            subprocess.run = real
        self.assertFalse([c for c in seen if isinstance(c, list) and c and c[0] == "gh"])


if __name__ == "__main__":
    unittest.main()

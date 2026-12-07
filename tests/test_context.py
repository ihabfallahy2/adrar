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
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent


def jl(path, rows):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    with open(path, "a") as f:
        for r in rows:
            f.write(json.dumps(r) + "\n")


def cu(ts, text, cwd="/w/proj"):
    return {"type": "user", "timestamp": ts, "cwd": cwd, "message": {"role": "user", "content": text}}


def ca(ts, mid, blocks, usage=None, model="claude-test-1", cwd="/w/proj"):
    m = {"id": mid, "role": "assistant", "model": model, "content": blocks}
    if usage:
        m["usage"] = usage
    return {"type": "assistant", "timestamp": ts, "cwd": cwd, "message": m}


def tool(tid, name, **inp):
    return {"type": "tool_use", "id": tid, "name": name, "input": inp}


def res(ts, tid, text="done", err=False):
    return {"type": "user", "timestamp": ts, "cwd": "/w/proj", "message": {"role": "user", "content": [
        {"type": "tool_result", "tool_use_id": tid, "content": text, "is_error": err}]}}


DENY = "Permission for this action was denied by the Claude Code auto mode classifier. Reason: no. If you have"


class Context(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        cls.keys = ("HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "ATLAS_TMUX_SOCKET")
        cls.old = {k: os.environ.get(k) for k in cls.keys}
        os.environ.update({"HOME": str(cls.tmp), "XDG_CONFIG_HOME": str(cls.tmp / "c"),
                           "XDG_STATE_HOME": str(cls.tmp / "s"), "ATLAS_TMUX_SOCKET": f"ctx{os.getpid()}"})
        spec = importlib.util.spec_from_file_location("atlas_command_ctx", ROOT / "atlas_command.py")
        cls.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.m)
        cls.token = cls.m.get_token()
        cls.m.Handler.token = cls.token
        cls.m.Handler.bound_host = "127.0.0.1"
        cls.srv = ThreadingHTTPServer(("127.0.0.1", 0), cls.m.Handler)
        cls.port = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        cls.cl = cls.tmp / ".claude" / "projects" / "p" / "abc.jsonl"
        jl(cls.cl, [
            cu("2026-01-01T10:00:00Z", "hello"),
            cu("2026-01-01T10:00:01Z", "<system-reminder>x</system-reminder>"),
            ca("2026-01-01T10:00:05Z", "m1", [{"type": "text", "text": "hi"}],
               {"input_tokens": 10, "output_tokens": 5, "cache_read_input_tokens": 1000, "cache_creation_input_tokens": 200}),
            ca("2026-01-01T10:00:06Z", "m2", [tool("t1", "Read", file_path="/w/proj/src/a.py")],
               {"input_tokens": 20, "output_tokens": 7, "cache_read_input_tokens": 1500, "cache_creation_input_tokens": 300}),
            res("2026-01-01T10:00:07Z", "t1"),
            ca("2026-01-01T10:00:08Z", "m3", [tool("t2", "Edit", file_path="/w/proj/src/a.py"),
                                              tool("t3", "Write", file_path="/other/b.txt"),
                                              tool("t4", "Bash", command="ls\n  -la"),
                                              tool("t5", "Bash", command="rm -rf x"),
                                              tool("t6", "Grep", pattern="foo")],
               {"input_tokens": 30, "output_tokens": 9, "cache_read_input_tokens": 2000, "cache_creation_input_tokens": 400}),
            res("2026-01-01T10:00:09Z", "t2"),
            res("2026-01-01T10:00:09Z", "t3", "boom", True),
            res("2026-01-01T10:00:10Z", "t5", DENY, True),
            # same message id repeated (streamed records): counted once, last usage wins
            ca("2026-01-01T10:00:11Z", "m3", [{"type": "text", "text": "ok"}],
               {"input_tokens": 30, "output_tokens": 12, "cache_read_input_tokens": 2000, "cache_creation_input_tokens": 400}),
        ])

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()
        for k, v in cls.old.items():
            os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def get(self, path, token=True):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        c.request("GET", path, headers={"X-Atlas-Token": self.token} if token else {})
        r = c.getresponse()
        data = r.read()
        c.close()
        return r.status, json.loads(data) if data.startswith(b"{") else data

    def summary(self):
        return self.m.context_summary("claude", str(self.cl), "claude:abc")

    def test_claude_usage_and_context(self):
        u = self.summary()["usage"]
        self.assertTrue(u["available"] and u["estimated"])
        self.assertEqual((u["input"], u["output"]), (60, 24))   # m1 + m2 + m3 (last record of m3)
        self.assertEqual((u["cache_read"], u["cache_write"]), (4500, 900))
        self.assertEqual(u["last_context_tokens"], 30 + 2000 + 400)
        self.assertEqual(u["context_window"], 200_000)
        self.assertEqual(u["context_pct"], 1.2)

    def test_claude_1m_window_from_model_id_or_size(self):
        c = self.m.ctx_new()
        c["model"], c["msgs"], c["order"] = "claude-x[1m]", {"a": (100_000, 1, 0, 0)}, "a"
        u = self.m.ctx_usage("claude", c)
        self.assertEqual((u["context_window"], u["context_pct"]), (1_000_000, 10.0))
        c["model"] = "claude-x"
        self.assertEqual(self.m.ctx_usage("claude", c)["context_window"], 200_000)
        c["msgs"]["a"] = (250_000, 1, 0, 0)   # cannot fit 200k: the window is the 1M one
        self.assertEqual(self.m.ctx_usage("claude", c)["context_window"], 1_000_000)

    def test_tool_counts_recent_statuses_and_turns(self):
        s = self.summary()
        self.assertEqual(s["turns"], {"user": 1, "assistant": 2})
        self.assertEqual(s["tools"]["counts"], {"Bash": 2, "Read": 1, "Edit": 1, "Write": 1, "Grep": 1})
        st = {e["name"] + e["summary"][:2]: e["status"] for e in s["tools"]["recent"]}
        self.assertEqual(st["Readsr"], "ok")
        self.assertEqual(st["Editsr"], "ok")
        self.assertEqual(st["Write/o"], "error")
        self.assertEqual(st["Bashls"], "pending")
        self.assertEqual(st["Bashrm"], "denied")
        self.assertEqual(s["tools"]["recent"][0]["name"], "Grep")   # newest first
        self.assertEqual(next(e for e in s["tools"]["recent"] if e["name"] == "Bash")["summary"].count("\n"), 0)
        self.assertTrue(len(s["tools"]["recent"]) <= 30)

    def test_recent_is_capped_at_30(self):
        c = self.m.ctx_new()
        for i in range(45):
            self.m.ctx_tool(c, i, "Bash", f"id{i}", "x")
        self.assertEqual(len(c["recent"]), 30)
        self.assertEqual(c["counts"]["Bash"], 45)
        self.assertEqual(len(c["byid"]), 30)

    def test_files_ops_and_relative_paths(self):
        s = self.summary()
        files = {f["path"]: f for f in s["files"]["items"]}
        self.assertEqual(files["src/a.py"]["ops"], ["read", "edit"])
        self.assertEqual(files["/other/b.txt"]["ops"], ["write"])
        self.assertEqual(s["cwd"], "/w/proj")
        self.assertEqual(s["started"] + 11, s["last_activity"])
        self.assertEqual(s["duration_s"], 11)
        self.assertTrue(s["pending_approval"])   # the last denial has no user reply yet

    def test_codex_token_count_tools_and_files(self):
        p = self.tmp / ".codex" / "sessions" / "2026" / "rollout-x.jsonl"
        patch = "*** Begin Patch\n*** Update File: /w/p/a.py\n@@\n*** Add File: /w/p/new.py\n+x\n*** End Patch"
        jl(p, [
            {"timestamp": "2026-01-01T10:00:00Z", "type": "session_meta", "payload": {"cwd": "/w/p"}},
            {"timestamp": "2026-01-01T10:00:01Z", "type": "turn_context", "payload": {"cwd": "/w/p", "model": "gpt-test", "effort": "low"}},
            {"timestamp": "2026-01-01T10:00:02Z", "type": "event_msg", "payload": {"type": "item_completed", "item": {
                "type": "UserMessage", "content": [{"type": "text", "text": "do it"}]}}},
            {"timestamp": "2026-01-01T10:00:03Z", "type": "response_item", "payload": {
                "type": "custom_tool_call", "name": "apply_patch", "call_id": "c1", "input": patch}},
            {"timestamp": "2026-01-01T10:00:04Z", "type": "response_item", "payload": {
                "type": "custom_tool_call_output", "call_id": "c1", "output": "ok"}},
            {"timestamp": "2026-01-01T10:00:05Z", "type": "response_item", "payload": {
                "type": "function_call", "name": "shell", "call_id": "c2", "arguments": json.dumps({"cmd": "ls"})}},
            {"timestamp": "2026-01-01T10:00:05Z", "type": "event_msg", "payload": {"type": "token_count", "info": None}},
            {"timestamp": "2026-01-01T10:00:06Z", "type": "event_msg", "payload": {"type": "token_count", "info": {
                "total_token_usage": {"input_tokens": 1000, "cached_input_tokens": 400, "cache_write_input_tokens": 0,
                                      "output_tokens": 50},
                "last_token_usage": {"input_tokens": 600, "output_tokens": 20}, "model_context_window": 258400}}},
        ])
        s = self.m.context_summary("codex", str(p), "codex:rollout-x")
        self.assertEqual((s["model"], s["effort"], s["cwd"]), ("gpt-test", "low", "/w/p"))
        u = s["usage"]
        self.assertEqual((u["input"], u["cache_read"], u["output"], u["last_context_tokens"], u["context_window"]),
                         (600, 400, 50, 600, 258400))
        self.assertEqual(u["context_pct"], 0.2)
        self.assertFalse(u["estimated"])
        self.assertEqual({f["path"]: f["ops"] for f in s["files"]["items"]}, {"a.py": ["edit"], "new.py": ["write"]})
        self.assertEqual([e["status"] for e in s["tools"]["recent"]], ["pending", "ok"])
        self.assertEqual(s["turns"], {"user": 1, "assistant": 0})

    def test_agy_reports_unavailable_never_guessed(self):
        db = self.tmp / "agy.db"
        db.write_text("")
        fake = {"title": "t", "cwd": None, "model": None, "events": [{"k": "user", "ts": "", "text": "hi"},
                                                                     {"k": "tool", "ts": "", "name": "run_command", "text": "ls"}]}
        with mock.patch.object(self.m, "parsed", return_value=fake):
            s = self.m.context_summary("gemini", str(db), "gemini:agy")
        self.assertFalse(s["usage"]["available"])
        self.assertTrue(all(v is None for k, v in s["usage"].items() if k != "available"))
        self.assertFalse(s["files"]["available"])
        self.assertIsNone(s["started"])
        self.assertIsNone(s["tools"]["recent"][0]["status"])
        self.assertIsNone(s["pending_approval"])

    def test_git_none_outside_repo_and_branch_inside(self):
        plain = self.tmp / "plain"
        plain.mkdir()
        with mock.patch.dict(os.environ, {"GIT_CEILING_DIRECTORIES": str(self.tmp)}):
            self.assertIsNone(self.m.git_info(str(plain)))
        repo = self.tmp / "repo"
        repo.mkdir()
        env = {**os.environ, "GIT_CONFIG_GLOBAL": "/dev/null", "GIT_CONFIG_SYSTEM": "/dev/null"}
        subprocess.run(["git", "init", "-q", "-b", "topic", str(repo)], check=True, env=env)
        (repo / "a.txt").write_text("x")
        (repo / "b.txt").write_text("y")
        self.m._git.clear()
        self.assertEqual(self.m.git_info(str(repo)), {"branch": "topic", "dirty": 2})
        (repo / "c.txt").write_text("z")
        self.assertEqual(self.m.git_info(str(repo))["dirty"], 2)   # cached for 10 s
        self.assertIsNone(self.m.git_info(None))
        self.assertIsNone(self.m.git_info("/nonexistent/zz"))

    def test_cache_does_not_reparse_and_reads_only_appended_lines(self):
        p = self.tmp / ".claude" / "projects" / "p" / "cache.jsonl"
        jl(p, [cu("2026-01-01T10:00:00Z", "one")])
        fed = []
        orig = self.m.CTX_FEED["claude"]
        self.m.CTX_FEED["claude"] = lambda c, d: (fed.append(d), orig(c, d))[1]
        try:
            self.m.context_summary("claude", str(p), "claude:cache")
            self.m.context_summary("claude", str(p), "claude:cache")
            self.assertEqual(len(fed), 1)
            jl(p, [cu("2026-01-01T10:00:02Z", "two")])
            s = self.m.context_summary("claude", str(p), "claude:cache")
            self.assertEqual(len(fed), 2)
            self.assertEqual(s["turns"]["user"], 2)
        finally:
            self.m.CTX_FEED["claude"] = orig

    def test_git_called_at_most_once_per_window(self):
        self.m._git.clear()
        with mock.patch.object(self.m.subprocess, "run", side_effect=OSError) as run:
            self.m.git_info("/tmp")
            self.m.git_info("/tmp")
        self.assertEqual(run.call_count, 1)

    def test_endpoint_auth_params_and_ok(self):
        self.assertEqual(self.get("/api/context?session=claude:abc", token=False)[0], 401)
        for bad in ("/api/context", "/api/context?term=atlas-x&session=claude:abc", "/api/context?term=bad%20name",
                    "/api/context?session=..%2Fetc", "/api/context?session=nocolon"):
            self.assertEqual(self.get(bad)[0], 400, bad)
        self.assertEqual(self.get("/api/context?session=claude:nope")[0], 404)
        self.assertEqual(self.get("/api/context?term=atlas-nope")[0], 404)
        st, d = self.get("/api/context?session=claude:abc")
        self.assertEqual(st, 200)
        self.assertEqual(d["agent"], "claude")
        for k in ("model", "effort", "cwd", "git", "started", "last_activity", "duration_s", "turns", "usage", "tools",
                  "files", "background", "pending_approval"):
            self.assertIn(k, d)


if __name__ == "__main__":
    unittest.main()

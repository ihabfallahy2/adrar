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
MYWORK = {"prs": [{"number": 5, "title": "Mine", "repository": {"nameWithOwner": "o/alpha"}, "url": "https://github.com/o/alpha/pull/5",
                   "updatedAt": "2026-01-01T00:00:00Z", "isDraft": True}],
          "review": [{"number": 6, "title": "Review me", "repository": {"nameWithOwner": "o/beta"}, "url": "https://github.com/o/beta/pull/6"}],
          "issues": [{"number": 7, "title": "Bug", "repository": {"nameWithOwner": "o/alpha"}, "url": "https://github.com/o/alpha/issues/7"}]}


def jl(path, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(json.dumps(r) for r in rows) + "\n")


def session(cwd, user="hello"):
    return [{"type": "user", "cwd": cwd, "entrypoint": "cli", "timestamp": "t1", "message": {"content": user}},
            {"type": "assistant", "cwd": cwd, "entrypoint": "cli", "timestamp": "t2",
             "message": {"content": [{"type": "text", "text": "ok"}]}}]


def git(cwd, *a):
    subprocess.run(["git", *a], cwd=cwd, check=True, capture_output=True,
                   env={**os.environ, "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@t", "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@t"})


class Home(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.keys = ("HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "ATLAS_GITHUB", "PATH", "ATLAS_TMUX_SOCKET")
        self.old = {k: os.environ.get(k) for k in self.keys}
        self.bin = self.tmp / "bin"
        self.bin.mkdir()
        os.environ.update({"HOME": str(self.tmp), "XDG_CONFIG_HOME": str(self.tmp / "c"), "XDG_STATE_HOME": str(self.tmp / "s"),
                           "ATLAS_TMUX_SOCKET": f"h{os.getpid()}"})
        os.environ.pop("ATLAS_GITHUB", None)
        spec = importlib.util.spec_from_file_location("atlas_command_home", ROOT / "atlas_command.py")
        self.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.m)
        # the fixtures live under the system temp dir: do not treat that as "temporary" in these tests
        self.m.temp_roots = lambda: {"/nonexistent-temp-root"}
        self.work = self.tmp / "work"
        self.work.mkdir()

    def tearDown(self):
        for k, v in self.old.items():
            os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
        shutil.rmtree(self.tmp, ignore_errors=True)

    def repo(self, name, dirty=0, remote=None):
        d = self.work / name
        d.mkdir()
        git(d, "init", "-q", "-b", "main")
        (d / "a.txt").write_text("a")
        git(d, "add", "."), git(d, "commit", "-q", "-m", "init")
        if remote:
            git(d, "remote", "add", "origin", remote)
        for i in range(dirty):
            (d / f"n{i}.txt").write_text("x")
        return d

    def sess(self, cwd, sid, age=0, user="hello"):
        f = self.tmp / ".claude/projects/p" / f"{sid}.jsonl"
        jl(f, session(str(cwd), user))
        t = time.time() - age
        os.utime(f, (t, t))

    def test_temporary_detection(self):
        real = importlib.util.spec_from_file_location("atlas_command_home2", ROOT / "atlas_command.py")
        m = importlib.util.module_from_spec(real)
        real.loader.exec_module(m)
        self.assertTrue(m.is_temporary("/tmp/x"))
        self.assertTrue(m.is_temporary("/var/tmp"))
        self.assertTrue(m.is_temporary(os.path.join(tempfile.gettempdir(), "any", "deep")))
        self.assertTrue(m.is_temporary("/home/u/work/tmp.AbC123"))
        self.assertFalse(m.is_temporary("/home/u/work/tmpfoo"))
        self.assertFalse(m.is_temporary("/home/u/tmp"))
        self.assertFalse(m.is_temporary("/tmpx/y"))
        self.assertFalse(m.is_temporary(""))

    def test_kind_temporary(self):
        a = self.repo("alpha")
        self.sess(a, "a1")
        self.assertEqual({s["id"]: s["kind"] for s in self.m.list_sessions()}["claude:a1"], "interactive")
        self.m.temp_roots = lambda: {str(self.work)}
        self.assertEqual({s["id"]: s["kind"] for s in self.m.list_sessions()}["claude:a1"], "temporary")

    def test_projects(self):
        a, b = self.repo("alpha", dirty=2), self.repo("beta")
        t = self.work / "tmp.Xy12"
        t.mkdir()
        self.sess(a, "a1", age=100), self.sess(a, "a2", age=50), self.sess(b, "b1", age=10), self.sess(t, "t1", age=1)
        self.sess(self.work / "gone", "g1", age=2)
        d = self.m.projects_payload()
        self.assertFalse(d["github"])
        self.assertEqual([p["name"] for p in d["projects"]], ["beta", "alpha"])
        al = d["projects"][1]
        self.assertEqual((al["branch"], al["dirty"], al["sessions"], al["session"]["id"]), ("main", 2, 2, "claude:a2"))
        self.assertEqual(al["cwd"], str(a))
        self.assertNotIn("github", al)
        self.assertEqual(len(self.m.projects_payload(limit=1)["projects"]), 1)

    def test_projects_worktrees_and_non_repo(self):
        a = self.repo("alpha")
        wt = self.work / "alpha-wt-1"
        git(a, "worktree", "add", "-q", "-b", "feat", str(wt))
        plain = self.work / "plain"
        plain.mkdir()
        self.sess(a, "a1", age=100), self.sess(wt, "w1", age=10), self.sess(plain, "p1", age=1), self.sess(self.work, "r1", age=2)
        d = self.m.projects_payload()
        self.assertEqual([p["name"] for p in d["projects"]], ["alpha"])
        p = d["projects"][0]
        self.assertEqual(p["cwd"], str(a))
        self.assertEqual(p["sessions"], 2)
        self.assertEqual(p["session"]["id"], "claude:w1")
        self.assertEqual([(w["cwd"], w["branch"]) for w in p["worktrees"]], [(str(wt), "feat")])

    def test_projects_github(self):
        os.environ["ATLAS_GITHUB"] = "1"
        a = self.repo("alpha", remote="git@github.com:o/alpha.git")
        self.sess(a, "a1")
        p = self.m.projects_payload()["projects"][0]
        self.assertEqual(p["repo"], "o/alpha")
        self.assertIn("github", p)

    def gh(self, fail=False):
        (self.tmp / "q.log").write_text("")
        body = "echo boom >&2; exit 1" if fail else f'''echo "$*" >> {self.tmp}/q.log
case "$*" in
*review-requested*) echo '{json.dumps(MYWORK["review"])}';;
*--assignee*) echo '{json.dumps(MYWORK["issues"])}';;
*) echo '{json.dumps(MYWORK["prs"])}';;
esac
'''
        f = self.bin / "gh"
        f.write_text("#!/bin/sh\n" + body)
        os.chmod(f, 0o755)
        os.environ["PATH"] = f"{self.bin}:{self.old['PATH']}"

    def settled(self):
        for _ in range(100):
            d = self.m.mywork_info()
            if not d.get("loading"):
                return d
            time.sleep(0.05)
        self.fail("mywork did not load")

    def test_mywork_disabled(self):
        self.assertEqual(self.m.mywork_info(), {"available": False, "reason": "disabled"})

    def test_mywork(self):
        os.environ["ATLAS_GITHUB"] = "1"
        self.gh()
        first = self.m.mywork_info()
        self.assertTrue(first["loading"])
        d = self.settled()
        self.assertTrue(d["available"])
        self.assertEqual(d["prs"][0], {"number": 5, "title": "Mine", "repo": "o/alpha", "url": "https://github.com/o/alpha/pull/5",
                                       "updated": "2026-01-01T00:00:00Z", "draft": True})
        self.assertEqual(d["review"][0]["repo"], "o/beta")
        self.assertEqual(d["issues"][0]["number"], 7)
        log = (self.tmp / "q.log").read_text()
        self.assertIn("search prs --author=@me --state=open --json", log)
        self.assertIn("search prs --review-requested=@me", log)
        self.assertIn("search issues --assignee=@me", log)
        self.assertIn("--limit 10", log)
        n = len(log.splitlines())
        self.m.mywork_info()
        self.assertEqual(len((self.tmp / "q.log").read_text().splitlines()), n)   # cached

    def test_mywork_error(self):
        os.environ["ATLAS_GITHUB"] = "1"
        self.gh(fail=True)
        self.m.mywork_info()
        for _ in range(100):
            d = self.m.mywork_info()
            if d.get("reason") == "error":
                break
            time.sleep(0.05)
        self.assertFalse(d["available"])
        self.assertEqual(d["reason"], "error")

    def test_sessions_carry_repo_root(self):
        a = self.repo("alpha")
        wt = self.work / "alpha-wt-1"
        git(a, "worktree", "add", "-q", "-b", "feat", str(wt))
        plain = self.work / "plain"
        plain.mkdir()
        self.sess(a, "a1"), self.sess(wt, "w1"), self.sess(plain, "p1"), self.sess(self.work / "gone", "g1")
        roots = {s["id"]: s["repo_root"] for s in self.m.list_sessions()}
        self.assertEqual(roots["claude:a1"], str(a))
        self.assertEqual(roots["claude:w1"], str(a))
        self.assertIsNone(roots["claude:p1"])
        self.assertIsNone(roots["claude:g1"])

    def test_projects_all_ignores_the_home_limit(self):
        for i in range(8):
            self.sess(self.repo(f"r{i}"), f"s{i}", age=i)
        self.assertEqual(len(self.m.projects_cached()["projects"]), self.m.PROJ_MAX)
        d = self.m.projects_all_cached()
        self.assertEqual(len(d["projects"]), 8)
        self.assertTrue(all("branch" in p and "worktrees" in p for p in d["projects"]))

    def prgh(self, rows):
        (self.tmp / "q.log").write_text("")
        f = self.bin / "gh"
        f.write_text(f"#!/bin/sh\necho \"$*\" >> {self.tmp}/q.log\necho '{json.dumps(rows)}'\n")
        os.chmod(f, 0o755)
        os.environ["PATH"] = f"{self.bin}:{self.old['PATH']}"

    def prmap_settled(self):
        for _ in range(100):
            d = self.m.prmap_info()
            if not d.get("loading"):
                return d
            time.sleep(0.05)
        self.fail("prmap did not load")

    def test_prmap_disabled(self):
        self.assertEqual(self.m.prmap_info(), {"available": False, "reason": "disabled", "repos": {}})

    def test_prmap(self):
        os.environ["ATLAS_GITHUB"] = "1"
        a = self.repo("alpha", remote="git@github.com:o/alpha.git")
        self.sess(a, "a1")
        self.repo("nogit-remote")
        self.prgh([{"headRefName": "feat", "number": 3, "state": "OPEN"}, {"headRefName": "feat", "number": 2, "state": "CLOSED"},
                   {"headRefName": "old", "number": 1, "state": "MERGED"}, {"headRefName": "x", "number": "bad", "state": "OPEN"},
                   {"headRefName": "odd", "number": 9, "state": "WEIRD"}])
        self.assertTrue(self.m.prmap_info()["loading"])
        d = self.prmap_settled()
        self.assertEqual(d["repos"], {"o/alpha": {"feat": {"number": 3, "state": "OPEN"}, "old": {"number": 1, "state": "MERGED"}}})
        log = (self.tmp / "q.log").read_text()
        self.assertIn("pr list -R o/alpha --state all --limit 100 --json headRefName,number,state", log)
        n = len(log.splitlines())
        self.m.prmap_info()
        self.assertEqual(len((self.tmp / "q.log").read_text().splitlines()), n)   # cached for 60 s

    def test_prmap_failure_is_empty(self):
        os.environ["ATLAS_GITHUB"] = "1"
        self.sess(self.repo("alpha", remote="git@github.com:o/alpha.git"), "a1")
        self.gh(fail=True)
        self.m.prmap_info()
        self.assertEqual(self.prmap_settled()["repos"], {"o/alpha": {}})

    def test_mywork_gh_missing(self):
        os.environ["ATLAS_GITHUB"] = "1"
        os.environ["PATH"] = str(self.bin)
        self.m.mywork_info()
        for _ in range(100):
            d = self.m.mywork_info()
            if not d.get("loading"):
                break
            time.sleep(0.05)
        self.assertEqual(d["reason"], "gh-missing")

    def test_send_first(self):
        sent, keys = [], []
        self.m.send_text = lambda name, text, enter=True: sent.append((name, text, enter))
        self.m.agent_ready = lambda name, agent, timeout=30: agent == "claude"
        orig = self.m.tmux
        self.m.tmux = lambda *a, **k: keys.append(a)
        pending = iter([True, True, False])          # typed text shows, first Enter is lost, second is taken
        self.m.input_pending = lambda name, probe: next(pending, False)
        try:
            self.assertTrue(self.m.send_first("n1", "claude", "hi there", confirm=0.2))
            self.assertFalse(self.m.send_first("n2", "codex", "never"))
        finally:
            self.m.tmux = orig
        self.assertEqual(sent, [("n1", "hi there", False)])
        self.assertEqual([a for a in keys if a[-1] == "Enter"], [("send-keys", "-t", "n1", "Enter")] * 2)

    def test_input_pending_reads_the_box(self):
        screens = {"typed": "─" * 40 + "\n❯ hi there\n" + "─" * 40 + "\n  ? for shortcuts",
                   "taken": "> hi there\n● Working\n" + "─" * 40 + "\n❯ \n" + "─" * 40 + "\n  ? for shortcuts"}
        orig = self.m.capture
        try:
            for key, want in (("typed", True), ("taken", False)):
                self.m.capture = lambda name, lines=200, ansi=True, k=key: screens[k]
                self.assertEqual(self.m.input_pending("n", "hithere"), want, key)
        finally:
            self.m.capture = orig

    def test_endpoints(self):
        self.m.Handler.token = self.m.get_token()
        self.m.Handler.bound_host = "127.0.0.1"
        srv = ThreadingHTTPServer(("127.0.0.1", 0), self.m.Handler)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            for path, key in (("/api/projects", "projects"), ("/api/mywork", "available")):
                c = http.client.HTTPConnection("127.0.0.1", srv.server_address[1], timeout=10)
                c.request("GET", path)
                self.assertEqual(c.getresponse().status, 401)
                c = http.client.HTTPConnection("127.0.0.1", srv.server_address[1], timeout=10)
                c.request("GET", path, headers={"X-Atlas-Token": self.m.Handler.token})
                r = c.getresponse()
                body = r.read()
                self.assertEqual(r.status, 200)
                self.assertIn(key, json.loads(body))
        finally:
            srv.shutdown()
            srv.server_close()


if __name__ == "__main__":
    unittest.main()

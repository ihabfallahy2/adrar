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
          "issues": [{"number": 7, "title": "Bug", "repository": {"nameWithOwner": "o/alpha"}, "url": "https://github.com/o/alpha/issues/7",
                      "updatedAt": "2026-01-02T00:00:00Z", "assignees": [{"login": "octo-dev"}]}]}
REPO_ISSUES = [{"number": 7, "title": "Bug", "url": "https://github.com/o/alpha/issues/7", "updatedAt": "2026-01-02T00:00:00Z",
                "assignees": [{"login": "octo-dev"}]},
               {"number": 8, "title": "Nobody", "url": "https://github.com/o/alpha/issues/8", "updatedAt": "2026-01-03T00:00:00Z",
                "assignees": []},
               {"number": 9, "title": "Someone else", "url": "https://github.com/o/alpha/issues/9", "updatedAt": "2026-01-01T00:00:00Z",
                "assignees": [{"login": "someone"}]}]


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
        self.keys = ("HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "ADRAR_GITHUB", "PATH", "ADRAR_TMUX_SOCKET")
        self.old = {k: os.environ.get(k) for k in self.keys}
        self.bin = self.tmp / "bin"
        self.bin.mkdir()
        os.environ.update({"HOME": str(self.tmp), "XDG_CONFIG_HOME": str(self.tmp / "c"), "XDG_STATE_HOME": str(self.tmp / "s"),
                           "ADRAR_TMUX_SOCKET": f"h{os.getpid()}"})
        os.environ.pop("ADRAR_GITHUB", None)
        spec = importlib.util.spec_from_file_location("adrar_home", ROOT / "adrar.py")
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
        real = importlib.util.spec_from_file_location("adrar_home2", ROOT / "adrar.py")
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
        os.environ["ADRAR_GITHUB"] = "1"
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
*"issue list -R o/alpha"*) echo '{json.dumps(REPO_ISSUES)}';;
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
        os.environ["ADRAR_GITHUB"] = "1"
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

    def test_mywork_issues_of_my_repositories(self):
        os.environ["ADRAR_GITHUB"] = "1"
        a = self.repo("alpha", remote="git@github.com:o/alpha.git")
        self.sess(a, "a1")
        self.gh()
        self.m.mywork_info()
        d = self.settled()
        self.assertEqual([(i["number"], i["mine"]) for i in d["issues"]], [(8, False), (7, True), (9, False)])
        self.assertEqual(d["issues"][0]["repo"], "o/alpha")
        self.assertEqual(d["issues"][1]["assignees"], ["octo-dev"])
        self.assertEqual(d["issues"][2]["assignees"], ["someone"])
        self.assertIn("issue list -R o/alpha --state open --limit 50", (self.tmp / "q.log").read_text())

    def test_mywork_saved_across_restart(self):
        os.environ["ADRAR_GITHUB"] = "1"
        self.gh()
        self.m.mywork_info()
        self.settled()
        self.assertEqual(oct(self.m.MYWORK_FILE.stat().st_mode & 0o777), "0o600")
        saved = json.loads(self.m.MYWORK_FILE.read_text())
        saved["t"] = 1                                      # saved long ago
        self.m.MYWORK_FILE.write_text(json.dumps(saved))
        self.m._mywork.update(t=0, val=None, busy=False)   # a new server process
        d = self.m.mywork_info()
        self.assertFalse(d.get("loading"))                  # the saved result, at once
        self.assertEqual(d["prs"][0]["number"], 5)
        self.assertTrue(d["refreshing"])                    # and refreshed in the background
        for _ in range(100):
            if not self.m._mywork["busy"]:
                break
            time.sleep(0.05)
        self.assertGreater(self.m._mywork["t"], 1)

    def test_mywork_error_not_saved(self):
        os.environ["ADRAR_GITHUB"] = "1"
        self.gh(fail=True)
        self.m.mywork_info()
        for _ in range(100):
            if self.m.mywork_info().get("reason") == "error":
                break
            time.sleep(0.05)
        self.assertFalse(self.m.MYWORK_FILE.exists())

    def test_mywork_error(self):
        os.environ["ADRAR_GITHUB"] = "1"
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
        os.environ["ADRAR_GITHUB"] = "1"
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

    def test_flow_stages(self):
        st = lambda pr, dev=True, main=False: [(x["id"], x["state"]) for x in self.m.flow_stages(pr, dev, main)]
        ck = lambda p=0, f=0: {"passed": 1, "pending": p, "failed": f}
        self.assertEqual(st(None), [("branch", "run"), ("pr", "todo"), ("checks", "todo"), ("develop", "todo"), ("main", "todo")])
        self.assertEqual(st(None, dev=False), [("branch", "run"), ("pr", "todo"), ("checks", "todo"), ("main", "todo")])
        op = {"state": "OPEN", "base": "develop"}
        self.assertEqual(st({**op, "checks": ck(p=1)})[2:], [("checks", "run"), ("develop", "todo"), ("main", "todo")])
        self.assertEqual(st({**op, "checks": ck(f=1)})[2:], [("checks", "fail"), ("develop", "todo"), ("main", "todo")])
        self.assertEqual(st({**op, "checks": ck()})[2:], [("checks", "done"), ("develop", "wait"), ("main", "todo")])
        mg = {"state": "MERGED", "base": "develop", "checks": ck(f=1)}
        self.assertEqual(st(mg)[2:], [("checks", "done"), ("develop", "done"), ("main", "wait")])
        self.assertEqual(st(mg, main=True)[3:], [("develop", "done"), ("main", "done")])
        self.assertEqual(st({**op, "base": "main", "checks": ck()})[3:], [("develop", "todo"), ("main", "wait")])   # release PR
        self.assertEqual(st({"state": "MERGED", "base": "main"}, dev=False)[3:], [("main", "done")])
        self.assertEqual(st({"state": "CLOSED", "base": "develop"})[:3], [("branch", "done"), ("pr", "fail"), ("checks", "todo")])

    def test_flow_here(self):
        a = self.repo("alpha")
        git(a, "branch", "develop")
        wt = self.work / "alpha-wt-1"
        git(a, "worktree", "add", "-q", "-b", "fix/2-b", str(wt), "develop")
        (wt / "f.txt").write_text("x"), git(wt, "add", "."), git(wt, "commit", "-q", "-m", "c1")
        (wt / "dirty.txt").write_text("x")
        f = self.m.flow_here(str(wt), "fix/2-b", None)
        self.assertEqual((f["branch"], f["ahead"], f["dirty"], f["pr"]), ("fix/2-b", 1, 1, None))
        self.assertEqual([(x["id"], x["state"]) for x in f["stages"]],
                         [("branch", "run"), ("pr", "todo"), ("checks", "todo"), ("develop", "todo"), ("main", "todo")])
        pr = {"number": 8, "state": "OPEN", "title": "Fix b", "url": "https://github.com/o/alpha/pull/8", "base": "develop",
              "checks": {"passed": 1, "failed": 0, "pending": 1}, "body": "not passed on"}
        f = self.m.flow_here(str(wt), "fix/2-b", pr)
        self.assertEqual([x["state"] for x in f["stages"]], ["done", "done", "run", "todo", "todo"])
        self.assertEqual(f["pr"], {k: pr[k] for k in ("number", "state", "title", "url", "base", "checks")})
        # merged into develop and develop released to main: every stage done
        git(a, "checkout", "-q", "develop"), git(a, "merge", "-q", "--no-ff", "-m", "m", "fix/2-b")
        oid = subprocess.run(["git", "rev-parse", "HEAD"], cwd=a, capture_output=True, text=True).stdout.strip()
        merged = {**pr, "state": "MERGED", "merge": oid}
        self.assertEqual([x["state"] for x in self.m.flow_here(str(wt), "fix/2-b", merged)["stages"]][-2:], ["done", "wait"])
        # a session on develop: develop -> main with the commits not yet released
        d = self.m.flow_here(str(a), "develop", None)
        self.assertEqual((d["ahead"], [(x["id"], x["state"]) for x in d["stages"]]), (1, [("develop", "done"), ("main", "wait")]))   # one commit; its merge commit does not count
        git(a, "checkout", "-q", "main"), git(a, "merge", "-q", "--ff-only", "develop")
        self.assertEqual([x["state"] for x in self.m.flow_here(str(wt), "fix/2-b", merged)["stages"]], ["done"] * 5)
        git(a, "checkout", "-q", "develop")
        d = self.m.flow_here(str(a), "develop", None)
        self.assertEqual((d["ahead"], d["stages"][-1]["state"]), (0, "done"))
        # a back-merge (a merge commit with no new content) is not pending
        git(a, "checkout", "-q", "-b", "rel", "main"), git(a, "commit", "-q", "--allow-empty", "-m", "Release")
        git(a, "checkout", "-q", "main"), git(a, "merge", "-q", "--ff-only", "rel")
        git(a, "checkout", "-q", "develop"), git(a, "merge", "-q", "--no-ff", "-m", "back", "rel")
        git(a, "checkout", "-q", "main"), git(a, "merge", "-q", "--no-ff", "-m", "noop", "develop")   # main has every commit again
        git(a, "checkout", "-q", "develop"), git(a, "merge", "-q", "--no-ff", "-m", "back2", "main")
        d = self.m.flow_here(str(a), "develop", None)
        self.assertEqual((d["ahead"], d["stages"][-1]["state"]), (0, "done"))
        # on main the tree still shows the tasks in flight (the worktree); nothing on a detached HEAD or outside git
        m = self.m.flow_here(str(a), "main", None)
        self.assertEqual(([l["branch"] for l in m["lanes"]], m["stages"]), (["fix/2-b"], []))
        self.assertIsNone(self.m.flow_here(str(a), "HEAD (detached)", None))
        plain = self.work / "plain"
        plain.mkdir()
        self.assertIsNone(self.m.flow_here(str(plain), "x", None))

    def test_flow_here_without_develop(self):
        a = self.repo("beta")
        git(a, "checkout", "-q", "-b", "feature/4-x")
        self.assertEqual([x["id"] for x in self.m.flow_here(str(a), "feature/4-x", None)["stages"]], ["branch", "pr", "checks", "main"])
        git(a, "checkout", "-q", "main")
        self.assertIsNone(self.m.flow_here(str(a), "main", None))   # no task in flight: nothing to draw

    def test_flow_lanes(self):
        a = self.repo("gamma")
        git(a, "branch", "develop")
        wt = self.work / "gamma-wt-5"
        git(a, "worktree", "add", "-q", "-b", "fix/5-w", str(wt), "develop")
        (wt / "w.txt").write_text("x"), git(wt, "add", "."), git(wt, "commit", "-q", "-m", "w1")
        git(a, "checkout", "-q", "-b", "feature/6-done", "develop")
        (a / "d.txt").write_text("x"), git(a, "add", "."), git(a, "commit", "-q", "-m", "d1")
        git(a, "checkout", "-q", "develop"), git(a, "merge", "-q", "--no-ff", "-m", "m6", "feature/6-done")
        oid = subprocess.run(["git", "rev-parse", "HEAD"], cwd=a, capture_output=True, text=True).stdout.strip()
        git(a, "checkout", "-q", "-b", "feature/7-mine", "develop")
        ck = {"passed": 1, "failed": 0, "pending": 1}
        prs = [{"number": 9, "title": "W", "url": "u9", "state": "OPEN", "head": "fix/5-w", "base": "develop", "checks": ck, "merge": None},
               {"number": 8, "title": "Done", "url": "u8", "state": "MERGED", "head": "feature/6-done", "base": "develop", "checks": ck, "merge": oid},
               {"number": 7, "title": "Old", "url": "u7", "state": "MERGED", "head": "feature/1-old", "base": "develop", "checks": ck,
                "merge": "f" * 40},                     # unknown locally: left out
               {"number": 6, "title": "Other", "url": "u6", "state": "OPEN", "head": "feature/2-remote", "base": "develop", "checks": ck, "merge": None},
               {"number": 5, "title": "Release", "url": "u5", "state": "OPEN", "head": "develop", "base": "main", "checks": ck, "merge": None}]
        f = self.m.flow_here(str(a), "feature/7-mine", None, prs)
        lanes = [(l["branch"], l["mine"], l["local"], l["ahead"], (l["pr"] or {}).get("number")) for l in f["lanes"]]
        self.assertEqual(lanes, [("feature/7-mine", True, True, 0, None), ("fix/5-w", False, True, 1, 9),
                                 ("feature/6-done", False, True, 0, 8), ("feature/2-remote", False, False, None, 6)])
        self.assertEqual([x["state"] for x in f["lanes"][2]["stages"]], ["done", "done", "done", "done", "wait"])
        self.assertEqual((f["trunk"], f["pending"], f["release"]["number"], f["more"]), ("develop", 1, 5, 0))
        # released: the merged lane leaves the tree; the cap counts the rest
        git(a, "checkout", "-q", "main"), git(a, "merge", "-q", "--ff-only", "develop"), git(a, "checkout", "-q", "feature/7-mine")
        f = self.m.flow_here(str(a), "feature/7-mine", None, prs)
        self.assertEqual(([l["branch"] for l in f["lanes"]], f["pending"]), (["feature/7-mine", "fix/5-w", "feature/2-remote"], 0))
        many = [{**prs[3], "number": 100 + i, "head": f"feature/{100 + i}-x"} for i in range(8)]
        f = self.m.flow_here(str(a), "feature/7-mine", None, many)
        self.assertEqual((len(f["lanes"]), f["more"]), (self.m.FLOW_LANES, 4))
        # gitflow release: a branch with a PR into main, then one back into develop. Released, it is not pending
        rev = lambda: subprocess.run(["git", "rev-parse", "HEAD"], cwd=a, capture_output=True, text=True).stdout.strip()
        git(a, "checkout", "-q", "-b", "chore/10-release-1.0", "develop"), git(a, "commit", "-q", "--allow-empty", "-m", "1.0")
        git(a, "checkout", "-q", "main"), git(a, "merge", "-q", "--no-ff", "-m", "rel", "chore/10-release-1.0")
        to_main = rev()
        git(a, "checkout", "-q", "develop"), git(a, "merge", "-q", "--no-ff", "-m", "back", "chore/10-release-1.0")
        back = rev()
        git(a, "checkout", "-q", "feature/7-mine")
        rel = [{**prs[0], "number": 21, "state": "MERGED", "head": "chore/10-release-1.0", "base": "develop", "merge": back},
               {**prs[0], "number": 20, "state": "MERGED", "head": "chore/10-release-1.0", "base": "main", "merge": to_main},
               {**prs[0], "number": 22, "state": "OPEN", "head": "chore/11-release-1.1", "base": "main"},
               {**prs[0], "number": 23, "state": "OPEN", "head": "release/1.2", "base": "develop"}]
        f = self.m.flow_here(str(a), "feature/7-mine", None, rel)
        lanes = {l["branch"]: l for l in f["lanes"]}
        self.assertNotIn("chore/10-release-1.0", lanes)
        self.assertEqual((f["pending"], lanes["chore/11-release-1.1"]["release"], lanes["release/1.2"]["release"], lanes["fix/5-w"]["release"]),
                         (0, True, True, False))
        self.assertEqual([x["id"] for x in lanes["chore/11-release-1.1"]["stages"]], ["branch", "pr", "checks", "main"])
        # its own session sees the release lane from the PR into main, not the back-merge PR
        git(a, "checkout", "-q", "chore/10-release-1.0")
        f = self.m.flow_here(str(a), "chore/10-release-1.0", {**rel[0], "checks": {}}, rel)
        self.assertEqual((f["lanes"][0]["release"], f["pr"]["number"], [x["state"] for x in f["stages"]]), (True, 20, ["done"] * 4))

    def test_prmap_failure_is_empty(self):
        os.environ["ADRAR_GITHUB"] = "1"
        self.sess(self.repo("alpha", remote="git@github.com:o/alpha.git"), "a1")
        self.gh(fail=True)
        self.m.prmap_info()
        self.assertEqual(self.prmap_settled()["repos"], {"o/alpha": {}})

    def test_mywork_gh_missing(self):
        os.environ["ADRAR_GITHUB"] = "1"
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

    def test_send_confirmed_presses_enter_again_while_the_text_stays(self):
        sent, keys = [], []
        self.m.send_text = lambda name, text, enter=True: sent.append((name, text, enter))
        orig = self.m.tmux
        self.m.tmux = lambda *a, **k: keys.append(a)
        self.m.has_input_box = lambda name: name == "n1"
        try:
            pending = iter([False, True, True, False])   # box empty, typed text shows, first Enter is lost, second taken
            self.m.input_pending = lambda name, probe: next(pending, False)
            self.assertTrue(self.m.send_confirmed("n1", "hi there", confirm=0.2))
            self.assertEqual([a for a in keys if a[-1] == "Enter"], [("send-keys", "-t", "n1", "Enter")] * 2)
            keys.clear()
            t0 = time.time()                          # no input box (a menu): text and Enter at once, as before
            self.assertTrue(self.m.send_confirmed("n2", "1"))
            self.assertLess(time.time() - t0, 0.5)
            self.m.has_input_box = lambda name: True    # the box already shows the text (grey suggestion): same
            self.m.input_pending = lambda name, probe: True
            t0 = time.time()
            self.assertTrue(self.m.send_confirmed("n3", "run the tests"))
            self.assertLess(time.time() - t0, 0.5)
        finally:
            self.m.tmux = orig
        self.assertEqual(sent, [("n1", "hi there", False), ("n2", "1", True), ("n3", "run the tests", True)])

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
                c.request("GET", path, headers={"X-Adrar-Token": self.m.Handler.token})
                r = c.getresponse()
                body = r.read()
                self.assertEqual(r.status, 200)
                self.assertIn(key, json.loads(body))
        finally:
            srv.shutdown()
            srv.server_close()


if __name__ == "__main__":
    unittest.main()

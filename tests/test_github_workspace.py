import http.client
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tests"))
from gh_fixtures import write_fixtures  # noqa: E402

KEYS = ("PATH", "HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "ATLAS_GITHUB", "ATLAS_GITHUB_WRITE", "FAKE_GH_DIR", "FAKE_GH_FAIL", "ATLAS_TMUX_SOCKET")


def git(cwd, *a):
    return subprocess.run(["git", "-c", "user.email=t@t", "-c", "user.name=t", *a], cwd=cwd, capture_output=True, text=True, check=True).stdout


class Workspace(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.old = {k: os.environ.get(k) for k in KEYS}
        self.fx = write_fixtures(self.tmp / "fx")
        os.environ.update({"HOME": str(self.tmp), "XDG_CONFIG_HOME": str(self.tmp / "c"), "XDG_STATE_HOME": str(self.tmp / "s"),
                           "PATH": f"{self.fx}:{self.old['PATH']}", "ATLAS_GITHUB": "1", "FAKE_GH_DIR": str(self.fx),
                           "ATLAS_TMUX_SOCKET": f"w{os.getpid()}"})
        os.environ.pop("ATLAS_GITHUB_WRITE", None)
        os.environ.pop("FAKE_GH_FAIL", None)
        spec = importlib.util.spec_from_file_location("atlas_command_ws", ROOT / "atlas_command.py")
        self.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.m)
        self.repo = self.tmp / "repo"
        self.repo.mkdir()
        git(self.repo, "init", "-q", "-b", "main")
        (self.repo / "a").write_text("1")
        git(self.repo, "add", ".")
        git(self.repo, "commit", "-qm", "init")
        git(self.repo, "remote", "add", "origin", "git@github.com:o/r.git")
        git(self.repo, "checkout", "-qb", "feat/x")
        (self.repo / "b").write_text("2")
        git(self.repo, "add", ".")
        git(self.repo, "commit", "-qm", "Add b")
        git(self.repo, "update-ref", "refs/remotes/origin/main", "main")

    def tearDown(self):
        for k, v in self.old.items():
            os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
        shutil.rmtree(self.tmp, ignore_errors=True)

    def calls(self):
        p = self.fx / "calls.jsonl"
        return [json.loads(x) for x in p.read_text().splitlines()] if p.exists() else []

    def last(self):
        return self.calls()[-1]

    def get(self, path, **q):
        return self.m.gh_get(path, {k: [str(v)] for k, v in q.items()}, str(self.repo))

    def act(self, **b):
        return self.m.gh_action({"repo": "o/r", **b}, str(self.repo))

    def write_on(self):
        os.environ["ATLAS_GITHUB_WRITE"] = "1"

    # ---- read endpoints ----
    def test_issue_detail(self):
        d = self.get("/api/gh/item", repo="o/r", kind="issue", n=21)
        self.assertEqual((d["number"], d["state"], d["author"], d["milestone"]), (21, "OPEN", "octo-dev", "v0.2"))
        self.assertEqual(d["labels"][0], {"name": "enhancement", "color": "a2eeef"})
        self.assertEqual([c["author"] for c in d["comments"]], ["ana", "bo"])
        rel = {(x["number"], x["rel"]) for x in d["links"]}
        self.assertEqual(rel, {(4705, "closed_by"), (19, "closes"), (7, "mentioned")})
        self.assertEqual(d["timeline"][0]["kind"], "opened")
        argv = self.last()["argv"]
        self.assertEqual(argv[:5], ["issue", "view", "21", "-R", "o/r"])

    def test_pr_detail(self):
        d = self.get("/api/gh/item", repo="o/r", kind="pr", n=4705)
        self.assertEqual((d["base"], d["head"], d["review"]), ("main", "feat", "REVIEW_REQUIRED"))
        self.assertEqual(d["files"][0], {"path": "ui/app.js", "add": 20, "del": 3})
        self.assertEqual(d["commits"][0]["oid"], "abcdef1")
        self.assertEqual(d["checks"], {"passed": 1, "failed": 1, "pending": 0})
        self.assertEqual(d["reviews"][0]["state"], "COMMENTED")
        self.assertIn("commit", [e["kind"] for e in d["timeline"]])
        self.assertEqual(d["links"][0]["number"], 21)

    def test_item_cached_30s(self):
        self.get("/api/gh/item", repo="o/r", kind="issue", n=21)
        n = len(self.calls())
        self.get("/api/gh/item", repo="o/r", kind="issue", n=21)
        self.assertEqual(len(self.calls()), n)
        for k in list(self.m._ghc):
            t, v = self.m._ghc[k]
            self.m._ghc[k] = (t - 31, v)
        self.get("/api/gh/item", repo="o/r", kind="issue", n=21)
        self.assertEqual(len(self.calls()), n + 1)

    def test_run_detail_and_log(self):
        r = self.get("/api/gh/run", repo="o/r", id=2)
        self.assertEqual((r["status"], r["conclusion"], r["steps_total"], r["steps_done"]), ("completed", "failure", 4, 3))
        self.assertEqual(r["jobs"][1]["steps"][1], {"n": 2, "name": "Run ruff", "status": "completed", "conclusion": "failure", "secs": 50})
        self.assertIsNone(r["jobs"][1]["steps"][2]["secs"])
        lg = self.get("/api/gh/runlog", repo="o/r", id=2)
        self.assertEqual(lg["lines"][0], {"job": "lint", "step": "Run ruff", "text": "error: unused import `os`"})   # ANSI and timestamp stripped
        self.assertNotIn("\x1b", json.dumps(lg))
        self.assertEqual(self.last()["argv"], ["run", "view", "2", "-R", "o/r", "--log-failed"])

    def test_runlog_cap(self):
        (self.fx / "run_log.txt").write_text("j\ts\tt " + "x" * 100 + "\n" * 1 + ("j\ts\t2026-01-01T00:00:00Z " + "y" * 900 + "\n") * 600)
        lg = self.get("/api/gh/runlog", repo="o/r", id=2)
        self.assertTrue(lg["truncated"])
        self.assertLessEqual(sum(len(x["text"]) for x in lg["lines"]), 300 * 1024)

    def test_list_filters_use_single_argv_elements(self):
        d = self.get("/api/gh/list", repo="o/r", kind="issue", state="closed", label="good first", author="ana", assignee="bo", q="crash; rm -rf /")
        self.assertEqual(d["items"][0]["number"], 21)
        argv = self.last()["argv"]
        for want in ("--state=closed", "--label=good first", "--author=ana", "--assignee=bo", "--search=crash; rm -rf /"):
            self.assertIn(want, argv)
        self.assertEqual(argv[:2], ["issue", "list"])
        self.get("/api/gh/list", repo="o/r", kind="pr", state="merged", q="--web")
        self.assertIn("--search=--web", self.last()["argv"])

    def test_list_validation(self):
        bad = [dict(kind="issue", state="merged"), dict(kind="x"), dict(kind="pr", author="a b"), dict(kind="pr", assignee="-x;"),
               dict(kind="pr", label="a" * 101), dict(kind="pr", q="a" * 201), dict(kind="pr", q="a\nb")]
        for q in bad:
            with self.assertRaises(self.m.GhBad, msg=str(q)):
                self.get("/api/gh/list", repo="o/r", **q)

    def test_repo_view_and_labels(self):
        r = self.get("/api/gh/repo", repo="o/r")
        self.assertEqual((r["visibility"], r["stars"], r["default_branch"]), ("private", 42, "main"))
        self.assertEqual(r["branches"][1]["pr"], 4705)
        self.assertEqual(r["releases"][0]["tag"], "v1.2.0")
        self.assertEqual((r["milestones"][0]["open"], r["milestones"][0]["closed"]), (3, 7))
        self.assertEqual(r["activity"][0]["author"], "octo-dev")
        self.assertEqual(r["activity"][1]["author"], "Ana")
        self.assertEqual(self.last()["argv"][:3], ["api", "graphql", "-f"])
        self.assertEqual([x["name"] for x in self.get("/api/gh/labels", repo="o/r")["labels"]], ["bug", "enhancement", "ui"])

    def test_validation(self):
        bad = [("/api/gh/item", dict(repo="o/r;ls", kind="issue", n=1)), ("/api/gh/item", dict(repo="o", kind="issue", n=1)),
               ("/api/gh/item", dict(repo="o/r", kind="issue", n="1;ls")), ("/api/gh/item", dict(repo="o/r", kind="issue", n=0)),
               ("/api/gh/item", dict(repo="o/r", kind="repo", n=1)), ("/api/gh/item", dict(repo="o/r", kind="pr", n="-1")),
               ("/api/gh/run", dict(repo="o/r", id="abc")), ("/api/gh/runlog", dict(repo="o/r", id="1 2")),
               ("/api/gh/item", dict(repo="../r", kind="issue", n=1))]
        for path, q in bad:
            with self.assertRaises(self.m.GhBad, msg=str(q)) as c:
                self.get(path, **q)
            self.assertEqual(c.exception.code, 400)
        self.assertEqual(self.calls(), [])

    def test_repo_not_allowed(self):
        with self.assertRaises(self.m.GhBad) as c:
            self.get("/api/gh/item", repo="evil/other", kind="issue", n=1)
        self.assertEqual(c.exception.code, 403)
        self.assertEqual(self.calls(), [])
        self.assertTrue(self.get("/api/gh/labels", repo="O/R"))   # case-insensitive match of the session's repo

    def test_disabled(self):
        os.environ["ATLAS_GITHUB"] = "0"
        with self.assertRaises(self.m.GhBad) as c:
            self.get("/api/gh/labels", repo="o/r")
        self.assertEqual(c.exception.code, 403)
        with self.assertRaises(self.m.GhBad) as c:
            self.act(action="rerun", id=1)
        self.assertEqual(c.exception.code, 403)

    # ---- write actions ----
    def test_write_flag_off(self):
        for b in ({"action": "comment", "kind": "issue", "number": 1, "body": "x"}, {"action": "rerun", "id": 1},
                  {"action": "merge", "number": 1, "method": "merge"}):
            with self.assertRaises(self.m.GhBad) as c:
                self.act(**b)
            self.assertEqual(c.exception.code, 403)
        self.assertEqual(self.calls(), [])
        self.assertFalse(self.m.github_info(str(self.repo)).get("write"))
        os.environ["ATLAS_GITHUB_WRITE"] = "1"
        os.environ["ATLAS_GITHUB"] = "0"
        self.assertFalse(self.m.gh_write_enabled())   # write requires read

    def test_comment_uses_body_file(self):
        self.write_on()
        txt = "hello `$(id)` \"quoted\" ; rm -rf /\nline2"
        r = self.act(action="comment", kind="issue", number=21, body=txt)
        self.assertTrue(r["ok"])
        c = self.last()
        self.assertEqual(c["argv"][:6], ["issue", "comment", "21", "-R", "o/r", "--body-file"])
        self.assertEqual(len(c["argv"]), 7)
        self.assertEqual(c["body"], txt)
        self.assertFalse(os.path.exists(c["argv"][6]))   # temp file removed
        self.act(action="comment", kind="pr", number=4705, body="x")
        self.assertEqual(self.last()["argv"][:3], ["pr", "comment", "4705"])

    def test_size_caps(self):
        self.write_on()
        with self.assertRaises(self.m.GhBad):
            self.act(action="comment", kind="issue", number=1, body="x" * (65 * 1024 + 1))
        with self.assertRaises(self.m.GhBad):
            self.act(action="comment", kind="issue", number=1, body="  ")
        with self.assertRaises(self.m.GhBad):
            self.act(action="create_issue", title="t" * 257, body="")
        with self.assertRaises(self.m.GhBad):
            self.act(action="create_issue", title="a\nb", body="")
        self.act(action="comment", kind="issue", number=1, body="x" * (65 * 1024))
        self.assertEqual(len(self.calls()), 1)

    def test_create_issue(self):
        self.write_on()
        r = self.act(action="create_issue", title="Fix it", body="details", labels=["bug", "ui"])
        self.assertEqual(r["url"], "https://github.com/o/r/issues/99")
        a = self.last()
        self.assertEqual(a["argv"][:9], ["issue", "create", "-R", "o/r", "--title", "Fix it", "--body-file", a["argv"][7], "--label"])
        self.assertEqual(a["argv"][9:], ["bug", "--label", "ui"])
        self.assertEqual(a["body"], "details")
        with self.assertRaises(self.m.GhBad):
            self.act(action="create_issue", title="x", labels=["nope"])
        n = len(self.calls())
        with self.assertRaises(self.m.GhBad):
            self.act(action="create_issue", title="x", labels="bug")
        self.assertEqual(len(self.calls()), n)

    def test_create_pr_needs_pushed_branch(self):
        self.write_on()
        d = self.m.gh_pr_draft("o/r", str(self.repo))
        self.assertEqual((d["branch"], d["base"], d["pushed"], d["title"]), ("feat/x", "main", False, "Add b"))
        with self.assertRaises(self.m.GhBad) as c:
            self.act(action="create_pr", title="T", body="B")
        self.assertEqual(c.exception.code, 409)
        self.assertIn("push", str(c.exception))
        self.assertFalse(any(x["argv"][:2] == ["pr", "create"] for x in self.calls()))
        git(self.repo, "update-ref", "refs/remotes/origin/feat/x", "HEAD")
        r = self.act(action="create_pr", title="T", body="B")
        self.assertEqual(r["url"], "https://github.com/o/r/pull/99")
        a = self.last()
        self.assertEqual(a["argv"][:10], ["pr", "create", "-R", "o/r", "--head", "feat/x", "--base", "main", "--title", "T"])
        self.assertEqual(a["argv"][10], "--body-file")
        self.assertEqual(a["body"], "B")
        # the branch comes from the session, never from the client
        self.act(action="create_pr", title="T", body="B", branch="evil", base="evil")
        self.assertNotIn("evil", self.last()["argv"])

    def test_create_pr_existing_blocks(self):
        self.write_on()
        git(self.repo, "update-ref", "refs/remotes/origin/feat/x", "HEAD")
        (self.fx / "list_head.json").write_text('[{"number": 8}]')
        with self.assertRaises(self.m.GhBad) as c:
            self.act(action="create_pr", title="T")
        self.assertEqual(c.exception.code, 409)

    def test_labels(self):
        self.write_on()
        self.act(action="labels", kind="issue", number=21, add=["bug"], remove=["ui", "a b"])
        self.assertEqual(self.last()["argv"], ["issue", "edit", "21", "-R", "o/r", "--add-label=bug", "--remove-label=ui", "--remove-label=a b"])
        self.act(action="labels", kind="pr", number=4705, add=["x"])
        self.assertEqual(self.last()["argv"][:2], ["pr", "edit"])
        for b in (dict(add=[], remove=[]), dict(add=["a,b"]), dict(add=[""]), dict(add="bug")):
            with self.assertRaises(self.m.GhBad):
                self.act(action="labels", kind="issue", number=1, **b)

    def test_review(self):
        self.write_on()
        self.act(action="review", number=4705, review="approve", body="")
        self.assertEqual(self.last()["argv"], ["pr", "review", "4705", "-R", "o/r", "--approve"])
        self.act(action="review", number=4705, review="request_changes", body="please fix")
        a = self.last()
        self.assertEqual(a["argv"][:6], ["pr", "review", "4705", "-R", "o/r", "--request-changes"])
        self.assertEqual((a["argv"][6], a["body"]), ("--body-file", "please fix"))
        self.act(action="review", number=4705, review="comment", body="note")
        self.assertEqual(self.last()["argv"][5], "--comment")
        with self.assertRaises(self.m.GhBad):
            self.act(action="review", number=4705, review="request_changes", body="")
        with self.assertRaises(self.m.GhBad):
            self.act(action="review", number=4705, review="merge", body="x")

    def test_merge_preconditions(self):
        self.write_on()
        w = lambda **o: (self.fx / "pr_merge.json").write_text(json.dumps({"state": "OPEN", "isDraft": False, "mergeable": "MERGEABLE",   # noqa: E731
                                                                          "statusCheckRollup": [{"status": "COMPLETED", "conclusion": "SUCCESS"}], **o}))
        merges = lambda: [c for c in self.calls() if c["argv"][:2] == ["pr", "merge"]]   # noqa: E731
        self.act(action="merge", number=4705, method="squash", delete_branch=True)
        self.assertEqual(merges()[-1]["argv"], ["pr", "merge", "4705", "-R", "o/r", "--squash", "--delete-branch"])
        self.act(action="merge", number=4705, method="rebase")
        self.assertEqual(merges()[-1]["argv"], ["pr", "merge", "4705", "-R", "o/r", "--rebase"])
        n = len(merges())
        for o in ({"state": "CLOSED"}, {"isDraft": True}, {"mergeable": "CONFLICTING"}, {"mergeable": "UNKNOWN"}):
            w(**o)
            with self.assertRaises(self.m.GhBad, msg=str(o)) as c:
                self.act(action="merge", number=4705, method="merge")
            self.assertEqual(c.exception.code, 409)
        w(statusCheckRollup=[{"status": "COMPLETED", "conclusion": "FAILURE"}])
        with self.assertRaises(self.m.GhBad):
            self.act(action="merge", number=4705, method="merge")
        w(statusCheckRollup=[{"status": "IN_PROGRESS"}])
        with self.assertRaises(self.m.GhBad):
            self.act(action="merge", number=4705, method="merge")
        self.assertEqual(len(merges()), n)
        self.act(action="merge", number=4705, method="merge", force=True)   # override: failing / pending checks only
        self.assertEqual(merges()[-1]["argv"], ["pr", "merge", "4705", "-R", "o/r", "--merge"])
        w(mergeable="CONFLICTING")
        with self.assertRaises(self.m.GhBad):
            self.act(action="merge", number=4705, method="merge", force=True)
        with self.assertRaises(self.m.GhBad):
            self.act(action="merge", number=4705, method="octopus")

    def test_rerun(self):
        self.write_on()
        self.act(action="rerun", id=2)
        self.assertEqual(self.last()["argv"], ["run", "rerun", "2", "-R", "o/r", "--failed"])
        with self.assertRaises(self.m.GhBad):
            self.act(action="rerun", id="2;ls")

    def test_write_validation_and_unknown(self):
        self.write_on()
        for b in ({"action": "delete_repo"}, {"action": "comment", "kind": "issue", "number": "1;x", "body": "x"},
                  {"action": "comment", "kind": "wiki", "number": 1, "body": "x"}, {"action": "comment", "kind": "issue", "number": 1, "body": 5}):
            with self.assertRaises(self.m.GhBad):
                self.act(**b)
        with self.assertRaises(self.m.GhBad) as c:
            self.m.gh_action({"action": "rerun", "id": 1, "repo": "evil/x"}, str(self.repo))
        self.assertEqual(c.exception.code, 403)
        self.assertEqual(self.calls(), [])

    def test_cache_invalidation_after_write(self):
        self.write_on()
        self.get("/api/gh/item", repo="o/r", kind="issue", n=21)
        n = len(self.calls())
        self.act(action="comment", kind="issue", number=21, body="x")
        self.get("/api/gh/item", repo="o/r", kind="issue", n=21)
        self.assertEqual(len(self.calls()), n + 2)   # the comment, then a fresh read
        self.m._gh[("o", "r", "feat/x")] = {"t": 123.0, "val": {}, "busy": False}
        self.act(action="rerun", id=2)
        self.assertEqual(self.m._gh[("o", "r", "feat/x")]["t"], 0)

    def test_gh_error_is_reported(self):
        self.write_on()
        os.environ["FAKE_GH_FAIL"] = "1"
        with self.assertRaises(self.m.GhError) as c:
            self.act(action="rerun", id=2)
        self.assertIn("fake gh failure", str(c.exception))

    def test_nothing_sensitive_logged(self):
        self.write_on()
        import io
        import contextlib
        buf = io.StringIO()
        with contextlib.redirect_stderr(buf), contextlib.redirect_stdout(buf):
            self.act(action="comment", kind="issue", number=1, body="SECRET-TEXT")
        self.assertNotIn("SECRET-TEXT", buf.getvalue())
    # ---- session work view ----
    def settled_get(self, path, **q):
        import time
        for _ in range(100):
            d = self.get(path, **q)
            if not (d.get("github") or {}).get("refreshing") and not (d.get("github") or {}).get("loading"):
                return d
            time.sleep(0.05)
        self.fail("refresh did not finish")

    def test_work_endpoint_pr_issue_and_link(self):
        d = self.settled_get("/api/gh/work", session="claude:abc")
        self.assertEqual(d["github"]["pr"]["number"], 4705)
        self.assertEqual(d["link"], {"number": 21, "source": "pr"})
        self.assertEqual((d["issue"]["number"], d["issue"]["title"]), (21, "Workbench panel: tabs"))
        self.assertNotIn("prs", d["github"])   # the lists belong to /api/gh/related
        # a link the user chose (no write flag needed: it is not a GitHub write) wins and is read back
        r = self.m.gh_set_link({"repo": "o/r", "number": 19}, str(self.repo), "claude:abc")
        self.assertEqual(r["links"], {"claude:abc": {"repo": "o/r", "number": 19}})
        d = self.get("/api/gh/work", session="claude:abc")
        self.assertEqual(d["link"], {"number": 19, "source": "manual"})
        self.assertEqual(d["issue"]["number"], 19)
        self.assertTrue(any(c["argv"][:3] == ["issue", "view", "19"] for c in self.calls()))

    def test_work_endpoint_without_pr_uses_branch_number(self):
        git(self.repo, "checkout", "-q", "-b", "fix/30-crash")
        (self.fx / "no_pr.txt").write_text("fix/30-crash\n")
        d = self.settled_get("/api/gh/work", session="claude:abc")
        self.assertIsNone(d["github"]["pr"])
        self.assertEqual(d["link"], {"number": 30, "source": "branch"})

    def test_related_endpoint_lists(self):
        d = self.settled_get("/api/gh/related", session="claude:abc")
        self.assertEqual([i["number"] for i in d["issues"]], [21, 19])
        self.assertEqual([p["number"] for p in d["prs"]], [4705])
        self.assertEqual({r["id"] for r in d["runs"]}, {2, 3})
        self.assertTrue(all("updated" in r for r in d["runs"]))

    def test_work_endpoints_need_github_on(self):
        os.environ["ATLAS_GITHUB"] = "0"
        for path in ("/api/gh/work", "/api/gh/related"):
            with self.assertRaises(self.m.GhBad):
                self.get(path, session="claude:abc")
        with self.assertRaises(self.m.GhBad):
            self.m.gh_set_link({"repo": "o/r", "number": 1}, str(self.repo), "claude:abc")


class WorkspaceHttp(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.old = {k: os.environ.get(k) for k in KEYS}
        fx = write_fixtures(self.tmp / "fx")
        os.environ.update({"HOME": str(self.tmp), "XDG_CONFIG_HOME": str(self.tmp / "c"), "XDG_STATE_HOME": str(self.tmp / "s"),
                           "PATH": f"{fx}:{self.old['PATH']}", "ATLAS_GITHUB": "1", "FAKE_GH_DIR": str(fx), "ATLAS_TMUX_SOCKET": f"w{os.getpid()}"})
        os.environ.pop("ATLAS_GITHUB_WRITE", None)
        spec = importlib.util.spec_from_file_location("atlas_command_wh", ROOT / "atlas_command.py")
        self.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.m)
        self.m.Handler.token = self.m.get_token()
        self.m.Handler.bound_host = "127.0.0.1"
        self.srv = ThreadingHTTPServer(("127.0.0.1", 0), self.m.Handler)
        self.port = self.srv.server_address[1]
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()
        for k, v in self.old.items():
            os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
        shutil.rmtree(self.tmp, ignore_errors=True)

    def req(self, method, path, body=None, token=True):
        h = {"X-Atlas-Token": self.m.Handler.token} if token else {}
        if body is not None:
            h["Content-Type"] = "application/json"
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        c.request(method, path, body=json.dumps(body) if body is not None else None, headers=h)
        r = c.getresponse()
        raw = r.read()
        try:
            data = json.loads(raw or b"{}")
        except ValueError:
            data = {}
        c.close()
        return r.status, data

    def test_unauthenticated(self):
        self.assertEqual(self.req("GET", "/api/gh/labels?repo=o/r", token=False)[0], 401)
        self.assertIn(self.req("POST", "/api/gh/action", {"action": "rerun"}, token=False)[0], (401, 403))

    def test_read_validation_over_http(self):
        self.assertEqual(self.req("GET", "/api/gh/item?repo=o%2Fr%3Bls&kind=issue&n=1")[0], 400)
        s, d = self.req("GET", "/api/gh/item?repo=evil%2Fx&kind=issue&n=1")
        self.assertEqual(s, 403)
        self.assertIn("not allowed", d["error"])

    def test_write_flag_off_is_403(self):
        s, d = self.req("POST", "/api/gh/action", {"action": "comment", "repo": "o/r", "kind": "issue", "number": 1, "body": "x"})
        self.assertEqual(s, 403)
        self.assertIn("ATLAS_GITHUB_WRITE", d["error"])
        self.assertFalse((Path(os.environ["FAKE_GH_DIR"]) / "calls.jsonl").exists())

    def test_write_flag_on_still_validates(self):
        os.environ["ATLAS_GITHUB_WRITE"] = "1"
        self.assertEqual(self.req("POST", "/api/gh/action", {"action": "nope", "repo": "o/r"})[0], 400)
        self.assertEqual(self.req("POST", "/api/gh/action", {"action": "rerun", "repo": "evil/x", "id": 1})[0], 403)


if __name__ == "__main__":
    unittest.main()

import importlib.util
import json
import os
import shutil
import tempfile
import time
import unittest
from pathlib import Path

from test_github import script

ROOT = Path(__file__).resolve().parent.parent


class Work(unittest.TestCase):
    """Session work data: issue detection and links, and the cache behaviour behind the live Work view."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.bin = self.tmp / "bin"
        self.bin.mkdir()
        self.work = self.tmp / "w"
        self.work.mkdir()
        self.n = self.tmp / "n"
        self.n.write_text("1")
        self.keys = ("PATH", "ATLAS_GITHUB", "HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME")
        self.env = {k: os.environ.get(k) for k in self.keys}
        os.environ.update({"HOME": str(self.tmp), "XDG_CONFIG_HOME": str(self.tmp / "c"), "XDG_STATE_HOME": str(self.tmp / "s"),
                           "PATH": f"{self.bin}:{self.env['PATH']}", "ATLAS_GITHUB": "1"})
        spec = importlib.util.spec_from_file_location("atlas_command_work", ROOT / "atlas_command.py")
        self.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.m)
        self.git()
        self.gh()

    def tearDown(self):
        for k, v in self.env.items():
            os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
        shutil.rmtree(self.tmp, ignore_errors=True)

    def git(self, branch="feature/29-work-panel"):
        script(self.bin / "git", f'''case "$*" in
"rev-parse --is-inside-work-tree") echo true;;
"remote") echo origin;;
"remote get-url origin") echo "git@github.com:o/r.git";;
"branch --show-current") echo "{branch}";;
esac
''')

    def gh(self, pr=True, fail=False):
        """A fake gh whose answers depend on the counter file $n: every list shows the current number."""
        (self.tmp / "pr.json").write_text(json.dumps({"number": 7, "title": "T", "state": "OPEN", "closingIssuesReferences": [
            {"number": 12, "url": "https://github.com/o/r/issues/12"}], "statusCheckRollup": []}))
        script(self.bin / "gh", f'''n=$(cat {self.n})
{"echo boom >&2; exit 1" if fail else ""}
case "$1 $2" in
"pr view") {"cat " + str(self.tmp) + "/pr.json" if pr else 'echo "no pull requests found" >&2; exit 1'};;
"run list") echo '[{{"databaseId":'$n',"name":"ci","status":"in_progress","conclusion":"","createdAt":"t","updatedAt":"u"}}]';;
"pr list") echo '[]';;
"issue list") echo '[{{"number":'$n',"title":"I"}}]';;
"issue view") echo '{{"number":'$3',"title":"Issue '$3'","state":"OPEN","labels":[],"assignees":[],"comments":[],"body":""}}';;
esac
''')

    def settled(self, fn=None):
        fn = fn or (lambda: self.m.github_info(str(self.work)))
        d = fn()
        for _ in range(100):
            if not (d.get("refreshing") or d.get("github", {}).get("refreshing")):
                return d
            time.sleep(0.05)
            d = fn()
        self.fail("refresh did not finish")

    def expire(self):
        for e in self.m._gh.values():
            e["t"] -= 1000

    # ---- branch names ----
    def test_branch_issue(self):
        f = self.m.branch_issue
        for b, n in (("feature/29-work-panel", 29), ("fix/30-x", 30), ("29-foo", 29), ("chore/7", 7), ("issue-31", 31),
                     ("feature/issue/32-x", 32), ("user/feature/5_x", 5)):
            self.assertEqual(f(b), n, b)
        for b in ("main", "develop", "feature/new-thing", "release-1.2", "feature/v2-x", "", None, "feature/12345678-x"):
            self.assertIsNone(f(b), b)

    # ---- link store ----
    def test_links_roundtrip_and_validation(self):
        good = {"claude:abc": {"repo": "o/r", "number": 4}, "atlas-1": {"repo": "o/r", "number": 9}}
        self.assertEqual(self.m.save_sidebar({"links": good})["links"], good)
        self.assertEqual(self.m.read_sidebar()["links"], good)
        self.m.save_sidebar({"pinned": []})   # other keys leave the links alone
        self.assertEqual(self.m.read_sidebar()["links"], good)
        for bad in ({"a b": {"repo": "o/r", "number": 1}}, {"x": {"repo": "o/r;x", "number": 1}}, {"x": {"repo": "o/r", "number": "1"}},
                    {"x": {"repo": "o/r", "number": True}}, {"x": {"repo": "o/r", "number": 0}}, {"x": 5}, [], "no"):
            with self.assertRaises(ValueError, msg=bad):
                self.m.save_sidebar({"links": bad})
        self.assertEqual(self.m.read_sidebar()["links"], good)

    def test_read_drops_malformed_links(self):
        self.m.CONF_DIR.mkdir(parents=True, exist_ok=True)
        self.m.SIDEBAR_FILE.write_text(json.dumps({"links": {"ok": {"repo": "o/r", "number": 2}, "bad": {"repo": "x"}, "n": 3}}))
        self.assertEqual(self.m.read_sidebar()["links"], {"ok": {"repo": "o/r", "number": 2}})

    def test_set_link_checks_repo_and_clears(self):
        self.m.projects_cached = lambda: {"projects": []}
        self.m.project_remote = lambda cwd: "o/r"
        r = self.m.gh_set_link({"repo": "o/r", "number": 5}, str(self.work), "claude:abc")
        self.assertEqual(r["links"]["claude:abc"], {"repo": "o/r", "number": 5})
        with self.assertRaises(self.m.GhBad):
            self.m.gh_set_link({"repo": "evil/x", "number": 5}, str(self.work), "claude:abc")
        with self.assertRaises(self.m.GhBad):
            self.m.gh_set_link({"repo": "o/r", "number": "5; rm"}, str(self.work), "claude:abc")
        with self.assertRaises(self.m.GhBad):
            self.m.gh_set_link({"repo": "o/r", "number": 5}, str(self.work), "bad key")
        self.assertEqual(self.m.gh_set_link({"repo": "o/r", "number": None}, str(self.work), "claude:abc")["links"], {})

    # ---- which issue a session shows ----
    def test_link_priority_manual_pr_branch(self):
        w = lambda: self.settled(lambda: self.m.gh_work(str(self.work), "claude:abc"))   # noqa: E731
        d = w()
        self.assertEqual(d["link"], {"number": 12, "source": "pr"})   # the PR closes #12; the branch says 29
        self.assertEqual(d["issue"]["title"], "Issue 12")
        self.gh(pr=False)
        self.expire()
        self.assertEqual(w()["link"], {"number": 29, "source": "branch"})
        self.m.save_sidebar({"links": {"claude:abc": {"repo": "o/r", "number": 40}}})
        d = w()
        self.assertEqual((d["link"], d["issue"]["number"]), ({"number": 40, "source": "manual"}, 40))
        self.assertEqual(self.m.gh_work(str(self.work), "claude:other")["link"]["source"], "branch")   # another session keeps its own link
        self.m.save_sidebar({"links": {"claude:abc": {"repo": "x/other", "number": 40}}})
        self.assertEqual(w()["link"]["source"], "branch")   # a link to another repository is ignored
        self.git(branch="main")
        self.gh(pr=False)
        self.expire()
        d = w()
        self.assertIsNone(d["link"])
        self.assertIsNone(d["issue"])

    # ---- staleness regression ----
    def test_stale_value_is_replaced_after_refresh(self):
        """The cache serves the previous value once while it refreshes (refreshing=True); asking again returns the new one."""
        d = self.settled()
        self.assertEqual((d["runs"][0]["id"], d["issues"][0]["number"]), (1, 1))
        t0 = d["fetched"]
        self.n.write_text("2")
        self.assertEqual(self.m.github_info(str(self.work))["runs"][0]["id"], 1)   # still within the TTL: cached
        self.expire()
        d = self.m.github_info(str(self.work))
        self.assertTrue(d["refreshing"])
        self.assertEqual(d["runs"][0]["id"], 1)   # the old value, flagged as refreshing: a client must ask again
        d = self.settled()
        self.assertEqual((d["runs"][0]["id"], d["issues"][0]["number"]), (2, 2))
        self.assertGreater(d["fetched"], t0)

    def test_ttls_are_aligned(self):
        self.assertLessEqual(self.m.GH_TTL, 10)
        self.assertLessEqual(self.m.GH_LIST_TTL, 30)
        self.assertLessEqual(self.m.GH_ITEM_TTL, 10)
        self.assertLessEqual(self.m.GH_RUN_TTL, 3)

    def test_branch_and_list_parts_refresh_independently(self):
        self.settled()
        calls = []
        orig = self.m.gh_json
        self.m.gh_json = lambda a: (calls.append(a[:2]), orig(a))[1]
        for k, e in self.m._gh.items():
            if len(k) == 3:
                e["t"] -= 15   # only the branch part (TTL 10) is due
        self.settled()
        self.assertEqual(sorted(map(tuple, calls)), [("pr", "view"), ("run", "list")])

    def test_failed_refresh_keeps_last_good_data(self):
        d = self.settled()
        self.assertEqual(d["pr"]["number"], 7)
        self.gh(fail=True)
        self.expire()
        d = self.settled()
        self.assertTrue(d["available"])
        self.assertEqual(d["pr"]["number"], 7)
        self.assertIn("boom", d["refresh_error"])
        self.gh()
        self.expire()
        self.assertNotIn("refresh_error", self.settled())

    def test_related_payload(self):
        d = self.settled(lambda: self.m.gh_related(str(self.work)))
        self.assertEqual([i["number"] for i in d["issues"]], [1])
        self.assertEqual(d["runs"][0]["updated"], "u")
        self.assertIn("fetched", d["github"])


if __name__ == "__main__":
    unittest.main()

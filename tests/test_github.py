import importlib.util
import json
import os
import stat
import tempfile
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PR = {"number": 7, "title": "Add x", "state": "OPEN", "isDraft": False, "url": "https://github.com/o/r/pull/7",
      "reviewDecision": "APPROVED", "mergeable": "MERGEABLE",
      "statusCheckRollup": [{"status": "COMPLETED", "conclusion": "SUCCESS"}, {"status": "COMPLETED", "conclusion": "FAILURE"},
                            {"status": "IN_PROGRESS", "conclusion": ""}, {"state": "SUCCESS"}],
      "closingIssuesReferences": [{"number": 3, "url": "https://github.com/o/r/issues/3"}],
      "body": "## Hi\n- x", "author": {"login": "ana"}, "createdAt": "2026-01-01T00:00:00Z", "comments": [{}, {}],
      "changedFiles": 4, "additions": 23, "deletions": 9, "baseRefName": "main"}
RUNS = [{"databaseId": 1, "name": "ci", "status": "completed", "conclusion": "success", "url": "u", "createdAt": "t", "event": "push"}]


def script(path, body):
    Path(path).write_text("#!/bin/sh\n" + body)
    os.chmod(path, 0o755)


class GitHub(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.bin = self.tmp / "bin"
        self.bin.mkdir()
        self.work = self.tmp / "w"
        self.work.mkdir()
        self.log = self.tmp / "gh.log"
        self.env = {k: os.environ.get(k) for k in ("PATH", "ATLAS_GITHUB", "HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME")}
        os.environ.update({"HOME": str(self.tmp), "XDG_CONFIG_HOME": str(self.tmp / "c"), "XDG_STATE_HOME": str(self.tmp / "s"),
                           "PATH": f"{self.bin}:{self.env['PATH']}", "ATLAS_GITHUB": "1"})
        spec = importlib.util.spec_from_file_location("atlas_command_gh", ROOT / "atlas_command.py")
        self.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.m)
        self.git(remote="git@github.com:o/r.git")
        self.gh()

    def tearDown(self):
        for k, v in self.env.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v

    def git(self, remote="", inside="true", branch="feat/x"):
        script(self.bin / "git", f'''case "$*" in
"rev-parse --is-inside-work-tree") echo {inside};;
"remote") [ -n "{remote}" ] && echo origin;;
"remote get-url origin") echo "{remote}";;
"branch --show-current") echo "{branch}";;
esac
''')

    def gh(self, pr=PR, fail=False):
        (self.tmp / "pr.json").write_text(json.dumps(pr))
        (self.tmp / "runs.json").write_text(json.dumps(RUNS))
        script(self.bin / "gh", f'''echo "$*" >> {self.log}
{"echo boom >&2; exit 1" if fail else ""}
case "$1 $2" in
"pr view") if [ "$(cat {self.tmp}/pr.json)" = "null" ]; then echo "no pull requests found for branch" >&2; exit 1; fi; cat {self.tmp}/pr.json;;
"run list") cat {self.tmp}/runs.json;;
"pr list") echo '[{{"number":1,"title":"A","author":{{"login":"bo"}},"isDraft":true,"updatedAt":"t","reviewDecision":""}},{{"number":2}}]';;
"issue list") echo '[{{"number":1,"title":"I","labels":[{{"name":"bug"}}],"assignees":[{{"login":"cy"}}],"updatedAt":"t"}}]';;
esac
''')

    def settled(self):
        d = self.m.github_info(str(self.work))
        for _ in range(100):
            if not d.get("refreshing"):
                return d
            time.sleep(0.05)
            d = self.m.github_info(str(self.work))
        self.fail("refresh did not finish")

    def calls(self):
        return self.log.read_text().splitlines() if self.log.exists() else []

    def test_disabled_never_calls_gh(self):
        os.environ["ATLAS_GITHUB"] = "0"
        self.assertEqual(self.m.github_info(str(self.work)), {"available": False, "reason": "disabled"})
        self.assertEqual(self.calls(), [])

    def test_gh_missing(self):
        (self.bin / "gh").unlink()
        os.environ["PATH"] = str(self.bin) + ":/nonexistent"
        self.assertEqual(self.m.github_info(str(self.work))["reason"], "gh-missing")

    def test_not_a_repo_and_non_github_remote(self):
        self.git(inside="false")
        self.assertEqual(self.m.github_info(str(self.work))["reason"], "no-repo")
        self.git(remote="https://gitlab.com/o/r.git")
        self.assertEqual(self.m.github_info(str(self.work))["reason"], "no-github")
        self.assertEqual(self.calls(), [])

    def test_pr_with_checks(self):
        self.m.github_info(str(self.work))
        d = self.settled()
        self.assertTrue(d["available"])
        self.assertEqual((d["repo"], d["branch"]), ("o/r", "feat/x"))
        self.assertEqual(d["pr"]["number"], 7)
        self.assertEqual(d["pr"]["checks"], {"passed": 2, "failed": 1, "pending": 1})
        self.assertEqual(d["pr"]["closes"][0]["number"], 3)
        self.assertEqual(d["runs"][0]["name"], "ci")
        self.assertEqual((d["open_prs"], d["open_issues"]), (2, 1))
        # the gh reads run concurrently, so check the call was made rather than its position
        self.assertTrue(any(c.startswith("pr view feat/x -R o/r --json") for c in self.calls()), self.calls())

    def test_extended_details_and_lists(self):
        self.m.github_info(str(self.work))
        d = self.settled()
        pr = d["pr"]
        self.assertEqual((pr["author"], pr["comments"], pr["changed_files"], pr["additions"], pr["deletions"]), ("ana", 2, 4, 23, 9))
        self.assertTrue(pr["body"].startswith("## Hi"))
        self.assertEqual([c["group"] for c in pr["check_items"]], ["passed", "failed", "pending", "passed"])
        self.assertEqual(d["prs"][0], {"number": 1, "title": "A", "author": "bo", "draft": True, "updated": "t", "review": None, "url": None})
        self.assertEqual(d["issues"][0]["labels"], ["bug"])
        self.assertEqual(d["issues"][0]["assignees"], ["cy"])
        self.assertEqual(len(d["repo_runs"]), 1)
        self.assertTrue(any(c.startswith("run list -R o/r --limit 10") for c in self.calls()))
        self.assertTrue(any(c.startswith("pr list -R o/r --state open --limit 100") for c in self.calls()))

    def test_check_items_urls_only_https(self):
        items = self.m.gh_check_items([{"name": "a", "status": "COMPLETED", "conclusion": "FAILURE", "detailsUrl": "javascript:x"},
                                       {"context": "b", "state": "SUCCESS", "targetUrl": "https://ci.example/b"}])
        self.assertIsNone(items[0]["url"])
        self.assertEqual((items[1]["name"], items[1]["url"], items[1]["group"]), ("b", "https://ci.example/b", "passed"))

    def test_no_pr(self):
        self.gh(pr=None)
        self.m.github_info(str(self.work))
        d = self.settled()
        self.assertTrue(d["available"])
        self.assertIsNone(d["pr"])
        self.assertEqual(len(d["runs"]), 1)

    def test_cache_reuse_and_stale_returns_last(self):
        self.m.github_info(str(self.work))
        self.settled()
        n = len(self.calls())
        self.assertEqual(n, 5)
        self.assertFalse(self.m.github_info(str(self.work))["refreshing"])
        self.assertEqual(len(self.calls()), n)
        for e in self.m._gh.values():
            e["t"] -= 120
        d = self.m.github_info(str(self.work))
        self.assertTrue(d["refreshing"])
        self.assertEqual(d["pr"]["number"], 7)   # last value returned while refreshing
        self.settled()
        self.assertEqual(len(self.calls()), 2 * n)

    def test_error_is_contained(self):
        self.gh(fail=True)
        self.m.github_info(str(self.work))
        d = self.settled()
        self.assertEqual((d["available"], d["reason"]), (False, "error"))
        self.assertIn("boom", d["message"])

    def test_regex_validation(self):
        p = self.m.parse_github_remote
        self.assertEqual(p("https://github.com/o/r.git"), ("o", "r"))
        self.assertEqual(p("https://user@github.com/o/r"), ("o", "r"))
        self.assertEqual(p("ssh://git@github.com/o/r.git"), ("o", "r"))
        self.assertEqual(p("git@github.com:o/my.repo.git"), ("o", "my.repo"))
        for bad in ("https://evil.com/github.com/o/r", "git@github.com:o/r/x", "https://github.com/-o/r",
                    "https://github.com/o/r;rm", "https://github.com/o/..", "", None):
            self.assertIsNone(p(bad), bad)
        v = self.m.valid_gh_branch
        self.assertTrue(v("feature/17-x"))
        for bad in ("-x", "a b", "a;b", "a..b", "", "x/", "$(id)"):
            self.assertFalse(v(bad), bad)
        self.git(remote="git@github.com:o/r.git", branch="--web")
        self.assertEqual(self.m.github_info(str(self.work))["reason"], "no-branch")
        self.assertEqual(self.calls(), [])


if __name__ == "__main__":
    unittest.main()

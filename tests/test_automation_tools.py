import importlib.util
import json
import os
import shutil
import stat
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOOLS = ROOT / "tools"


def run_tool(name, cwd, env=None):
    e = {**os.environ, **(env or {})}
    return subprocess.run([sys.executable, str(TOOLS / name)], cwd=cwd, capture_output=True, text=True, timeout=120, env=e)


def git(cwd, *args):
    subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.com", *args], cwd=cwd, check=True, capture_output=True)


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, ignore_errors=True)


@unittest.skipUnless(shutil.which("git"), "git not installed")
class GitHygiene(Base):
    def test_not_a_repository(self):
        r = run_tool("git_hygiene.py", self.tmp)
        self.assertEqual(r.returncode, 2)

    def test_clean_repository(self):
        git(self.tmp, "init", "-q", "-b", "main")
        git(self.tmp, "commit", "-q", "--allow-empty", "-m", "first")
        r = run_tool("git_hygiene.py", self.tmp)
        self.assertEqual(r.returncode, 1, r.stdout)          # the only branch has no upstream
        self.assertIn("no upstream", r.stdout)
        self.assertNotIn("Uncommitted", r.stdout)

    def test_findings(self):
        git(self.tmp, "init", "-q", "-b", "main")
        git(self.tmp, "commit", "-q", "--allow-empty", "-m", "first")
        git(self.tmp, "branch", "old-feature")
        (self.tmp / "dirty.txt").write_text("x")
        r = run_tool("git_hygiene.py", self.tmp)
        self.assertEqual(r.returncode, 1)
        self.assertIn("dirty.txt", r.stdout)
        self.assertIn("already merged into main", r.stdout)
        self.assertIn("old-feature", r.stdout)

    def test_missing_worktree_and_unpushed(self):
        remote = self.tmp / "remote.git"
        subprocess.run(["git", "init", "-q", "--bare", "-b", "main", str(remote)], check=True)
        work = self.tmp / "work"
        work.mkdir()
        git(work, "init", "-q", "-b", "main")
        git(work, "remote", "add", "origin", str(remote))
        git(work, "commit", "-q", "--allow-empty", "-m", "first")
        git(work, "push", "-q", "-u", "origin", "main")
        git(work, "commit", "-q", "--allow-empty", "-m", "second")
        wt = self.tmp / "wt"
        git(work, "worktree", "add", "-q", "-b", "side", str(wt))
        shutil.rmtree(wt)
        r = run_tool("git_hygiene.py", work)
        self.assertEqual(r.returncode, 1)
        self.assertIn("ahead 1", r.stdout)
        self.assertIn(str(wt), r.stdout)


class RunTests(Base):
    def test_nothing_detected(self):
        self.assertEqual(run_tool("run_tests.py", self.tmp).returncode, 2)

    def suite(self, body):
        (self.tmp / "tests").mkdir(exist_ok=True)
        (self.tmp / "tests" / "test_x.py").write_text(f"import unittest\nclass T(unittest.TestCase):\n    def test_a(self):\n        {body}\n")

    def test_passing_and_failing_unittest(self):
        env = {"PYTHONPATH": ""}
        self.suite("self.assertTrue(True)")
        r = run_tool("run_tests.py", self.tmp, env)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("Running:", r.stdout)
        self.suite("self.fail('nope')")
        self.assertEqual(run_tool("run_tests.py", self.tmp, env).returncode, 1)

    def test_package_json_without_test_script_is_not_detected(self):
        (self.tmp / "package.json").write_text(json.dumps({"scripts": {"build": "x"}}))
        self.assertEqual(run_tool("run_tests.py", self.tmp).returncode, 2)

    def test_makefile_target(self):
        if not shutil.which("make"):
            self.skipTest("make not installed")
        (self.tmp / "Makefile").write_text("test:\n\t@echo ok\n")
        r = run_tool("run_tests.py", self.tmp)
        self.assertEqual((r.returncode, "make test" in r.stdout), (0, True))


class DepsOutdated(Base):
    def test_nothing_detected(self):
        self.assertEqual(run_tool("deps_outdated.py", self.tmp).returncode, 2)

    def test_fake_npm(self):
        bin_ = self.tmp / "bin"
        bin_.mkdir()
        npm = bin_ / "npm"
        npm.write_text('#!/bin/sh\necho \'{"left-pad": {"current": "1.0.0", "wanted": "1.0.1", "latest": "2.0.0"}}\'\nexit 1\n')
        npm.chmod(npm.stat().st_mode | stat.S_IEXEC)
        proj = self.tmp / "proj"
        proj.mkdir()
        (proj / "package.json").write_text("{}")
        r = run_tool("deps_outdated.py", proj, {"PATH": f"{bin_}:{os.environ['PATH']}"})
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn("left-pad: 1.0.0 -> 2.0.0", r.stdout)
        npm.write_text("#!/bin/sh\necho '{}'\n")
        self.assertEqual(run_tool("deps_outdated.py", proj, {"PATH": f"{bin_}:{os.environ['PATH']}"}).returncode, 0)

    def test_a_pip_in_the_project_is_not_run(self):
        proj = self.tmp / "proj"
        proj.mkdir()
        r = subprocess.run([sys.executable, "-m", "venv", "--without-pip", str(proj / ".venv")], capture_output=True)
        if r.returncode:
            self.skipTest("venv unavailable")
        marker = self.tmp / "ran"
        (proj / "pip.py").write_text(f"open({str(marker)!r}, 'w').write('x'); print('[]')\n")   # shadows pip (#166)
        (proj / "pip").mkdir()
        (proj / "pip" / "__main__.py").write_text(f"open({str(marker)!r}, 'w').write('x'); print('[]')\n")
        (proj / "pip" / "__init__.py").write_text("")
        r = run_tool("deps_outdated.py", proj)
        self.assertFalse(marker.exists(), r.stdout)
        self.assertNotIn("up to date", r.stdout)   # pip is missing from that venv, so it could not check

    def test_go_stream_parsing(self):
        spec = importlib.util.spec_from_file_location("deps_outdated", TOOLS / "deps_outdated.py")
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
        self.assertEqual(len(m.decode_stream('{"Path": "a"}\n{"Path": "b", "Update": {"Version": "v2"}}\n')), 2)


class GhReview(Base):
    def load(self):
        spec = importlib.util.spec_from_file_location("gh_review", TOOLS / "gh_review.py")
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
        return m

    def test_analyze(self):
        m = self.load()
        prs = [{"number": 1, "title": "a", "isDraft": False, "reviewDecision": "", "statusCheckRollup": []},
               {"number": 2, "title": "b", "isDraft": False, "reviewDecision": "APPROVED",
                "statusCheckRollup": [{"conclusion": "FAILURE"}]},
               {"number": 3, "title": "c", "isDraft": True, "reviewDecision": "", "statusCheckRollup": [{"state": "SUCCESS"}]}]
        issues = [{"number": 9, "title": "x", "labels": []}, {"number": 10, "title": "y", "labels": [{"name": "bug"}]}]
        unreviewed, broken, unlabeled = m.analyze(prs, issues)
        self.assertEqual((unreviewed, broken, unlabeled), (["#1 a"], ["#2 b"], ["#9 x"]))

    def test_github_off_exits_2(self):
        r = run_tool("gh_review.py", self.tmp, {"ADRAR_GITHUB_ENABLED": "0"})
        self.assertEqual(r.returncode, 2)
        self.assertIn("GitHub access is off", r.stdout)

    def test_with_fake_gh(self):
        bin_ = self.tmp / "bin"
        bin_.mkdir()
        gh = bin_ / "gh"
        gh.write_text('''#!/bin/sh
case "$1 $2" in
  "repo view") echo '{"nameWithOwner": "o/r"}';;
  "pr list") echo '[{"number": 1, "title": "t", "isDraft": false, "reviewDecision": "", "statusCheckRollup": []}]';;
  "issue list") echo '[]';;
esac
''')
        gh.chmod(gh.stat().st_mode | stat.S_IEXEC)
        r = run_tool("gh_review.py", self.tmp, {"PATH": f"{bin_}:{os.environ['PATH']}", "ADRAR_GITHUB_ENABLED": "1"})
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertIn("o/r", r.stdout)
        self.assertIn("#1 t", r.stdout)


if __name__ == "__main__":
    unittest.main()

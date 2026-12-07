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


def git(cwd, *a):
    subprocess.run(["git", "-c", "user.email=t@t", "-c", "user.name=t", *a], cwd=cwd, check=True, capture_output=True)


class Workbench(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        cls.keys = ("HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "ATLAS_TMUX_SOCKET")
        cls.old = {k: os.environ.get(k) for k in cls.keys}
        os.environ.update({"HOME": str(cls.tmp), "XDG_CONFIG_HOME": str(cls.tmp / "c"),
                           "XDG_STATE_HOME": str(cls.tmp / "s"), "ATLAS_TMUX_SOCKET": f"wb{os.getpid()}"})
        spec = importlib.util.spec_from_file_location("atlas_command_wb", ROOT / "atlas_command.py")
        cls.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.m)
        cls.m.CHG_TTL = 0
        cls.token = cls.m.get_token()
        cls.m.Handler.token = cls.token
        cls.m.Handler.bound_host = "127.0.0.1"
        cls.srv = ThreadingHTTPServer(("127.0.0.1", 0), cls.m.Handler)
        cls.port = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        cls.repo = cls.tmp / "repo"
        cls.repo.mkdir()
        git(cls.repo, "init", "-q", "-b", "main")
        (cls.repo / "a.txt").write_text("one\ntwo\nthree\n")
        (cls.repo / "gone.txt").write_text("x\n")
        git(cls.repo, "add", ".")
        git(cls.repo, "commit", "-qm", "init")
        git(cls.repo, "checkout", "-qb", "feat")
        (cls.repo / "c.txt").write_text("c\n")
        git(cls.repo, "add", ".")
        git(cls.repo, "commit", "-qm", "add c")
        (cls.repo / "a.txt").write_text("one\nTWO\nthree\nfour\n")
        (cls.repo / "gone.txt").unlink()
        (cls.repo / "new.txt").write_text("n1\nn2\n")
        (cls.repo / "bin.dat").write_bytes(b"\0\1\2")
        (cls.repo / "big.txt").write_text("x" * 300000)
        cls.sess = cls.tmp / ".claude" / "projects" / "p" / "wb.jsonl"
        cls.sess.parent.mkdir(parents=True)
        rows = [{"type": "user", "timestamp": "2026-01-01T10:00:00Z", "cwd": str(cls.repo), "message": {"role": "user", "content": "hi"}},
                {"type": "assistant", "timestamp": "2026-01-01T10:00:01Z", "cwd": str(cls.repo), "message": {
                    "id": "m1", "role": "assistant", "model": "x", "content": [
                        {"type": "tool_use", "id": "t1", "name": "Edit", "input": {"file_path": str(cls.repo / "a.txt")}}]}}]
        cls.sess.write_text("\n".join(json.dumps(r) for r in rows) + "\n")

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

    def test_changes_files_branch_and_commits(self):
        self.assertEqual(self.get("/api/changes?session=claude:wb", token=False)[0], 401)
        st, d = self.get("/api/changes?session=claude:wb")
        self.assertEqual(st, 200)
        self.assertEqual((d["branch"], d["base"], d["ahead"], d["behind"]), ("feat", "main", 1, 0))
        f = {x["path"]: x for x in d["files"]}
        self.assertEqual((f["a.txt"]["status"], f["a.txt"]["add"], f["a.txt"]["del"]), ("M", 2, 1))
        self.assertTrue(f["a.txt"]["touched_by_session"])
        self.assertFalse(f["new.txt"]["touched_by_session"])
        self.assertEqual(f["gone.txt"]["status"], "D")
        self.assertEqual((f["new.txt"]["status"], f["new.txt"]["add"]), ("??", 2))
        self.assertTrue(f["bin.dat"]["binary"])
        self.assertEqual(d["commits"][0]["subject"], "add c")
        self.assertEqual((d["commits"][0]["add"], d["commits"][0]["del"]), (1, 0))

    def test_not_a_repo(self):
        self.assertEqual(self.m.changes_payload(str(self.tmp)), {"available": False, "cwd": str(self.tmp)})

    def test_validation(self):
        for bad in ("/api/changes", "/api/changes?term=atlas-x&session=claude:wb", "/api/changes?term=bad%20name",
                    "/api/changes?session=..%2Fetc", "/api/diff?session=claude:wb", "/api/diff?session=claude:wb&path=..%2F..%2Fetc%2Fpasswd",
                    "/api/diff?session=claude:wb&path=%2Fetc%2Fpasswd", "/api/diff?session=claude:wb&path=a/../a.txt"):
            self.assertEqual(self.get(bad)[0], 400, bad)
        self.assertEqual(self.get("/api/changes?session=claude:nope")[0], 404)
        self.assertEqual(self.get("/api/diff?session=claude:wb&path=nothere.txt")[0], 404)
        self.assertEqual(self.get("/api/diff?session=claude:wb&path=.git%2Fconfig")[0], 404)

    def test_diff_modified_deleted_untracked_binary(self):
        st, d = self.get("/api/diff?session=claude:wb&path=a.txt")
        self.assertEqual(st, 200)
        self.assertIn("-two", d["diff"])
        self.assertIn("+TWO", d["diff"])
        self.assertIn("-x", self.get("/api/diff?session=claude:wb&path=gone.txt")[1]["diff"])
        d = self.get("/api/diff?session=claude:wb&path=new.txt")[1]
        self.assertIn("+n1", d["diff"])
        self.assertIn("@@ -0,0 +1,2 @@", d["diff"])
        self.assertTrue(self.get("/api/diff?session=claude:wb&path=bin.dat")[1]["binary"])
        big = self.get("/api/diff?session=claude:wb&path=big.txt")[1]
        self.assertTrue(big["truncated"])
        self.assertLessEqual(len(big["diff"]), 200 * 1024 + 200)

    def test_untracked_symlink_is_not_followed(self):
        link = self.repo / "link.txt"
        link.symlink_to("/etc/hostname")
        try:
            d = self.get("/api/diff?session=claude:wb&path=link.txt")[1]
            self.assertTrue(d["binary"])
            self.assertEqual(d["diff"], "")
        finally:
            link.unlink()


if __name__ == "__main__":
    unittest.main()

import http.client
import importlib.util
import json
import os
import shutil
import tempfile
import threading
import time
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def jl(path, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(json.dumps(r) for r in rows) + "\n")


def rows(cwd, user=None, reply="ok"):
    out = []
    if user:
        out.append({"type": "user", "cwd": cwd, "entrypoint": "cli", "timestamp": "t1", "message": {"content": user}})
    out.append({"type": "assistant", "cwd": cwd, "entrypoint": "cli", "timestamp": "t2",
                "message": {"content": [{"type": "text", "text": reply}]}})
    return out


class Search(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.keys = ("HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "ADRAR_TMUX_SOCKET")
        self.old = {k: os.environ.get(k) for k in self.keys}
        os.environ.update({"HOME": str(self.tmp), "XDG_CONFIG_HOME": str(self.tmp / "c"),
                           "XDG_STATE_HOME": str(self.tmp / "s"), "ADRAR_TMUX_SOCKET": f"t{os.getpid()}"})
        spec = importlib.util.spec_from_file_location("adrar_search", ROOT / "adrar.py")
        self.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.m)
        self.proj = self.tmp / ".claude/projects"

    def tearDown(self):
        for k, v in self.old.items():
            os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
        shutil.rmtree(self.tmp, ignore_errors=True)

    def ids(self, q):
        return [r["id"] for r in self.m.search_sessions(q)["results"]]

    def test_accent_and_case_insensitive(self):
        jl(self.proj / "p/a.jsonl", rows("/w/app", "Necesito una SESIÓN nueva", "hecho"))
        self.assertEqual(self.ids("sesion"), ["claude:a"])
        self.assertEqual(self.ids("SESIÓN"), ["claude:a"])
        self.assertEqual(self.ids("hecho"), ["claude:a"])

    def test_all_terms_and_short_query(self):
        jl(self.proj / "p/a.jsonl", rows("/w/app", "alpha beta", "gamma"))
        self.assertEqual(self.ids("alpha gamma"), ["claude:a"])
        self.assertEqual(self.ids("alpha delta"), [])
        self.assertEqual(self.m.search_sessions("a"), {"results": [], "total": 0})
        self.assertEqual(self.m.search_sessions("  "), {"results": [], "total": 0})

    def test_handoff_not_indexed(self):
        jl(self.proj / "p/a.jsonl", rows("/w/app", self.m.HANDOFF_MARK + "\nsummary mentions zebra", "fine"))
        self.assertEqual(self.ids("zebra"), [])

    def test_newest_first_and_fields(self):
        jl(self.proj / "p/old.jsonl", rows("/w/one", "needle here"))
        jl(self.proj / "p/new.jsonl", rows("/w/two", "x", "the needle is here"))
        os.utime(self.proj / "p/old.jsonl", (1000, 1000))
        res = self.m.search_sessions("needle")
        self.assertEqual([r["id"] for r in res["results"]], ["claude:new", "claude:old"])
        self.assertEqual(res["total"], 2)
        r = res["results"][0]
        self.assertEqual((r["agent"], r["project"], r["k"], r["hits"]), ("claude", "two", "agent", 1))
        self.assertIn("needle", r["snip"])
        self.assertEqual(res["results"][1]["k"], "user")

    def test_prefers_user_hit_and_snippet_window(self):
        long = "word " * 80 + "needle " + "tail " * 80
        jl(self.proj / "p/a.jsonl", rows("/w/app", long, "agent needle"))
        r = self.m.search_sessions("needle")["results"][0]
        self.assertEqual((r["k"], r["hits"]), ("user", 2))
        self.assertIn("needle", r["snip"])
        self.assertLessEqual(len(r["snip"]), 145)

    def test_shared_id_deduplicated(self):
        jl(self.proj / "p/a.jsonl", rows("/w/app", "needle"))
        jl(self.proj / "q/a.jsonl", rows("/w/app", "needle"))
        self.assertEqual(self.ids("needle"), ["claude:a"])

    def test_index_refreshes_when_file_changes(self):
        f = self.proj / "p/a.jsonl"
        jl(f, rows("/w/app", "first"))
        self.assertEqual(self.ids("second"), [])
        jl(f, rows("/w/app", "first second"))
        self.assertEqual(self.ids("second"), ["claude:a"])
        f.unlink()
        self.assertEqual(self.ids("second"), [])
        self.assertEqual(self.m._search_index, {})

    def test_resolve(self):
        jl(self.proj / "p/0a1b2c3d-1111-2222-3333-444455556666.jsonl", rows("/w/app", "hi"))
        self.m._stem_map = (0.0, {})
        sid = "claude:0a1b2c3d-1111-2222-3333-444455556666"
        stem = sid.split(":")[1]
        out = self.m.resolve_sessions([sid, stem, "claude:nope", "codex:" + stem, "bad id!", 5])
        self.assertEqual(out, {sid: sid, stem: sid})
        self.assertEqual(len(self.m.resolve_sessions([stem] * 80)), 1)


class SearchHttp(unittest.TestCase):
    def test_routes_need_token(self):
        tmp = Path(tempfile.mkdtemp())
        keys = ("HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "ADRAR_TMUX_SOCKET")
        old = {k: os.environ.get(k) for k in keys}
        os.environ.update({"HOME": str(tmp), "XDG_CONFIG_HOME": str(tmp / "c"), "XDG_STATE_HOME": str(tmp / "s"),
                           "ADRAR_TMUX_SOCKET": f"t{os.getpid()}"})
        try:
            spec = importlib.util.spec_from_file_location("adrar_search_http", ROOT / "adrar.py")
            m = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(m)
            jl(tmp / ".claude/projects/p/abc.jsonl", rows("/w/app", "findme please"))
            token = m.get_token()
            m.Handler.token = token
            m.Handler.bound_host = "127.0.0.1"
            srv = ThreadingHTTPServer(("127.0.0.1", 0), m.Handler)
            threading.Thread(target=srv.serve_forever, daemon=True).start()

            def get(path, headers=None):
                c = http.client.HTTPConnection("127.0.0.1", srv.server_address[1], timeout=10)
                c.request("GET", path, headers=headers or {})
                r = c.getresponse()
                return r.status, r.read()

            for path in ("/api/search?q=findme", "/api/session/resolve?ids=abc"):
                self.assertEqual(get(path)[0], 401)
            st, body = get("/api/search?q=findme", {"X-Adrar-Token": token})
            self.assertEqual(st, 200)
            self.assertEqual(json.loads(body)["results"][0]["id"], "claude:abc")
            st, body = get("/api/session/resolve?ids=abc,claude:zzz", {"X-Adrar-Token": token})
            self.assertEqual(json.loads(body), {"ids": {"abc": "claude:abc"}})
            srv.shutdown()
            srv.server_close()
        finally:
            for k, v in old.items():
                os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()

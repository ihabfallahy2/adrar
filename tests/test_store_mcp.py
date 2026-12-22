import contextlib
import http.client
import importlib.util
import io
import json
import os
import shutil
import stat
import sys
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tests" / "lib"))
import fake_registry  # noqa: E402

SECRET = "sk-test-SECRET-0123"


class StoreMcp(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        (cls.tmp / "bin").mkdir()
        for name in ("claude", "codex"):
            exe = cls.tmp / "bin" / name
            exe.write_text(f"#!{sys.executable}\n" + (ROOT / "tests" / "lib" / f"fake_{name}.py").read_text().split("\n", 1)[1])
            exe.chmod(exe.stat().st_mode | stat.S_IEXEC)
        cls.keys = ("HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "ADRAR_TMUX_SOCKET", "PATH", "ADRAR_STORE_MCP", "CODEX_HOME")
        cls.old = {k: os.environ.get(k) for k in cls.keys}
        os.environ.pop("CODEX_HOME", None)
        os.environ.update({"HOME": str(cls.tmp), "XDG_CONFIG_HOME": str(cls.tmp / "c"), "XDG_STATE_HOME": str(cls.tmp / "s"),
                           "ADRAR_TMUX_SOCKET": f"m{os.getpid()}", "PATH": f"{cls.tmp / 'bin'}:{os.environ['PATH']}"})
        os.environ.pop("ADRAR_STORE_MCP", None)
        spec = importlib.util.spec_from_file_location("adrar_store_mcp", ROOT / "adrar.py")
        cls.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.m)
        cls.reg = fake_registry.serve()
        cls.m.MCP_REGISTRY_URL = cls.reg.url
        cls.token = cls.m.get_token()
        cls.m.Handler.token = cls.token
        cls.m.Handler.bound_host = "127.0.0.1"
        cls.srv = ThreadingHTTPServer(("127.0.0.1", 0), cls.m.Handler)
        cls.port = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()
        cls.reg.shutdown()
        cls.reg.server_close()
        for k, v in cls.old.items():
            os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def setUp(self):
        os.environ["ADRAR_STORE_MCP"] = "1"
        self.m._mcp_cache.clear()
        self.reg.hits.clear()
        for f in ("claude_calls.jsonl", "codex_calls.jsonl", ".claude.json", "fail", "echo_secret"):
            (self.tmp / f).unlink(missing_ok=True)
        shutil.rmtree(self.tmp / ".codex", ignore_errors=True)

    def calls(self, agent):
        try:
            return [json.loads(x) for x in (self.tmp / f"{agent}_calls.jsonl").read_text().splitlines()]
        except OSError:
            return []

    def req(self, method, path, body=None, auth=True, headers=None):
        h = {"X-Adrar-Token": self.token} if auth else {}
        h.update(headers or {})
        data = None
        if body is not None:
            data = json.dumps(body)
            h.setdefault("Content-Type", "application/json")
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=15)
        c.request(method, path, body=data, headers=h)
        r = c.getresponse()
        out = r.read()
        c.close()
        try:
            return r.status, json.loads(out)
        except ValueError:
            return r.status, out

    def server(self, name, q=""):
        st, d = self.req("GET", "/api/store/mcp?q=" + q)
        self.assertEqual(st, 200, d)
        return next((s for s in d["servers"] if s["name"] == name), None)

    def install(self, name, run, agent, values=None, **kw):
        return self.req("POST", "/api/store/mcp/install", {"name": name, "run": run, "agent": agent, "values": values or {}, "confirm": True, **kw})

    # ---- opt-in
    def test_disabled_makes_no_request(self):
        os.environ.pop("ADRAR_STORE_MCP")
        st, d = self.req("GET", "/api/store/mcp?q=notes")
        self.assertEqual((st, d), (200, {"enabled": False}))
        st, d = self.install("io.github.octo-dev/notes", "p0", "claude", {"NOTES_API_KEY": "x"})
        self.assertEqual(st, 400)
        self.assertEqual(self.req("POST", "/api/store/mcp/remove", {"agent": "claude", "alias": "notes", "confirm": True})[0], 400)
        self.assertEqual(self.reg.hits, [])
        self.assertEqual(self.calls("claude") + self.calls("codex"), [])

    def test_list_and_registry_requests(self):
        st, d = self.req("GET", "/api/store/mcp")
        self.assertTrue(d["enabled"])
        self.assertEqual([a["id"] for a in d["agents"]], ["claude", "codex"])
        names = [s["name"] for s in d["servers"]]
        self.assertEqual(names.count("io.github.octo-dev/notes"), 1)       # the older, non-latest copy is dropped
        self.assertEqual(next(s for s in d["servers"] if s["name"] == "io.github.octo-dev/notes")["version"], "0.3.0")
        self.assertNotIn("com.example/gone", names)                         # not active
        self.assertEqual(d["nextCursor"], "c4")
        h = self.reg.hits
        self.assertEqual(len(h), 1)
        self.assertEqual(h[0]["path"], "/v0/servers")
        self.assertEqual(h[0]["query"], {"limit": "30", "version": "latest"})
        st, d2 = self.req("GET", "/api/store/mcp?cursor=c4")
        self.assertEqual(d2["nextCursor"], "")
        self.assertIn("com.example/odd", [s["name"] for s in d2["servers"]])
        self.req("GET", "/api/store/mcp?cursor=c4")                          # cached: no new hit
        self.assertEqual(len(self.reg.hits), 2)
        self.req("GET", "/api/store/mcp?q=" + "box%26x%3D1")                 # the search text is encoded, not injected
        self.assertEqual(self.reg.hits[-1]["query"]["search"], "box&x=1")
        self.assertNotIn("icons", json.dumps(d))

    def test_registry_down(self):
        old = self.m.MCP_REGISTRY_URL
        self.m.MCP_REGISTRY_URL = "http://127.0.0.1:1/v0/servers"
        try:
            st, d = self.req("GET", "/api/store/mcp?q=zzz")
        finally:
            self.m.MCP_REGISTRY_URL = old
        self.assertEqual(st, 502)
        self.assertIn("registry", d["error"])

    def test_runs_mapping(self):
        n = self.server("io.github.octo-dev/notes")
        r = n["runs"][0]
        self.assertEqual((r["id"], r["kind"]), ("p0", "npm"))
        self.assertEqual(r["command"], "npx -y @octo-dev/notes-mcp@0.3.0 mcp")
        self.assertEqual([(e["name"], e["secret"], e["required"]) for e in r["env"]], [("NOTES_API_KEY", True, True), ("NOTES_REGION", False, False)])
        self.assertTrue(r["agents"]["claude"]["ok"] and r["agents"]["codex"]["ok"])
        s = self.server("com.example/search")
        self.assertEqual(s["runs"][0]["command"], "uvx example-search==1.2.0 --safe on")
        self.assertEqual((s["runs"][1]["id"], s["runs"][1]["kind"]), ("r0", "http"))
        self.assertTrue(s["runs"][1]["agents"]["codex"]["ok"])             # a single Authorization header can go as a bearer variable
        self.assertEqual(self.server("io.github.octo-dev/box")["runs"][0]["command"], "docker run -i --rm -e BOX_TOKEN ghcr.io/octo-dev/box-mcp:2.0.0")
        st = self.server("com.example/stream", "stream")["runs"][0]
        self.assertEqual(st["kind"], "sse")
        self.assertTrue(st["agents"]["claude"]["ok"])
        self.assertFalse(st["agents"]["codex"]["ok"])
        self.assertIn("SSE", st["agents"]["codex"]["reason"])
        k = self.server("com.example/keyed", "keyed")["runs"][0]
        self.assertFalse(k["agents"]["codex"]["ok"])
        self.assertIn("headers", k["agents"]["codex"]["reason"])
        odd = self.server("com.example/odd", "odd")["runs"][0]
        self.assertFalse(odd["agents"]["claude"]["ok"] or odd["agents"]["codex"]["ok"])
        self.assertIn("nuget", odd["agents"]["claude"]["reason"])

    # ---- install per agent
    def test_install_claude_each_kind(self):
        st, d = self.install("io.github.octo-dev/notes", "p0", "claude", {"NOTES_API_KEY": SECRET})
        self.assertEqual(st, 200, d)
        self.assertEqual(self.calls("claude")[-1], ["mcp", "add", "-s", "user", "notes", "-e", f"NOTES_API_KEY={SECRET}", "-e", "NOTES_REGION=eu", "--",
                                                    "npx", "-y", "@octo-dev/notes-mcp@0.3.0", "mcp"])
        self.assertEqual(d["installedIn"], ["claude"])
        self.assertEqual(d["installed"]["claude"], ["notes"])
        self.assertEqual(d["installed"]["codex"], [])
        st, d = self.install("com.example/search", "p0", "claude", alias="web_search")
        self.assertEqual(self.calls("claude")[-1], ["mcp", "add", "-s", "user", "web_search", "--", "uvx", "example-search==1.2.0", "--safe", "on"])
        st, d = self.install("io.github.octo-dev/box", "p0", "claude", {"BOX_TOKEN": SECRET})
        self.assertEqual(self.calls("claude")[-1], ["mcp", "add", "-s", "user", "box", "-e", f"BOX_TOKEN={SECRET}", "--",
                                                    "docker", "run", "-i", "--rm", "-e", "BOX_TOKEN", "ghcr.io/octo-dev/box-mcp:2.0.0"])
        st, d = self.install("com.example/search", "r0", "claude", {"Authorization": "Bearer " + SECRET})
        self.assertEqual(self.calls("claude")[-1], ["mcp", "add", "-s", "user", "-t", "http", "search", "https://search.example.com/mcp", "-H", "Authorization: Bearer " + SECRET])
        st, d = self.install("com.example/stream", "r0", "claude")
        self.assertEqual(self.calls("claude")[-1], ["mcp", "add", "-s", "user", "-t", "sse", "stream", "https://stream.example.com/sse"])
        self.assertEqual(self.install("com.example/keyed", "r0", "claude", {"X-Api-Key": "k"})[0], 200)
        self.assertEqual(self.calls("codex"), [])

    def test_install_codex_each_kind(self):
        st, d = self.install("io.github.octo-dev/notes", "p0", "codex", {"NOTES_API_KEY": SECRET})
        self.assertEqual(st, 200, d)
        self.assertEqual(self.calls("codex")[-1], ["mcp", "add", "notes", "--env", f"NOTES_API_KEY={SECRET}", "--env", "NOTES_REGION=eu", "--",
                                                   "npx", "-y", "@octo-dev/notes-mcp@0.3.0", "mcp"])
        self.assertEqual(d["installedIn"], ["codex"])
        self.assertEqual(d["installed"]["claude"], [])
        st, d = self.install("com.example/search", "r0", "codex")
        self.assertEqual(self.calls("codex")[-1], ["mcp", "add", "search", "--url", "https://search.example.com/mcp", "--bearer-token-env-var", "MCP_SEARCH_TOKEN"])
        st, d = self.install("com.example/search", "r0", "codex", {"_bearer_env": "SEARCH_TOKEN"}, alias="s2")
        self.assertEqual(self.calls("codex")[-1][-2:], ["--bearer-token-env-var", "SEARCH_TOKEN"])
        self.assertEqual(self.install("com.example/search", "r0", "codex", {"_bearer_env": "bad name"})[0], 400)
        for name, run in (("com.example/stream", "r0"), ("com.example/keyed", "r0"), ("com.example/odd", "p0")):
            st, d = self.install(name, run, "codex", {"X-Api-Key": "k"})
            self.assertEqual(st, 400, (name, d))
        self.assertEqual(self.calls("claude"), [])

    def test_agents_do_not_cross(self):
        self.install("io.github.octo-dev/notes", "p0", "claude", {"NOTES_API_KEY": SECRET})
        self.assertFalse((self.tmp / ".codex").exists())
        self.assertEqual(self.calls("codex"), [])
        s = self.server("io.github.octo-dev/notes")
        self.assertEqual(s["installedIn"], ["claude"])
        os.remove(self.tmp / ".claude.json")
        (self.tmp / "claude_calls.jsonl").unlink()
        self.install("io.github.octo-dev/box", "p0", "codex", {"BOX_TOKEN": SECRET})
        self.assertFalse((self.tmp / ".claude.json").exists())
        self.assertEqual(self.calls("claude"), [])
        self.assertEqual(self.server("io.github.octo-dev/box")["installedIn"], ["codex"])

    def test_installed_detection_by_package(self):
        self.install("io.github.octo-dev/notes", "p0", "claude", {"NOTES_API_KEY": SECRET}, alias="mynotes")
        s = self.server("io.github.octo-dev/notes")
        self.assertEqual((s["installedIn"], s["aliases"]), (["claude"], {"claude": "mynotes"}))
        self.assertEqual(self.server("com.example/search")["installedIn"], [])

    def test_remove_uses_same_agent(self):
        self.install("io.github.octo-dev/notes", "p0", "claude", {"NOTES_API_KEY": SECRET})
        self.install("io.github.octo-dev/notes", "p0", "codex", {"NOTES_API_KEY": SECRET})
        st, d = self.req("POST", "/api/store/mcp/remove", {"agent": "codex", "alias": "notes", "confirm": True})
        self.assertEqual(st, 200, d)
        self.assertEqual(self.calls("codex")[-1], ["mcp", "remove", "notes"])
        self.assertEqual(self.calls("claude")[-1][:2], ["mcp", "add"])      # claude untouched
        self.assertEqual((d["installed"]["claude"], d["installed"]["codex"]), (["notes"], []))
        st, d = self.req("POST", "/api/store/mcp/remove", {"agent": "claude", "alias": "notes", "confirm": True})
        self.assertEqual(self.calls("claude")[-1], ["mcp", "remove", "-s", "user", "notes"])
        self.assertEqual(d["installed"]["claude"], [])

    # ---- validation and confirmation
    def test_confirm_required(self):
        for body in ({"name": "io.github.octo-dev/notes", "run": "p0", "agent": "claude", "values": {"NOTES_API_KEY": "x"}},
                     {"name": "io.github.octo-dev/notes", "run": "p0", "agent": "claude", "confirm": "yes"}):
            st, d = self.req("POST", "/api/store/mcp/install", body)
            self.assertEqual(st, 409)
            self.assertTrue(d["needsConfirm"])
        self.assertEqual(self.req("POST", "/api/store/mcp/remove", {"agent": "claude", "alias": "notes"})[0], 409)
        self.assertEqual(self.calls("claude"), [])
        self.assertEqual(self.reg.hits, [])

    def test_validation(self):
        ok = "io.github.octo-dev/notes"
        good = {"NOTES_API_KEY": "x"}
        cases = [(dict(name="nope", run="p0", agent="claude"), 400), (dict(name="a/b; rm -rf /", run="p0", agent="claude"), 400),
                 (dict(name=ok, run="p0", agent="gemini"), 400), (dict(name=ok, run="p0", agent="all"), 400), (dict(name=ok, run="p0", agent=None), 400),
                 (dict(name=ok, run="p0", agent="claude", alias="a b"), 400), (dict(name=ok, run="p0", agent="claude", alias="-x; ls"), 400),
                 (dict(name=ok, run="p0", agent="claude", alias="a" * 65), 400), (dict(name=ok, run="p0", agent="claude", values={}), 400),
                 (dict(name=ok, run="p0", agent="claude", values={"NOTES_API_KEY": 5}), 400),
                 (dict(name=ok, run="p0", agent="claude", values={"NOTES_API_KEY": "a\nb"}), 400),
                 (dict(name=ok, run="p0", agent="claude", values=["x"]), 400),
                 (dict(name=ok, run="p9", agent="claude", values=good), 404), (dict(name="io.github.octo-dev/ghost", run="p0", agent="claude"), 404),
                 (dict(name=ok, run="p0; ls", agent="claude", values=good), 404)]
        for body, code in cases:
            st, d = self.req("POST", "/api/store/mcp/install", {**body, "confirm": True})
            self.assertEqual(st, code, (body, d))
        self.assertEqual(self.calls("claude"), [])
        for alias in ("", "a b", "../x", None, "-r"):
            self.assertEqual(self.req("POST", "/api/store/mcp/remove", {"agent": "claude", "alias": alias, "confirm": True})[0], 400, alias)
        self.assertEqual(self.req("POST", "/api/store/mcp/remove", {"agent": "all", "alias": "x", "confirm": True})[0], 400)
        self.assertEqual(self.calls("claude"), [])

    def test_hostile_registry_entries_are_not_installable(self):
        bad = dict(fake_registry.NOTES, name="com.example/bad", packages=[
            {"registryType": "npm", "identifier": "pkg; rm -rf /", "version": "1", "transport": {"type": "stdio"}},
            {"registryType": "npm", "identifier": "ok-pkg", "version": "1 --evil", "transport": {"type": "stdio"}},
            {"registryType": "npm", "identifier": "ok-pkg", "version": "1", "runtimeHint": "bunx", "transport": {"type": "stdio"}},
            {"registryType": "npm", "identifier": "ok-pkg", "version": "1", "transport": {"type": "stdio"}, "runtimeArguments": [{"type": "named", "name": "--x", "value": "y"}]},
            {"registryType": "npm", "identifier": "ok-pkg", "version": "1", "transport": {"type": "stdio"}, "packageArguments": [{"type": "named", "name": "--bad name", "value": "y"}]},
            {"registryType": "npm", "identifier": "ok-pkg", "version": "1", "transport": {"type": "stdio"}, "packageArguments": [{"type": "positional", "value": "{templ}"}]},
            {"registryType": "npm", "identifier": "ok-pkg", "version": "1", "transport": {"type": "stdio"}, "environmentVariables": [{"name": "A B", "isRequired": True}]},
            {"registryType": "npm", "identifier": "ok-pkg", "version": "1", "transport": {"type": "streamable-http", "url": "https://x.example.com"}}],
            remotes=[{"type": "streamable-http", "url": "http://plain.example.com/mcp"}, {"type": "streamable-http", "url": "https://u:p@"},
                     {"type": "websocket", "url": "https://w.example.com"}, {"type": "sse", "url": "https://h.example.com/{x}"},
                     {"type": "streamable-http", "url": "https://ok.example.com/mcp", "headers": [{"name": "Bad Header", "isRequired": True}]}])
        cat = fake_registry.CATALOG + [fake_registry.entry(bad)]
        old = self.reg.catalog
        self.reg.catalog = cat
        try:
            s = self.server("com.example/bad", "bad")
            self.assertEqual(len(s["runs"]), 13)
            for r in s["runs"]:
                self.assertFalse(r["agents"]["claude"]["ok"] or r["agents"]["codex"]["ok"], r)
                self.assertTrue(r["agents"]["claude"]["reason"])
            for i in (0, 12):
                st, d = self.install("com.example/bad", s["runs"][i]["id"], "claude")
                self.assertEqual(st, 400, d)
        finally:
            self.reg.catalog = old
        self.assertEqual(self.calls("claude"), [])

    def test_auth_and_csrf(self):
        body = {"name": "io.github.octo-dev/notes", "run": "p0", "agent": "claude", "values": {"NOTES_API_KEY": "x"}, "confirm": True}
        self.assertEqual(self.req("GET", "/api/store/mcp", auth=False)[0], 401)
        self.assertIn(self.req("POST", "/api/store/mcp/install", body, auth=False)[0], (401, 403))
        self.assertEqual(self.req("POST", "/api/store/mcp/install", body, headers={"Origin": "http://evil.example"})[0], 403)
        self.assertEqual(self.req("POST", "/api/store/mcp/install", body, headers={"Content-Type": "text/plain"})[0], 415)
        self.assertEqual(self.req("POST", "/api/store/mcp/remove", {"agent": "claude", "alias": "x", "confirm": True}, headers={"Origin": "http://evil.example"})[0], 403)
        self.assertEqual(self.calls("claude"), [])

    # ---- secrets
    def test_secrets_stay_out_of_responses_and_logs(self):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            st, d = self.install("io.github.octo-dev/notes", "p0", "claude", {"NOTES_API_KEY": SECRET})
            st2, d2 = self.req("GET", "/api/store/mcp")
            st3, d3 = self.req("GET", "/api/store/mcp?q=notes")
        self.assertEqual((st, st2, st3), (200, 200, 200))
        for blob in (json.dumps(d), json.dumps(d2), json.dumps(d3), out.getvalue(), err.getvalue()):
            self.assertNotIn(SECRET, blob)
        # the CLI failing and echoing its arguments: the error is scrubbed
        (self.tmp / "echo_secret").write_text("1")
        (self.tmp / "fail").write_text("1")
        for agent in ("claude", "codex"):
            st, d = self.install("io.github.octo-dev/notes", "p0", agent, {"NOTES_API_KEY": SECRET})
            self.assertEqual(st, 400, d)
            self.assertNotIn(SECRET, json.dumps(d))
            self.assertIn("***", d["error"])
        st, d = self.install("com.example/search", "r0", "claude", {"Authorization": "Bearer " + SECRET})
        self.assertNotIn(SECRET, json.dumps(d))

    def test_cli_failure_is_reported(self):
        (self.tmp / "fail").write_text("1")
        st, d = self.install("io.github.octo-dev/notes", "p0", "codex", {"NOTES_API_KEY": "x"})
        self.assertEqual(st, 400)
        self.assertIn("boom", d["error"])


if __name__ == "__main__":
    unittest.main()

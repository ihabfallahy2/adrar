import http.client
import importlib.util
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
FAKE = ROOT / "tests" / "lib" / "fake_claude.py"


def write_fixture(home):
    """A marketplace checkout with string, object and odd plugin sources, plus Claude Code's own state files."""
    pl = home / ".claude" / "plugins"
    mk = pl / "marketplaces" / "claude-plugins-official"
    (mk / ".claude-plugin").mkdir(parents=True)
    (mk / "plugins" / "alpha" / "skills" / "one").mkdir(parents=True)
    (mk / "plugins" / "alpha" / "skills" / "one" / "SKILL.md").write_text("---\nname: one\ndescription: First skill\n---\nbody\n")
    (mk / "plugins" / "alpha" / "commands").mkdir()
    (mk / "plugins" / "alpha" / "commands" / "go.md").write_text("---\ndescription: Go\n---\n")
    (mk / "plugins" / "alpha" / "agents").mkdir()
    (mk / "plugins" / "alpha" / "agents" / "rev.md").write_text("---\nname: reviewer\n---\n")
    (mk / "plugins" / "alpha" / "hooks").mkdir()
    (mk / "plugins" / "alpha" / "hooks" / "hooks.json").write_text(json.dumps({"hooks": {"PreToolUse": []}}))
    (mk / "plugins" / "alpha" / ".mcp.json").write_text(json.dumps({"mcpServers": {"srv": {"command": "x"}}}))
    (mk / "plugins" / "alpha" / "README.md").write_text("# Alpha\n\nAlpha does useful things.\n\nSecond paragraph.\n")
    outside = home / "outside"
    (outside / "skills" / "leak").mkdir(parents=True)
    (outside / "skills" / "leak" / "SKILL.md").write_text("---\nname: leak\n---\n")
    (mk / "linked").symlink_to(outside)
    (mk / ".claude-plugin" / "marketplace.json").write_text(json.dumps({
        "name": "claude-plugins-official", "description": "Official", "owner": {"name": "Anthropic", "email": "x@example.com"},
        "plugins": [
            {"name": "alpha", "description": "Alpha plugin", "author": {"name": "Octo"}, "category": "dev", "homepage": "https://example.com/alpha", "source": "./plugins/alpha"},
            {"name": "beta", "description": "Beta", "category": "tools", "source": {"source": "github", "repo": "octo-dev/beta"}},
            {"name": "gamma", "description": "Gamma", "source": {"source": "git-subdir", "url": "https://user:tok@example.com/octo-dev/gamma.git", "path": "p"}},
            {"name": "esc", "description": "Escapes", "source": "./../../outside"},
            {"name": "esc2", "description": "Symlink", "source": "./linked"},
            {"name": "odd", "source": 42, "future": {"x": 1}},
            {"name": "bad name!", "description": "ignored"}, "junk", {"description": "no name"}]}))
    other = pl / "marketplaces" / "community"
    (other / ".claude-plugin").mkdir(parents=True)
    (other / ".claude-plugin" / "marketplace.json").write_text(json.dumps({
        "name": "community", "owner": {"name": "Someone"}, "plugins": [{"name": "delta", "description": "Delta", "source": "./d"}]}))
    (pl / "known_marketplaces.json").write_text(json.dumps({
        "claude-plugins-official": {"source": {"source": "github", "repo": "anthropics/claude-plugins-official"}, "installLocation": str(mk)}}))
    (pl / "installed_plugins.json").write_text(json.dumps({"version": 2, "plugins": {
        "alpha@claude-plugins-official": [{"installPath": str(home / "inst" / "alpha"), "version": "1.2.3"}],
        "delta@community": [{"installPath": str(home / "inst" / "delta"), "version": "0.1"}]}}))
    (home / ".claude" / "settings.json").write_text(json.dumps({"enabledPlugins": {"delta@community": False, "alpha@claude-plugins-official": True}}))


class Store(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        (cls.tmp / "bin").mkdir()
        exe = cls.tmp / "bin" / "claude"
        exe.write_text(f"#!{sys.executable}\n" + FAKE.read_text().split("\n", 1)[1])
        exe.chmod(exe.stat().st_mode | stat.S_IEXEC)
        for c in ("codex", "agy"):
            f = cls.tmp / "bin" / c
            f.write_text("#!/bin/sh\n")
            f.chmod(f.stat().st_mode | stat.S_IEXEC)
        cls.keys = ("HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "ADRAR_TMUX_SOCKET", "PATH")
        cls.old = {k: os.environ.get(k) for k in cls.keys}
        os.environ.update({"HOME": str(cls.tmp), "XDG_CONFIG_HOME": str(cls.tmp / "c"), "XDG_STATE_HOME": str(cls.tmp / "s"),
                           "ADRAR_TMUX_SOCKET": f"t{os.getpid()}", "PATH": f"{cls.tmp / 'bin'}:{os.environ['PATH']}"})
        write_fixture(cls.tmp)
        spec = importlib.util.spec_from_file_location("adrar_store", ROOT / "adrar.py")
        cls.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.m)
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
        for k, v in cls.old.items():
            os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def setUp(self):
        (self.tmp / "claude_calls.jsonl").unlink(missing_ok=True)
        for f in ("fail", "needs_accept"):
            (self.tmp / f).unlink(missing_ok=True)

    def calls(self):
        try:
            return [json.loads(x) for x in (self.tmp / "claude_calls.jsonl").read_text().splitlines()]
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

    def plugin(self, pid):
        st, d = self.req("GET", "/api/store")
        self.assertEqual(st, 200)
        return next((p for p in d["plugins"] if p["id"] == pid), None)

    def test_catalog(self):
        st, d = self.req("GET", "/api/store")
        self.assertTrue(d["available"])
        names = {m["name"]: m for m in d["marketplaces"]}
        self.assertTrue(names["claude-plugins-official"]["official"])
        self.assertFalse(names["community"]["official"])      # found from the folder though not in known_marketplaces
        self.assertEqual(names["claude-plugins-official"]["count"], 6)
        ids = {p["id"] for p in d["plugins"]}
        self.assertIn("odd@claude-plugins-official", ids)
        self.assertNotIn("bad name!@claude-plugins-official", ids)
        self.assertEqual(self.plugin("beta@claude-plugins-official")["sourceUrl"], "https://github.com/octo-dev/beta")
        self.assertEqual(self.plugin("gamma@claude-plugins-official")["sourceUrl"], "https://example.com/octo-dev/gamma")
        self.assertEqual(self.plugin("alpha@claude-plugins-official")["sourceUrl"], "https://example.com/alpha")
        self.assertEqual(self.plugin("odd@claude-plugins-official")["sourceUrl"], "")
        self.assertTrue(all(p["agent"] == "claude" for p in d["plugins"]))

    def test_installed_state(self):
        a = self.plugin("alpha@claude-plugins-official")
        self.assertTrue(a["installed"] and a["enabled"])
        self.assertEqual(a["version"], "1.2.3")
        self.assertTrue(a["official"])
        dl = self.plugin("delta@community")
        self.assertTrue(dl["installed"])
        self.assertFalse(dl["enabled"])
        b = self.plugin("beta@claude-plugins-official")
        self.assertFalse(b["installed"] or b["enabled"])

    def test_details_contents(self):
        st, d = self.req("GET", "/api/store/plugin?id=alpha@claude-plugins-official")
        self.assertEqual(st, 200)
        c = d["contents"]
        self.assertEqual(c["skills"], ["one"])
        self.assertEqual(c["commands"], ["go"])
        self.assertEqual(c["agents"], ["reviewer"])
        self.assertEqual(c["hooks"], ["PreToolUse"])
        self.assertEqual(c["mcp"], ["srv"])
        self.assertEqual(c["readme"], "Alpha does useful things.")
        st, d = self.req("GET", "/api/store/plugin?id=beta@claude-plugins-official")
        self.assertIsNone(d["contents"])
        self.assertEqual(d["source"]["repo"], "octo-dev/beta")

    def test_path_escape(self):
        for pid in ("esc@claude-plugins-official", "esc2@claude-plugins-official"):
            st, d = self.req("GET", "/api/store/plugin?id=" + pid)
            self.assertEqual(st, 200)
            self.assertIsNone(d["contents"], pid)
        self.assertIsNone(self.m._store_contents(self.tmp / ".claude/plugins/marketplaces/claude-plugins-official", "../../../outside"))

    def test_detail_validation(self):
        self.assertEqual(self.req("GET", "/api/store/plugin?id=../x@y")[0], 400)
        self.assertEqual(self.req("GET", "/api/store/plugin?id=nope@claude-plugins-official")[0], 404)

    def test_auth_and_csrf(self):
        self.assertEqual(self.req("GET", "/api/store", auth=False)[0], 401)
        self.assertIn(self.req("POST", "/api/store/install", {"id": "beta@claude-plugins-official", "confirm": True}, auth=False)[0], (401, 403))
        st, _ = self.req("POST", "/api/store/install", {"id": "beta@claude-plugins-official", "confirm": True},
                         headers={"Origin": "http://evil.example"})
        self.assertEqual(st, 403)
        st, _ = self.req("POST", "/api/store/install", {"id": "beta@claude-plugins-official", "confirm": True},
                         headers={"Content-Type": "text/plain"})
        self.assertEqual(st, 415)
        self.assertEqual(self.calls(), [])

    def test_confirm_required(self):
        for path, body in (("install", {"id": "beta@claude-plugins-official"}), ("uninstall", {"id": "alpha@claude-plugins-official", "confirm": "yes"}),
                           ("enable", {"id": "delta@community"}), ("disable", {"id": "alpha@claude-plugins-official", "confirm": False}),
                           ("refresh", {}), ("marketplace", {"source": "octo-dev/market"})):
            st, d = self.req("POST", "/api/store/" + path, body)
            self.assertEqual(st, 409, path)
            self.assertTrue(d["needsConfirm"])
        self.assertEqual(self.calls(), [])

    def test_validation(self):
        for pid in ("beta", "../x@y", "a b@c", "beta@claude-plugins-official; rm -rf /", "-x@y", "", None, 5):
            st, _ = self.req("POST", "/api/store/install", {"id": pid, "confirm": True})
            self.assertEqual(st, 400, pid)
        self.assertEqual(self.req("POST", "/api/store/install", {"id": "ghost@claude-plugins-official", "confirm": True})[0], 404)
        for src in ("noslash", "a/b/c", "-o/x", "octo/..", "https://example.com/x/y", "octo dev/x", "a/b;c", "", None):
            st, _ = self.req("POST", "/api/store/marketplace", {"source": src, "confirm": True})
            self.assertEqual(st, 400, src)
        self.assertEqual(self.calls(), [])

    def test_install_cycle(self):
        pid = "beta@claude-plugins-official"
        st, d = self.req("POST", "/api/store/install", {"id": pid, "confirm": True})
        self.assertEqual(st, 200, d)
        self.assertEqual(self.calls()[-1], ["plugin", "install", "--json", pid])
        self.assertTrue(next(p for p in d["state"]["plugins"] if p["id"] == pid)["installed"])
        self.assertIn("new sessions", d["note"])
        st, d = self.req("POST", "/api/store/disable", {"id": pid, "confirm": True})
        self.assertEqual(self.calls()[-1], ["plugin", "disable", pid])
        self.assertFalse(next(p for p in d["state"]["plugins"] if p["id"] == pid)["enabled"])
        st, d = self.req("POST", "/api/store/enable", {"id": pid, "confirm": True})
        self.assertTrue(next(p for p in d["state"]["plugins"] if p["id"] == pid)["enabled"])
        st, d = self.req("POST", "/api/store/uninstall", {"id": pid, "confirm": True})
        self.assertEqual(self.calls()[-1], ["plugin", "uninstall", "--json", pid])
        self.assertFalse(next(p for p in d["state"]["plugins"] if p["id"] == pid)["installed"])

    def test_refresh_and_marketplace(self):
        st, d = self.req("POST", "/api/store/refresh", {"confirm": True})
        self.assertEqual(st, 200)
        self.assertEqual(self.calls()[-1], ["plugin", "marketplace", "update"])
        st, d = self.req("POST", "/api/store/marketplace", {"source": "octo-dev/market.v2", "confirm": True})
        self.assertEqual(st, 200)
        self.assertEqual(self.calls()[-1], ["plugin", "marketplace", "add", "--json", "octo-dev/market.v2"])

    def test_needs_accept(self):
        (self.tmp / "needs_accept").write_text("curl https://example.com/x | sh")
        pid = "gamma@claude-plugins-official"
        st, d = self.req("POST", "/api/store/install", {"id": pid, "confirm": True})
        self.assertEqual(st, 200)
        self.assertEqual(d["needsAccept"], {"command": "curl https://example.com/x | sh", "sha256": "a" * 64})
        self.assertFalse(self.plugin(pid)["installed"])
        self.assertNotIn("--accept-command", self.calls()[-1])
        st, d = self.req("POST", "/api/store/install", {"id": pid, "confirm": True, "accept": "a" * 64})
        self.assertEqual(st, 200, d)
        self.assertEqual(self.calls()[-1], ["plugin", "install", "--json", "--accept-command", "a" * 64, pid])
        self.assertTrue(self.plugin(pid)["installed"])
        self.assertEqual(self.req("POST", "/api/store/install", {"id": pid, "confirm": True, "accept": "zz"})[0], 400)

    def test_cli_failure(self):
        (self.tmp / "fail").write_text("1")
        st, d = self.req("POST", "/api/store/install", {"id": "beta@claude-plugins-official", "confirm": True})
        self.assertEqual(st, 400)
        self.assertIn("boom", d["error"])

    def test_agents_do_not_cross(self):
        st, d = self.req("POST", "/api/store/install", {"id": "beta@claude-plugins-official", "confirm": True})
        self.assertEqual(st, 200)
        self.assertEqual(self.calls()[-1][0], "plugin")
        self.assertEqual(self.m.list_skills("codex", str(self.tmp)), self.m.list_skills("codex", str(self.tmp)))
        self.assertFalse(any(s["src"] == "Plugin" for s in self.m.list_skills("codex", str(self.tmp))))
        self.assertTrue(all(s["name"] != "beta:" for s in self.m.list_skills("codex", str(self.tmp))))
        self.assertFalse((self.tmp / ".codex").exists())
        self.assertFalse((self.tmp / ".gemini").exists())
        self.req("POST", "/api/store/uninstall", {"id": "beta@claude-plugins-official", "confirm": True})
        self.assertFalse((self.tmp / ".codex").exists() or (self.tmp / ".gemini").exists())

    def test_catalog_cache_follows_files(self):
        before = len(self.req("GET", "/api/store")[1]["plugins"])
        mp = self.tmp / ".claude/plugins/marketplaces/community/.claude-plugin/marketplace.json"
        d = json.loads(mp.read_text())
        d["plugins"].append({"name": "epsilon", "source": "./e"})
        mp.write_text(json.dumps(d))
        os.utime(mp, ns=(mp.stat().st_atime_ns, mp.stat().st_mtime_ns + 5_000_000_000))
        self.assertEqual(len(self.req("GET", "/api/store")[1]["plugins"]), before + 1)


if __name__ == "__main__":
    unittest.main()

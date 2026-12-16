import http.client
import importlib.util
import json
import os
import shutil
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class Http(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        cls.keys = ("HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "ADRAR_ALLOWED_HOSTS", "ADRAR_TRUST_PROXY",
                    "ADRAR_TMUX_SOCKET", "ADRAR_PUBLIC_STATUS")
        cls.old = {k: os.environ.get(k) for k in cls.keys}
        os.environ.update({"HOME": str(cls.tmp), "XDG_CONFIG_HOME": str(cls.tmp / "c"),
                           "XDG_STATE_HOME": str(cls.tmp / "s"), "ADRAR_TMUX_SOCKET": f"t{os.getpid()}"})
        os.environ.pop("ADRAR_ALLOWED_HOSTS", None)
        os.environ.pop("ADRAR_TRUST_PROXY", None)
        spec = importlib.util.spec_from_file_location("adrar_http", ROOT / "adrar.py")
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

    def req(self, method, path, headers=None, body=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        c.request(method, path, body=body, headers=headers or {})
        r = c.getresponse()
        data = r.read()
        c.close()
        return r, data

    def test_settings_endpoint(self):
        r, _ = self.req("GET", "/api/settings")
        self.assertEqual(r.status, 401)
        r, _ = self.req("GET", "/api/settings", {"X-Adrar-Token": "nope"})
        self.assertEqual(r.status, 401)
        r, body = self.req("GET", "/api/settings", {"X-Adrar-Token": self.token})
        self.assertEqual(r.status, 200)
        d = json.loads(body)
        self.assertEqual(d["server"]["host"], "127.0.0.1")
        self.assertEqual(d["server"]["port"], self.port)
        self.assertTrue(d["server"]["loopback"])
        self.assertIn("localhost", d["server"]["allowedHosts"])
        self.assertFalse(d["server"]["trustProxy"])
        self.assertEqual(d["github"], {"enabled": False, "write": False})
        self.assertEqual(d["dirs"]["config"], str(self.m.CONF_DIR))
        self.assertTrue(d["version"])
        text = body.decode()
        self.assertNotIn(self.token, text)
        # the cookie name equals the app name and appears inside directory paths, so check keys and values
        self.assertNotIn("cookie", set(k.lower() for k in self._keys(d)))
        self.assertEqual(d["name"], self.m.APP_NAME)
        self.assertNotIn(self.m.COOKIE, set(self._values({k: v for k, v in d.items() if k != "name"})))
        self.assertNotIn(f"{self.m.COOKIE}=", text)
        self.assertNotIn("token", set(k.lower() for k in self._keys(d)))

    def _keys(self, o):
        if isinstance(o, dict):
            for k, v in o.items():
                yield k
                yield from self._keys(v)
        elif isinstance(o, list):
            for v in o:
                yield from self._keys(v)

    def _values(self, o):
        if isinstance(o, dict):
            o = list(o.values())
        if isinstance(o, list):
            for v in o:
                yield from self._values(v)
        elif isinstance(o, str):
            yield o

    def test_default_host_is_loopback(self):
        self.assertEqual(self.m.DEFAULT_HOST, "127.0.0.1")
        self.assertEqual(self.m.Handler.bound_host, "127.0.0.1")
        self.assertTrue(self.m.is_loopback("127.0.0.1"))
        self.assertFalse(self.m.is_loopback("0.0.0.0"))

    def test_401_without_token(self):
        r, _ = self.req("GET", "/")
        self.assertEqual(r.status, 401)
        r, _ = self.req("GET", "/api/sessions")
        self.assertEqual(r.status, 401)

    def test_wrong_token_is_rejected(self):
        r, _ = self.req("GET", "/api/agents", {"X-Adrar-Token": "nope"})
        self.assertEqual(r.status, 401)

    def test_token_sets_cookie_and_redirects(self):
        r, _ = self.req("GET", f"/?token={self.token}")
        self.assertEqual(r.status, 302)
        self.assertEqual(r.getheader("Location"), "/?welcome=1")
        cookie = r.getheader("Set-Cookie")
        self.assertIn(f"adrar={self.token}", cookie)
        self.assertIn("HttpOnly", cookie)
        self.assertNotIn("Secure", cookie)
        r, _ = self.req("GET", "/api/agents", {"Cookie": f"adrar={self.token}"})
        self.assertEqual(r.status, 200)

    def test_login_cookie_is_30_days_and_not_cached(self):
        r, _ = self.req("GET", f"/?token={self.token}")
        self.assertIn("Max-Age=2592000", r.getheader("Set-Cookie"))
        self.assertEqual(r.getheader("Cache-Control"), "no-store")
        self.assertEqual(r.getheader("Referrer-Policy"), "no-referrer")

    def test_wrong_token_sets_no_cookie(self):
        r, _ = self.req("GET", "/?token=nope")
        self.assertEqual(r.status, 401)
        self.assertIsNone(r.getheader("Set-Cookie"))

    def test_cookie_is_refreshed_on_main_page(self):
        r, _ = self.req("GET", "/", {"Cookie": f"adrar={self.token}"})
        self.assertEqual(r.status, 200)
        cookie = r.getheader("Set-Cookie")
        self.assertIn(f"adrar={self.token}", cookie)
        self.assertIn("Max-Age=2592000", cookie)
        self.assertIn("HttpOnly", cookie)
        self.assertIn("SameSite=Strict", cookie)
        r, _ = self.req("GET", "/", {"X-Adrar-Token": self.token})
        self.assertIsNone(r.getheader("Set-Cookie"))

    def test_unauthenticated_main_page_sets_no_cookie(self):
        r, _ = self.req("GET", "/")
        self.assertEqual(r.status, 401)
        self.assertIsNone(r.getheader("Set-Cookie"))

    def test_header_auth(self):
        r, data = self.req("GET", "/api/agents", {"X-Adrar-Token": self.token})
        self.assertEqual(r.status, 200)
        self.assertIn("agents", json.loads(data))

    def test_bad_host_403(self):
        r, _ = self.req("GET", "/api/agents", {"Host": "evil.example", "X-Adrar-Token": self.token})
        self.assertEqual(r.status, 403)
        r, _ = self.req("GET", "/api/agents", {"Host": f"localhost:{self.port}", "X-Adrar-Token": self.token})
        self.assertEqual(r.status, 200)

    def test_bad_origin_get_and_post_403(self):
        h = {"X-Adrar-Token": self.token, "Origin": "http://evil.example"}
        r, _ = self.req("GET", "/api/agents", h)
        self.assertEqual(r.status, 403)
        h["Content-Type"] = "application/json"
        r, _ = self.req("POST", "/api/key", h, "{}")
        self.assertEqual(r.status, 403)

    def test_cookie_post_requires_origin(self):
        h = {"Cookie": f"adrar={self.token}", "Content-Type": "application/json"}
        r, _ = self.req("POST", "/api/key", h, "{}")
        self.assertEqual(r.status, 403)
        h["Origin"] = f"http://127.0.0.1:{self.port}"
        r, _ = self.req("POST", "/api/key", h, "{}")
        self.assertNotEqual(r.status, 403)

    def test_wrong_content_type_4xx(self):
        h = {"X-Adrar-Token": self.token, "Content-Type": "text/plain"}
        r, _ = self.req("POST", "/api/key", h, "{}")
        self.assertEqual(r.status, 415)

    def test_upload_into_folder_before_session_exists(self):
        proj = self.tmp / "proj-up"
        (proj / ".git" / "info").mkdir(parents=True)
        h = {"X-Adrar-Token": self.token}
        r, data = self.req("POST", f"/api/upload?cwd={proj}&filename=photo.png", h, b"\x89PNG")
        self.assertEqual(r.status, 200, data)
        out = Path(json.loads(data)["path"])
        self.assertEqual(out.read_bytes(), b"\x89PNG")
        self.assertEqual(out.parent.parent, proj.resolve() / ".adrar" / "uploads")
        self.assertIn("/.adrar/", (proj / ".git" / "info" / "exclude").read_text())
        for q in (f"cwd={proj}/missing", "cwd=relative/dir", ""):
            r, _ = self.req("POST", f"/api/upload?{q}&filename=a.txt", h, b"x")
            self.assertEqual(r.status, 400, q)
        r, _ = self.req("POST", f"/api/upload?cwd={proj}&filename=a.txt", {}, b"x")
        self.assertIn(r.status, (401, 403))

    def test_sidebar_endpoint(self):
        body = json.dumps({"pinned": ["claude:abc"], "names": {"claude:abc": "Mine"}})
        r, _ = self.req("POST", "/api/sidebar", {"Content-Type": "application/json"}, body)
        self.assertIn(r.status, (401, 403))
        h = {"X-Adrar-Token": self.token, "Content-Type": "application/json"}
        r, data = self.req("POST", "/api/sidebar", h, body)
        self.assertEqual(r.status, 200)
        self.assertEqual(json.loads(data)["names"], {"claude:abc": "Mine"})
        r, data = self.req("GET", "/api/sessions", {"X-Adrar-Token": self.token})
        self.assertEqual(json.loads(data)["sidebar"]["pinned"], ["claude:abc"])
        r, _ = self.req("POST", "/api/sidebar", h, json.dumps({"pinned": ["bad id"]}))
        self.assertEqual(r.status, 400)

    def test_post_unauthenticated_401(self):
        r, _ = self.req("POST", "/api/key", {"Content-Type": "application/json"}, "{}")
        self.assertIn(r.status, (401, 403))

    def test_extra_allowed_hosts(self):
        os.environ["ADRAR_ALLOWED_HOSTS"] = "adrar.example, other.example"
        try:
            r, _ = self.req("GET", "/api/agents", {"Host": "adrar.example:8443", "X-Adrar-Token": self.token})
            self.assertEqual(r.status, 200)
        finally:
            os.environ.pop("ADRAR_ALLOWED_HOSTS")

    def test_secure_cookie_only_with_trusted_proxy(self):
        h = {"X-Forwarded-Proto": "https"}
        r, _ = self.req("GET", f"/?token={self.token}", h)
        self.assertNotIn("Secure", r.getheader("Set-Cookie"))
        os.environ["ADRAR_TRUST_PROXY"] = "1"
        try:
            r, _ = self.req("GET", f"/?token={self.token}", h)
            self.assertIn("Secure", r.getheader("Set-Cookie"))
        finally:
            os.environ.pop("ADRAR_TRUST_PROXY")

    def ext_dir(self):
        d = Path(tempfile.mkdtemp(dir=self.tmp))
        self.addCleanup(shutil.rmtree, d, True)
        os.environ["ADRAR_EXTENSIONS_DIR"] = str(d)
        self.addCleanup(os.environ.pop, "ADRAR_EXTENSIONS_DIR", None)
        return d

    def test_extension_discovery(self):
        d = self.ext_dir()
        outside = Path(tempfile.mkdtemp(dir=self.tmp))
        (outside / "secret.js").write_text("secret")
        (d / "b.js").write_text("// b")
        (d / "a.js").write_text("// a")
        (d / "notes.txt").write_text("x")
        (d / "bad name.js").write_text("x")
        (d / ".hidden.js").write_text("x")
        (d / "sub.js").mkdir()
        (d / "escape.js").symlink_to(outside / "secret.js")
        (d / "inside.js").symlink_to(d / "a.js")
        self.assertEqual(self.m.list_extensions(), ["a.js", "b.js", "inside.js"])
        self.assertIsNone(self.m.read_extension("escape.js"))
        self.assertIsNone(self.m.read_extension("../x.js"))

    def test_no_extensions_dir(self):
        os.environ["ADRAR_EXTENSIONS_DIR"] = str(self.tmp / "missing")
        self.addCleanup(os.environ.pop, "ADRAR_EXTENSIONS_DIR", None)
        self.assertEqual(self.m.list_extensions(), [])

    def test_ext_requires_auth_and_serves_js(self):
        d = self.ext_dir()
        (d / "x.js").write_text("window.x=1")
        r, _ = self.req("GET", "/ext/x.js")
        self.assertEqual(r.status, 401)
        h = {"X-Adrar-Token": self.token}
        r, body = self.req("GET", "/ext/x.js", h)
        self.assertEqual(r.status, 200)
        self.assertEqual(body, b"window.x=1")
        self.assertTrue(r.getheader("Content-Type").startswith("text/javascript"))
        self.assertEqual(r.getheader("Cache-Control"), "no-store")
        r, _ = self.req("GET", "/ext/nope.js", h)
        self.assertEqual(r.status, 404)
        r, _ = self.req("GET", "/ext/x.js", {**h, "Host": "evil.example"})
        self.assertEqual(r.status, 403)

    def test_page_injection(self):
        d = self.ext_dir()
        h = {"X-Adrar-Token": self.token}
        r, plain = self.req("GET", "/", h)
        self.assertEqual(plain, (ROOT / "index.html").read_bytes())
        (d / "b.js").write_text("1")
        (d / "a.js").write_text("2")
        r, page = self.req("GET", "/", h)
        tags = b'<script src="/ext/a.js" defer></script>\n<script src="/ext/b.js" defer></script>\n'
        self.assertEqual(page, plain.replace(b"</body>", tags + b"</body>"))
        self.assertLess(page.index(b"/ui/ui.js"), page.index(b"/ext/a.js"))
        self.assertLess(page.index(b"/ui/i18n.js"), page.index(b"/ui/app.js"))

    def test_ui_assets(self):
        for name, ctype in (("ui.css", "text/css"), ("ui.js", "text/javascript"),
                            ("states.css", "text/css"),
                            ("app.css", "text/css"), ("app.js", "text/javascript"),
                            ("work.css", "text/css"), ("work.js", "text/javascript"),
                            ("rules.css", "text/css"), ("rules.js", "text/javascript"),
                            ("i18n.js", "text/javascript")):
            r, body = self.req("GET", "/ui/" + name)
            self.assertEqual(r.status, 200, name)
            self.assertTrue(r.getheader("Content-Type").startswith(ctype), name)
            self.assertEqual(body, (ROOT / "ui" / name).read_bytes())

    def test_app_icons_and_manifest(self):
        icons = ROOT / "ui" / "icons"
        for path, ctype, name in (("/icon.svg", "image/svg+xml", "icon.svg"),
                                  ("/apple-touch-icon.png", "image/png", "apple-touch-icon.png"),
                                  ("/icon-192.png", "image/png", "icon-192.png"),
                                  ("/icon-512.png", "image/png", "icon-512.png"),
                                  ("/icon-maskable-512.png", "image/png", "icon-maskable-512.png")):
            r, body = self.req("GET", path)   # public, like the other static files
            self.assertEqual(r.status, 200, path)
            self.assertEqual(r.getheader("Content-Type"), ctype, path)
            self.assertEqual(body, (icons / name).read_bytes(), path)
        r, body = self.req("GET", "/manifest.webmanifest")
        self.assertEqual(r.status, 200)
        m = json.loads(body)
        self.assertEqual(m["name"], self.m.APP_NAME)
        self.assertEqual(m["theme_color"], "#FAF6F1")
        self.assertEqual({i["src"] for i in m["icons"]},
                         {"/icon.svg", "/icon-192.png", "/icon-512.png", "/icon-maskable-512.png"})
        self.assertEqual([i["src"] for i in m["icons"] if i["purpose"] == "maskable"], ["/icon-maskable-512.png"])

    def test_font_assets(self):
        r, body = self.req("GET", "/ui/fonts.css")
        self.assertEqual(r.status, 200)
        self.assertTrue(r.getheader("Content-Type").startswith("text/css"))
        self.assertIsNone(r.getheader("Cache-Control"))   # changes with the UI: never cached for long
        files = sorted((ROOT / "ui" / "vendor" / "fonts").glob("*.woff2"))
        self.assertEqual(len(files), 6)
        for f in files:
            self.assertIn(("/ui/vendor/fonts/" + f.name).encode(), body)
            r, data = self.req("GET", "/ui/vendor/fonts/" + f.name)   # public, like the other static files: no auth header
            self.assertEqual(r.status, 200, f.name)
            self.assertEqual(r.getheader("Content-Type"), "font/woff2")
            self.assertEqual(r.getheader("Cache-Control"), "public, max-age=31536000, immutable")
            self.assertEqual(data, f.read_bytes())
        r, _ = self.req("GET", "/ui/vendor/fonts/missing.woff2")
        self.assertEqual(r.status, 401)


    def test_public_status(self):
        os.environ.pop("ADRAR_PUBLIC_STATUS", None)
        r, _ = self.req("GET", "/api/status")
        self.assertEqual(r.status, 404)   # off by default
        os.environ["ADRAR_PUBLIC_STATUS"] = "1"
        try:
            r, body = self.req("GET", "/api/status")
            self.assertEqual(r.status, 200)   # loopback peer, no token
            self.assertEqual(r.getheader("Cache-Control"), "no-store")
            d = json.loads(body)
            self.assertEqual(set(d), {"name", "time", "counts", "agents"})
            self.assertEqual(set(d["counts"]), {"waiting", "working", "idle"})
            self.assertNotIn(self.token, body.decode())
            r, _ = self.req("GET", "/api/status", {"Host": "evil.example"})
            self.assertEqual(r.status, 403)   # the Host check still applies
            r, _ = self.req("POST", "/api/status", {"Content-Type": "application/json"}, b"{}")
            self.assertNotEqual(r.status, 200)
        finally:
            os.environ.pop("ADRAR_PUBLIC_STATUS", None)

    def test_public_status_peers(self):
        ok = self.m.status_peer_ok
        for a in ("127.0.0.1", "::1", "100.64.0.1", "100.127.255.254", "fd7a:115c:a1e0::5", "::ffff:100.70.1.2"):
            self.assertTrue(ok(a), a)
        for a in ("192.168.1.10", "10.0.0.2", "100.128.0.1", "8.8.8.8", "fe80::1%eth0", "", "nope"):
            self.assertFalse(ok(a), a)

    def test_public_status_summary(self):
        terms = [{"title": "Fix login", "agent": "claude", "cwd": "/w/octo-dev/", "working": False, "attention": True},
                 {"title": "", "agent": "codex", "cwd": "/w/app", "working": False, "attention": False,
                  "blocked": {"id": "x", "tool": "Bash", "text": "rm -rf secret"}},
                 {"title": "Docs", "agent": "claude", "cwd": "/w/site", "working": False, "attention": False,
                  "bg": [{"state": "running"}]},
                 {"title": "Idle", "agent": "claude", "cwd": "/w/x", "working": False, "attention": False,
                  "prompt": {"question": ["private question"]}},
                 {"title": "shell", "agent": "shell", "cwd": "/w", "run": "make"}]
        d = self.m.public_status(terms)
        self.assertEqual(d["counts"], {"waiting": 2, "working": 1, "idle": 1})
        self.assertEqual([a["state"] for a in d["agents"]], ["waiting", "waiting", "working", "idle"])
        self.assertEqual(d["agents"][0], {"title": "Fix login", "agent": "claude", "project": "octo-dev", "state": "waiting"})
        text = json.dumps(d)
        for secret in ("rm -rf", "private question", "/w/"):
            self.assertNotIn(secret, text)

if __name__ == "__main__":
    unittest.main()


class TailnetUsers(unittest.TestCase):
    """ADRAR_TAILSCALE_USERS: the Tailscale-User-Login header counts only from a loopback peer on a loopback bind."""
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        cls.old = {k: os.environ.get(k) for k in ("HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "ADRAR_TAILSCALE_USERS", "ADRAR_ALLOWED_HOSTS")}
        os.environ.update({"HOME": str(cls.tmp), "XDG_CONFIG_HOME": str(cls.tmp / "c"), "XDG_STATE_HOME": str(cls.tmp / "s"),
                           "ADRAR_TAILSCALE_USERS": " Octo@Example.com, ,other@example.com"})
        os.environ.pop("ADRAR_ALLOWED_HOSTS", None)
        spec = importlib.util.spec_from_file_location("adrar_tn", ROOT / "adrar.py")
        cls.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.m)
        cls.m.Handler.token = cls.m.get_token()
        cls.m.Handler.bound_host = "127.0.0.1"
        cls.srv = ThreadingHTTPServer(("127.0.0.1", 0), cls.m.Handler)
        cls.port = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()
        for k, v in cls.old.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def req(self, method, path, headers=None, body=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port)
        h = dict(headers or {})
        if body is not None:
            h["Content-Type"] = "application/json"
        c.request(method, path, body=json.dumps(body) if body is not None else None, headers=h)
        r = c.getresponse()
        r.read()
        c.close()
        return r.status

    HOST = "runner.example.ts.net:8860"

    def tn(self, **extra):
        return {"Host": self.HOST, "Tailscale-User-Login": "octo@example.com", **extra}

    def test_listed_login_any_host(self):
        self.assertEqual(self.req("GET", "/api/settings", self.tn()), 200)
        self.assertEqual(self.req("GET", "/api/settings", {**self.tn(), "Tailscale-User-Login": " OCTO@example.com "}), 200)

    def test_unlisted_or_empty_login(self):
        self.assertEqual(self.req("GET", "/api/settings", {**self.tn(), "Tailscale-User-Login": "x@example.com"}), 403)
        self.assertEqual(self.req("GET", "/api/settings", {"Host": "localhost", "Tailscale-User-Login": "x@example.com"}), 401)
        self.assertEqual(self.req("GET", "/api/settings", {"Host": "localhost", "Tailscale-User-Login": ""}), 401)
        self.assertEqual(self.req("GET", "/api/settings", {"Host": "localhost"}), 401)

    def test_ignored_off_loopback(self):
        H = self.m.Handler
        for peer, bound, want in (("127.0.0.1", "127.0.0.1", "octo@example.com"), ("100.64.0.9", "127.0.0.1", ""),
                                  ("127.0.0.1", "0.0.0.0", ""), ("127.0.0.1", "100.64.0.1", "")):
            h = H.__new__(H)
            h.client_address = (peer, 1)
            h.bound_host = bound
            h.headers = {"Tailscale-User-Login": "octo@example.com"}
            self.assertEqual(h._tailnet_user(), want, (peer, bound))

    def test_post_origin(self):
        ok = self.req("POST", "/api/nope", self.tn(Origin="https://" + self.HOST))
        self.assertNotIn(ok, (401, 403))
        self.assertEqual(self.req("POST", "/api/nope", self.tn(Origin="https://evil.example")), 403)
        self.assertEqual(self.req("POST", "/api/nope", self.tn()), 403)

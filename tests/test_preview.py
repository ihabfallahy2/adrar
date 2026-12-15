"""Previews of HTML files (#339): POST /api/preview hands out a key for the file's folder, GET /preview/<key>/... serves it
sandboxed. A key does nothing until a request with the login opens it (#356); then it alone serves the folder until it idles
out. Dot-files, "..", symlinks out of the folder, other than web files (#355) and unknown keys get 404."""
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


class Preview(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        cls.keys = ("HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "ADRAR_ALLOWED_HOSTS", "ADRAR_TRUST_PROXY", "ADRAR_TMUX_SOCKET")
        cls.old = {k: os.environ.get(k) for k in cls.keys}
        os.environ.update({"HOME": str(cls.tmp), "XDG_CONFIG_HOME": str(cls.tmp / "c"),
                           "XDG_STATE_HOME": str(cls.tmp / "s"), "ADRAR_TMUX_SOCKET": f"p{os.getpid()}"})
        os.environ.pop("ADRAR_ALLOWED_HOSTS", None)
        os.environ.pop("ADRAR_TRUST_PROXY", None)
        spec = importlib.util.spec_from_file_location("adrar_preview", ROOT / "adrar.py")
        cls.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.m)
        cls.token = cls.m.get_token()
        cls.m.Handler.token = cls.token
        cls.m.Handler.bound_host = "127.0.0.1"
        cls.srv = ThreadingHTTPServer(("127.0.0.1", 0), cls.m.Handler)
        cls.port = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        # project/demo/index.html with assets, a secret next to the project and dot-files inside the demo
        cls.proj = cls.tmp / "proj"
        cls.demo = cls.proj / "demo"
        (cls.demo / "js").mkdir(parents=True)
        (cls.demo / "index.html").write_text("<!doctype html><script type=module src=js/main.mjs></script>")
        (cls.demo / "js" / "main.mjs").write_text("export {}")
        (cls.demo / "data.json").write_text('{"ok":1}')
        (cls.demo / ".env").write_text("SECRET=1")
        (cls.demo / ".git").mkdir()
        (cls.demo / ".git" / "config").write_text("[core]")
        (cls.demo / "sub").mkdir()
        (cls.demo / "sub" / "index.html").write_text("<p>sub</p>")
        (cls.proj / "secret.txt").write_text("outside")
        (cls.demo / "link.txt").symlink_to(cls.proj / "secret.txt")
        (cls.proj / "notes.txt").write_text("not html")
        (cls.demo / "secret.txt").write_text("SECRET=2")
        (cls.demo / "id_ed25519").write_text("SECRET=3")
        (cls.demo / "app.db").write_text("SECRET=4")
        (cls.demo / "logo.png").write_bytes(b"\x89PNG")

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

    def mint(self, body):
        return self.req("POST", "/api/preview", {"X-Adrar-Token": self.token, "Content-Type": "application/json"}, json.dumps(body))

    def fresh(self):
        r, data = self.mint({"path": str(self.demo / "index.html")})
        self.assertEqual(r.status, 200, data)
        d = json.loads(data)
        self.assertEqual(d["name"], "index.html")
        self.assertRegex(d["url"], r"^/preview/[A-Za-z0-9_-]{20,}/index\.html$")
        return d["url"]

    def url(self):
        """A key opened the way the preview frame does: its first load carries adrar's cookie."""
        url = self.fresh()
        r, _ = self.req("GET", url, {"Cookie": f"{self.m.COOKIE}={self.token}"})
        self.assertEqual(r.status, 200)
        return url

    def test_a_key_needs_the_login_first(self):
        url = self.fresh()
        base = url.rsplit("/", 1)[0]
        for p in (url, base + "/data.json", base + "/js/main.mjs"):
            r, body = self.req("GET", p, {"Origin": "null"})   # someone who only has the address
            self.assertEqual(r.status, 401, p)
            self.assertNotIn(b"ok", body)
        self.assertEqual(self.req("GET", url, {"Cookie": f"{self.m.COOKIE}=wrong"})[0].status, 401)
        self.assertEqual(self.req("GET", url, {"Cookie": f"{self.m.COOKIE}={self.token}"})[0].status, 200)
        r, body = self.req("GET", base + "/data.json", {"Origin": "null"})   # the page's own loads, without the cookie
        self.assertEqual((r.status, body), (200, b'{"ok":1}'))

    def test_an_opened_key_idles_out(self):
        url = self.url()
        key = url.split("/")[2]
        with self.m._previews_lock:
            self.m._previews[key][2] = 1   # last request longer than PREVIEW_IDLE ago
        self.assertEqual(self.req("GET", url, {"Cookie": f"{self.m.COOKIE}={self.token}"})[0].status, 404)

    def test_each_request_mints_a_new_key(self):
        self.assertNotEqual(self.fresh(), self.fresh())

    def test_requires_authentication(self):
        body = json.dumps({"path": str(self.demo / "index.html")})
        r, _ = self.req("POST", "/api/preview", {"Content-Type": "application/json"}, body)
        self.assertEqual(r.status, 403)   # no Origin and no token
        r, _ = self.req("POST", "/api/preview", {"Content-Type": "application/json", "Origin": f"http://127.0.0.1:{self.port}"}, body)
        self.assertEqual(r.status, 401)   # a page of ours, but no cookie

    def test_only_existing_html_files(self):
        for body in ({"path": str(self.proj / "notes.txt")}, {"path": str(self.demo / "missing.html")}, {"path": ""}, {},
                     {"path": "demo/index.html"}, {"path": "demo/index.html", "cwd": "relative"}):
            r, _ = self.mint(body)
            self.assertEqual(r.status, 400, body)

    def test_not_for_the_home_folder(self):
        (self.tmp / "page.html").write_text("x")   # HOME is self.tmp: a key there would read the whole home folder
        r, _ = self.mint({"path": str(self.tmp / "page.html")})
        self.assertEqual(r.status, 400)

    def test_relative_path_with_cwd(self):
        r, data = self.mint({"path": "demo/index.html", "cwd": str(self.proj)})
        self.assertEqual(r.status, 200)
        self.assertEqual(json.loads(data)["url"].rsplit("/", 1)[1], "index.html")

    def test_serves_the_page_sandboxed(self):
        r, body = self.req("GET", self.url())
        self.assertEqual(r.status, 200)
        self.assertIn(b"main.mjs", body)
        csp = r.getheader("Content-Security-Policy")
        self.assertTrue(csp.startswith("sandbox allow-scripts;"), csp)
        self.assertIn("default-src 'self' data: blob:;", csp)   # images, frames, media: the folder only
        connect = next(d for d in csp.split(";") if d.strip().startswith("connect-src")).split()[1:]
        self.assertIn("'self'", connect)
        self.assertNotIn("*", " ".join(connect))
        self.assertTrue(all(x in ("'self'", "data:", "blob:") or x in self.m.PREVIEW_CDNS.split() for x in connect), connect)
        self.assertEqual(r.getheader("X-Content-Type-Options"), "nosniff")
        self.assertEqual(r.getheader("Referrer-Policy"), "no-referrer")
        self.assertEqual(r.getheader("Cache-Control"), "no-store")
        self.assertEqual(r.getheader("Access-Control-Allow-Origin"), "null")   # the page's opaque origin only
        self.assertTrue(r.getheader("Content-Type").startswith("text/html"))
        self.assertIsNone(r.getheader("Set-Cookie"))

    def test_assets_and_folders(self):
        base = self.url().rsplit("/", 1)[0]
        r, _ = self.req("GET", base + "/js/main.mjs", {"Origin": "null"})   # a module script from the opaque origin
        self.assertEqual(r.status, 200)
        self.assertTrue(r.getheader("Content-Type").startswith("text/javascript"))
        r, body = self.req("GET", base + "/data.json", {"Origin": "null"})
        self.assertEqual((r.status, body), (200, b'{"ok":1}'))
        r, body = self.req("GET", base + "/sub/")
        self.assertEqual((r.status, body), (200, b"<p>sub</p>" + self.m.PREVIEW_PINCH))
        r, _ = self.req("GET", base + "/logo.png")
        self.assertEqual((r.status, r.getheader("Content-Type")), (200, "image/png"))

    def test_pages_get_the_pinch_script(self):
        """#420: HTML pages end with the script that reports pinches to the large preview; other files and ranges do not."""
        url = self.url()
        r, body = self.req("GET", url)
        self.assertTrue(body.endswith(self.m.PREVIEW_PINCH), body[-80:])
        self.assertIn(b"adrarPinch", self.m.PREVIEW_PINCH)
        self.assertEqual(int(r.getheader("Content-Length")), len(body))
        base = url.rsplit("/", 1)[0]
        r, body = self.req("GET", base + "/js/main.mjs", {"Origin": "null"})
        self.assertEqual(body, b"export {}")
        r, body = self.req("GET", url, {"Range": "bytes=0-9"})
        self.assertEqual((r.status, body), (206, b"<!doctype "))
        r, body = self.req("GET", "/ui/pv-pinch.js")   # the UI adds the same script to the chat blocks' large preview
        self.assertEqual(b"<script>" + body + b"</script>", self.m.PREVIEW_PINCH)

    def test_only_web_assets(self):
        base = self.url().rsplit("/", 1)[0]
        for p in ("/secret.txt", "/id_ed25519", "/app.db"):   # files next to the page that are not part of a web page (#355)
            r, body = self.req("GET", base + p)
            self.assertEqual(r.status, 404, p)
            self.assertNotIn(b"SECRET", body)

    def test_refuses_dot_files_traversal_and_links_out(self):
        base = self.url().rsplit("/", 1)[0]
        for p in ("/.env", "/.git/config", "/%2Eenv", "/../secret.txt", "/%2E%2E/secret.txt", "/js/%2E%2E/%2E%2E/secret.txt",
                  "/link.txt", "/missing.html", "/..%2Fsecret.txt", "/js%5C..%5C..%5Csecret.txt"):
            r, body = self.req("GET", base + p)
            self.assertEqual(r.status, 404, p)
            self.assertNotIn(b"outside", body)
            self.assertNotIn(b"SECRET", body)

    def test_unknown_and_expired_keys(self):
        self.assertEqual(self.req("GET", "/preview/nope/index.html")[0].status, 404)
        self.assertEqual(self.req("GET", "/preview/")[0].status, 404)
        url = self.url()
        key = url.split("/")[2]
        with self.m._previews_lock:
            self.m._previews[key][1] = 0
        self.assertEqual(self.req("GET", url)[0].status, 404)

    def test_origin_null_only_on_preview(self):
        url = self.url()
        self.assertEqual(self.req("GET", url, {"Origin": "null"})[0].status, 200)
        self.assertEqual(self.req("GET", url, {"Origin": "https://evil.example"})[0].status, 403)
        r, _ = self.req("GET", "/api/settings", {"Origin": "null", "X-Adrar-Token": self.token})
        self.assertEqual(r.status, 403)
        r, _ = self.req("POST", url, {"Origin": "null", "Content-Type": "application/json"}, "{}")
        self.assertEqual(r.status, 403)

    def test_host_check_still_applies(self):
        self.assertEqual(self.req("GET", self.url(), {"Host": "evil.example"})[0].status, 403)

    def test_key_count_is_bounded(self):
        dirs = []
        for i in range(self.m.PREVIEW_MAX + 5):
            d = self.tmp / "many" / str(i)
            d.mkdir(parents=True)
            (d / "a.html").write_text("x")
            dirs.append(d)
            self.assertEqual(self.mint({"path": str(d / "a.html")})[0].status, 200)
        self.assertLessEqual(len(self.m._previews), self.m.PREVIEW_MAX)


if __name__ == "__main__":
    unittest.main()

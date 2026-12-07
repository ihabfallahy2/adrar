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
        cls.keys = ("HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "ATLAS_ALLOWED_HOSTS", "ATLAS_TRUST_PROXY",
                    "ATLAS_TMUX_SOCKET")
        cls.old = {k: os.environ.get(k) for k in cls.keys}
        os.environ.update({"HOME": str(cls.tmp), "XDG_CONFIG_HOME": str(cls.tmp / "c"),
                           "XDG_STATE_HOME": str(cls.tmp / "s"), "ATLAS_TMUX_SOCKET": f"t{os.getpid()}"})
        os.environ.pop("ATLAS_ALLOWED_HOSTS", None)
        os.environ.pop("ATLAS_TRUST_PROXY", None)
        spec = importlib.util.spec_from_file_location("atlas_command_http", ROOT / "atlas_command.py")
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
        r, _ = self.req("GET", "/api/agents", {"X-Atlas-Token": "nope"})
        self.assertEqual(r.status, 401)

    def test_token_sets_cookie_and_redirects(self):
        r, _ = self.req("GET", f"/?token={self.token}")
        self.assertEqual(r.status, 302)
        cookie = r.getheader("Set-Cookie")
        self.assertIn(f"atlas_command={self.token}", cookie)
        self.assertIn("HttpOnly", cookie)
        self.assertNotIn("Secure", cookie)
        r, _ = self.req("GET", "/api/agents", {"Cookie": f"atlas_command={self.token}"})
        self.assertEqual(r.status, 200)

    def test_header_auth(self):
        r, data = self.req("GET", "/api/agents", {"X-Atlas-Token": self.token})
        self.assertEqual(r.status, 200)
        self.assertIn("agents", json.loads(data))

    def test_bad_host_403(self):
        r, _ = self.req("GET", "/api/agents", {"Host": "evil.example", "X-Atlas-Token": self.token})
        self.assertEqual(r.status, 403)
        r, _ = self.req("GET", "/api/agents", {"Host": f"localhost:{self.port}", "X-Atlas-Token": self.token})
        self.assertEqual(r.status, 200)

    def test_bad_origin_get_and_post_403(self):
        h = {"X-Atlas-Token": self.token, "Origin": "http://evil.example"}
        r, _ = self.req("GET", "/api/agents", h)
        self.assertEqual(r.status, 403)
        h["Content-Type"] = "application/json"
        r, _ = self.req("POST", "/api/key", h, "{}")
        self.assertEqual(r.status, 403)

    def test_cookie_post_requires_origin(self):
        h = {"Cookie": f"atlas_command={self.token}", "Content-Type": "application/json"}
        r, _ = self.req("POST", "/api/key", h, "{}")
        self.assertEqual(r.status, 403)
        h["Origin"] = f"http://127.0.0.1:{self.port}"
        r, _ = self.req("POST", "/api/key", h, "{}")
        self.assertNotEqual(r.status, 403)

    def test_wrong_content_type_4xx(self):
        h = {"X-Atlas-Token": self.token, "Content-Type": "text/plain"}
        r, _ = self.req("POST", "/api/key", h, "{}")
        self.assertEqual(r.status, 415)

    def test_post_unauthenticated_401(self):
        r, _ = self.req("POST", "/api/key", {"Content-Type": "application/json"}, "{}")
        self.assertIn(r.status, (401, 403))

    def test_extra_allowed_hosts(self):
        os.environ["ATLAS_ALLOWED_HOSTS"] = "atlas.example, other.example"
        try:
            r, _ = self.req("GET", "/api/agents", {"Host": "atlas.example:8443", "X-Atlas-Token": self.token})
            self.assertEqual(r.status, 200)
        finally:
            os.environ.pop("ATLAS_ALLOWED_HOSTS")

    def test_secure_cookie_only_with_trusted_proxy(self):
        h = {"X-Forwarded-Proto": "https"}
        r, _ = self.req("GET", f"/?token={self.token}", h)
        self.assertNotIn("Secure", r.getheader("Set-Cookie"))
        os.environ["ATLAS_TRUST_PROXY"] = "1"
        try:
            r, _ = self.req("GET", f"/?token={self.token}", h)
            self.assertIn("Secure", r.getheader("Set-Cookie"))
        finally:
            os.environ.pop("ATLAS_TRUST_PROXY")


if __name__ == "__main__":
    unittest.main()

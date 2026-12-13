import importlib.util
import json
import os
import stat
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent


class SignIn(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.env = {k: os.environ.get(k) for k in ("HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "ADRAR_GITHUB", "ADRAR_GITHUB_CLIENT_ID")}
        os.environ.update({"HOME": str(self.tmp), "XDG_CONFIG_HOME": str(self.tmp / "c"), "XDG_STATE_HOME": str(self.tmp / "s"),
                           "ADRAR_GITHUB": "1", "ADRAR_GITHUB_CLIENT_ID": "Iv1.testclient"})
        spec = importlib.util.spec_from_file_location("adrar_si", ROOT / "adrar.py")
        self.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.m)
        self.calls = []

    def tearDown(self):
        for k, v in self.env.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v

    def http(self, *answers):
        it = iter(answers)

        def fake(url, data=None, token=None):
            self.calls.append((url, data, token))
            a = next(it)
            if isinstance(a, Exception):
                raise a
            return a
        return mock.patch.object(self.m, "gh_auth_http", fake)

    DEV = {"device_code": "DEV123", "user_code": "ABCD-1234", "verification_uri": "https://evil.example/x", "expires_in": 900, "interval": 5}

    def start(self):
        with self.http(self.DEV):
            return self.m.gh_auth_start()

    def test_defaults_are_the_public_app(self):
        os.environ.pop("ADRAR_GITHUB_CLIENT_ID")
        self.assertTrue(self.m.gh_client_id().startswith("Iv"))
        self.assertEqual(self.m.gh_app_slug(), "adrar-app")
        os.environ["ADRAR_GITHUB_CLIENT_ID"] = "Iv1.testclient"

    def test_disabled_and_unconfigured(self):
        os.environ.pop("ADRAR_GITHUB")
        with self.assertRaises(self.m.GhBad) as c:
            self.m.gh_auth_start()
        self.assertEqual(c.exception.code, 403)
        os.environ["ADRAR_GITHUB"] = "1"
        os.environ["ADRAR_GITHUB_CLIENT_ID"] = "bad id!"
        with self.assertRaises(self.m.GhBad) as c:
            self.m.gh_auth_start()
        self.assertEqual(c.exception.code, 503)
        self.assertFalse(self.m.gh_auth_status()["configured"])
        self.assertEqual(self.calls, [])

    def test_start_hides_device_code_and_pins_verification_url(self):
        r = self.start()
        self.assertEqual(r["user_code"], "ABCD-1234")
        self.assertEqual(r["verification_uri"], "https://github.com/login/device")
        self.assertNotIn("DEV123", json.dumps(r))
        self.assertTrue(self.m.gh_auth_status()["pending"])

    def test_poll_without_start(self):
        with self.assertRaises(self.m.GhBad) as c:
            self.m.gh_auth_poll()
        self.assertEqual(c.exception.code, 409)

    def test_poll_respects_interval_then_connects(self):
        self.start()
        n = len(self.calls)
        self.assertEqual(self.m.gh_auth_poll()["status"], "pending")      # too early: no request
        self.assertEqual(len(self.calls), n)
        self.m._gh_dev["next"] = 0
        with self.http({"error": "authorization_pending"}):
            self.assertEqual(self.m.gh_auth_poll()["status"], "pending")
        self.m._gh_dev["next"] = 0
        with self.http({"error": "slow_down"}):
            self.assertEqual(self.m.gh_auth_poll()["interval"], 10)
        self.m._gh_dev["next"] = 0
        with self.http({"access_token": "ghu_secret", "expires_in": 28800}, {"login": "octo-dev"}):
            self.assertEqual(self.m.gh_auth_poll(), {"status": "connected", "login": "octo-dev"})
        self.assertEqual(self.calls[-1][2], "ghu_secret")
        f = self.m.GH_AUTH_FILE
        self.assertEqual(stat.S_IMODE(f.stat().st_mode), 0o600)
        st = self.m.gh_auth_status()
        self.assertEqual((st["connected"], st["login"], st["pending"]), (True, "octo-dev", False))
        self.assertNotIn("ghu_secret", json.dumps(st))
        self.assertEqual(self.m.gh_auth_token(), "ghu_secret")

    def test_denied_and_expired(self):
        for err, want in (("access_denied", "denied"), ("expired_token", "expired")):
            self.start()
            self.m._gh_dev["next"] = 0
            with self.http({"error": err}):
                self.assertEqual(self.m.gh_auth_poll()["status"], want)
            self.assertFalse(self.m.gh_auth_status()["pending"])
            self.assertFalse(self.m.GH_AUTH_FILE.exists())

    def test_network_error_keeps_flow(self):
        self.start()
        self.m._gh_dev["next"] = 0
        with self.http(self.m.GhError("could not reach GitHub")):
            with self.assertRaises(self.m.GhError):
                self.m.gh_auth_poll()
        self.assertTrue(self.m.gh_auth_status()["pending"])

    def test_token_reaches_gh_only_and_expiry(self):
        self.m.STATE_DIR.mkdir(parents=True, exist_ok=True)
        self.m.GH_AUTH_FILE.write_text(json.dumps({"token": "ghu_t", "login": "octo-dev"}))
        seen = []
        with mock.patch.object(self.m.subprocess, "run", lambda cmd, **kw: seen.append((cmd[0], kw["env"].get("GH_TOKEN"))) or mock.Mock(returncode=0, stdout="", stderr="")):
            self.m._run(["gh", "auth", "status"])
            self.m._run(["git", "status"])
        self.assertEqual(seen, [("gh", "ghu_t"), ("git", None)])
        self.m.GH_AUTH_FILE.write_text(json.dumps({"token": "ghu_t", "expires_at": time.time() - 5}))
        self.assertIsNone(self.m.gh_auth_token())
        st = self.m.gh_auth_status()
        self.assertEqual((st["connected"], st["expired"]), (False, True))
        os.environ.pop("ADRAR_GITHUB")
        self.m.GH_AUTH_FILE.write_text(json.dumps({"token": "ghu_t"}))
        self.assertIsNone(self.m.gh_auth_token())

    def test_install_link_and_count(self):
        os.environ["ADRAR_GITHUB_APP_SLUG"] = "octo-app"
        self.m.STATE_DIR.mkdir(parents=True, exist_ok=True)
        self.m.GH_AUTH_FILE.write_text(json.dumps({"token": "ghu_t", "login": "octo-dev"}))
        with self.http({"total_count": 0}):
            st = self.m.gh_auth_status()
        self.assertEqual((st["installed"], st["install_url"]), (0, "https://github.com/apps/octo-app/installations/new"))
        self.assertEqual(self.calls[-1][0], self.m.GH_INSTALLS_URL)
        n = len(self.calls)
        self.assertEqual(self.m.gh_auth_status()["installed"], 0)          # cached: no new request
        self.assertEqual(len(self.calls), n)
        self.m._gh_inst["at"] = 0
        with self.http(self.m.GhError("could not reach GitHub")):
            self.assertIsNone(self.m.gh_auth_status()["installed"])
        os.environ["ADRAR_GITHUB_APP_SLUG"] = "bad slug/"
        self.assertIsNone(self.m.gh_auth_status()["install_url"])
        os.environ.pop("ADRAR_GITHUB_APP_SLUG")

    def test_repos_alphabetical_validated_and_cached(self):
        with self.assertRaises(self.m.GhBad) as c:
            self.m.gh_auth_repos()
        self.assertEqual(c.exception.code, 409)
        self.m.STATE_DIR.mkdir(parents=True, exist_ok=True)
        self.m.GH_AUTH_FILE.write_text(json.dumps({"token": "ghu_t", "login": "octo-dev"}))
        inst = {"installations": [{"id": 7}, {"id": "x"}, {"id": 8}]}
        r7 = {"repositories": [{"full_name": "octo-dev/zeta", "private": True}, {"full_name": "octo-dev/Alpha", "private": False},
                               {"full_name": "bad name/x"}, {"full_name": 5}, "junk"]}
        r8 = {"repositories": [{"full_name": "octo-dev/zeta", "private": True}, {"full_name": "acme/beta"}]}
        with self.http(inst, r7, r8):
            out = self.m.gh_auth_repos()
        self.assertEqual([x["name"] for x in out["repos"]], ["acme/beta", "octo-dev/Alpha", "octo-dev/zeta"])
        self.assertEqual((out["repos"][2]["private"], out["repos"][0]["private"], out["total"]), (True, False, 3))
        self.assertEqual([c[0] for c in self.calls], [self.m.GH_INSTALLS_LIST_URL, "https://api.github.com/user/installations/7/repositories?per_page=100",
                                                      "https://api.github.com/user/installations/8/repositories?per_page=100"])
        self.assertTrue(all(c[2] == "ghu_t" for c in self.calls))
        n = len(self.calls)
        self.assertEqual(self.m.gh_auth_repos(), out)          # cached
        self.assertEqual(len(self.calls), n)
        os.environ.pop("ADRAR_GITHUB")
        with self.assertRaises(self.m.GhBad) as c:
            self.m.gh_auth_repos()
        self.assertEqual(c.exception.code, 403)

    def test_disconnect(self):
        self.m.STATE_DIR.mkdir(parents=True, exist_ok=True)
        self.m.GH_AUTH_FILE.write_text(json.dumps({"token": "ghu_t"}))
        self.assertEqual(self.m.gh_auth_disconnect(), {"ok": True})
        self.assertFalse(self.m.GH_AUTH_FILE.exists())
        self.assertEqual(self.m.gh_auth_disconnect(), {"ok": True})


if __name__ == "__main__":
    unittest.main()

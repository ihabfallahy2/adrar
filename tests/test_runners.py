import contextlib
import http.client
import io
import json
import os
import shutil
import socket
import stat
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import test_automations as ta
from test_automations import Env, load


def serve(m):
    m.Handler.token = m.get_token()
    m.Handler.bound_host = "127.0.0.1"
    srv = ThreadingHTTPServer(("127.0.0.1", 0), m.Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


class Urls(Env):
    def test_accept_and_reject(self):
        ok = {"https://runner.example.com": "https://runner.example.com", "https://runner.example.com/": "https://runner.example.com",
              "https://Runner.Example.com:8443": "https://runner.example.com:8443", "http://127.0.0.1:8790": "http://127.0.0.1:8790",
              "http://localhost:8790": "http://localhost:8790", "http://[::1]:8790": "http://[::1]:8790", "http://10.1.2.3:8790": "http://10.1.2.3:8790",
              "http://172.16.0.1": "http://172.16.0.1", "http://172.31.255.254": "http://172.31.255.254", "http://192.168.1.5:80": "http://192.168.1.5:80",
              "http://100.64.0.1:1": "http://100.64.0.1:1", "http://100.127.255.255": "http://100.127.255.255",
              "http://box.tail1234.ts.net:8790": "http://box.tail1234.ts.net:8790", "http://nas.local": "http://nas.local"}
        for u, want in ok.items():
            self.assertEqual(self.m.runner_url(u), want, u)
        bad = ["", None, 5, "ftp://x.example.com", "runner.example.com", "//runner.example.com", "http://example.com", "http://8.8.8.8",
               "http://172.32.0.1", "http://172.15.0.1", "http://100.128.0.1", "http://100.63.255.255", "http://192.169.0.1", "http://11.0.0.1",
               "http://evil.local.example.com", "http://localhost.example.com", "http://[2001:db8::1]", "http://[fc00::1]",
               "https://user:pw@x.example.com", "https://user@x.example.com", "https://:pw@x.example.com", "https://x.example.com/#frag", "https://x.example.com/#",
               "https://x.example.com/path", "https://x.example.com/?a=1", "https://x.example.com:99999", "https://", "https://x.example.com bad",
               "https://x.example.com\\@y.com", "https://x\n.example.com", "a" * 400, "http://0.0.0.0", "http://[::]"]
        for u in bad:
            with self.assertRaises(ValueError, msg=repr(u)):
                self.m.runner_url(u)

    def test_token_rules(self):
        self.assertEqual(self.m.runner_token("abc-DEF_123"), "abc-DEF_123")
        for bad in ("", None, "a b", "a\nb", "é", "x" * 513, 5):
            with self.assertRaises(ValueError, msg=repr(bad)):
                self.m.runner_token(bad)


class Addresses(Env):
    """Resolved addresses are checked at save time and again at connect time; DNS is always mocked."""

    def fake_dns(self, *answers):
        """Each call to getaddrinfo returns the next answer (the last one repeats)."""
        calls = []

        def gai(host, port, *a, **k):
            ans = answers[min(len(calls), len(answers) - 1)]
            calls.append(host)
            return [(socket.AF_INET6 if ":" in x else socket.AF_INET, socket.SOCK_STREAM, 6, "", (x, port or 0)) for x in ans]
        old = socket.getaddrinfo
        socket.getaddrinfo = gai
        self.addCleanup(setattr, socket, "getaddrinfo", old)
        return calls

    def save(self, url):
        return self.m.runner_url_resolves(self.m.runner_url(url))

    def test_never_allowed_addresses(self):
        for ip in ("169.254.169.254", "169.254.0.1", "fe80::1", "::ffff:169.254.169.254", "0.0.0.0", "224.0.0.1", "240.0.0.1", "ff02::1"):
            for url in ("http://nas.local", "https://runner.example.com"):
                self.fake_dns([ip])
                with self.assertRaises(ValueError, msg=ip + " " + url):
                    self.save(url)

    def test_http_needs_private_addresses(self):
        for ip in ("203.0.113.5", "2001:db8::1", "8.8.8.8"):
            for url in ("http://nas.local", "http://box.example.ts.net"):
                self.fake_dns([ip])
                with self.assertRaises(ValueError, msg=ip + " " + url):
                    self.save(url)
        self.fake_dns(["10.0.0.5", "203.0.113.5"])      # one bad address among good ones is enough to reject
        with self.assertRaises(ValueError):
            self.save("http://nas.local")
        for ip in ("10.1.2.3", "192.168.1.5", "172.16.0.9", "100.64.0.7", "127.0.0.1", "::1", "fd00::5"):
            self.fake_dns([ip])
            self.assertEqual(self.save("http://nas.local"), "http://nas.local")

    def test_https_accepts_public_and_private(self):
        for ip in ("203.0.113.5", "2001:db8::1", "100.100.1.2", "10.0.0.1"):
            self.fake_dns([ip])
            self.assertEqual(self.save("https://runner.example.ts.net"), "https://runner.example.ts.net")

    def test_resolution_failure_is_a_readable_error(self):
        def boom(*a, **k):
            raise socket.gaierror(-2, "unknown")
        old = socket.getaddrinfo
        socket.getaddrinfo = boom
        self.addCleanup(setattr, socket, "getaddrinfo", old)
        with self.assertRaisesRegex(ValueError, "cannot resolve"):
            self.save("https://runner.example.com")

    def test_set_and_test_reject_on_resolution(self):
        self.fake_dns(["169.254.169.254"])
        with self.assertRaises(ValueError):
            self.m.runners_set({"name": "x", "url": "https://runner.example.com", "token": "t"})
        with self.assertRaises(ValueError):
            self.m.runners_test({"url": "https://runner.example.com", "token": "t"})
        self.assertEqual(self.m.runners_load(), [])

    def test_rebinding_between_save_and_connect(self):
        calls = self.fake_dns(["10.0.0.5"], ["169.254.169.254"])
        self.assertEqual(self.save("http://nas.local:8790"), "http://nas.local:8790")
        with self.assertRaises(self.m.RunnerError) as cm:
            self.m.runner_call({"url": "http://nas.local:8790", "token": "secret-token"}, "GET", "/api/info")
        self.assertIn("not allowed", str(cm.exception))
        self.assertNotIn("secret-token", str(cm.exception))
        self.assertEqual(len(calls), 2)

    def test_connect_uses_the_checked_address(self):
        srv = ThreadingHTTPServer(("127.0.0.1", 0), Fake)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        self.addCleanup(srv.shutdown)
        calls = self.fake_dns(["127.0.0.1"])
        out = self.m.runner_call({"url": f"http://nas.local:{srv.server_address[1]}", "token": "t"}, "GET", "/api/info")
        self.assertIsInstance(out, dict)
        self.assertEqual(len(calls), 1)         # one lookup: the connection goes to the address that was checked


class Pair(Env):
    """Instance A (the local one) and instance B (the runner), both on loopback with their own config and state."""
    tz = "UTC"

    def setUp(self):
        super().setUp()
        self.script("claude", "#!/bin/sh\n")
        self.mod_b = load(self.tmp / "b-home")
        self.mod_b.AUTO.sync = True
        self.started = []

        def start(a, run, text, saved=None):
            run["session"] = "atlas-claude-b"
            self.started.append(text)
            return True
        self.mod_b.AUTO.start = start
        self.mod_b.AUTO.probe = lambda name: {"alive": True}
        self.srv_b = serve(self.mod_b)
        self.port_b = self.srv_b.server_address[1]
        self.token_b = self.mod_b.Handler.token
        self.m = load(self.tmp / "a-home")
        self.m.AUTO.sync = True
        self.srv_a = serve(self.m)
        self.port_a = self.srv_a.server_address[1]
        self.token_a = self.m.Handler.token
        self.url_b = f"http://127.0.0.1:{self.port_b}"

    def tearDown(self):
        for s in (self.srv_a, self.srv_b):
            s.shutdown()
            s.server_close()
        super().tearDown()

    def call(self, method, path, body=None, token="a", port=None, headers=None):
        tok = {"a": self.token_a, "b": self.token_b}.get(token, token)
        c = http.client.HTTPConnection("127.0.0.1", port or self.port_a, timeout=20)
        h = {"Content-Type": "application/json"}
        if tok:
            h["X-Atlas-Token"] = tok
        h.update(headers or {})
        c.request(method, path, json.dumps(body) if body is not None else None, h)
        r = c.getresponse()
        raw = r.read()
        c.close()
        try:
            return r.status, json.loads(raw or b"{}")
        except ValueError:
            return r.status, {}

    def add(self, name="Server", url=None, token=None):
        st, r = self.call("POST", "/api/runners", {"name": name, "url": url or self.url_b, "token": token or self.token_b})
        self.assertEqual(st, 200, r)
        return r

    def job(self, **kw):
        b = {"name": "Remote job", "cwd": str(self.tmp), "agent": "claude", "prompt": "Do it", "mode": "propose",
             "trigger": {"type": "schedule", "cron": "0 2 * * *"}}
        b.update(kw)
        return b


@unittest.skipUnless(shutil.which("tmux"), "tmux not installed")
class Runners(Pair):
    def test_store_and_token_never_leaves(self):
        r = self.add()
        self.assertEqual(set(r), {"id", "name", "url", "has_token", "status"})
        self.assertTrue(r["has_token"])
        everything = json.dumps([self.call("GET", "/api/runners")[1], r, self.call("GET", "/api/automations")[1],
                                 self.call("POST", "/api/runners/test", {"id": r["id"]})[1]])
        self.assertNotIn(self.token_b, everything)
        f = self.m.RUNNERS_FILE
        self.assertEqual(stat.S_IMODE(f.stat().st_mode), 0o600)
        self.assertEqual(json.loads(f.read_text())["runners"][0]["token"], self.token_b)
        st, u = self.call("POST", "/api/runners", {"id": r["id"], "name": "Renamed", "url": self.url_b})
        self.assertEqual((st, u["name"]), (200, "Renamed"))
        self.assertEqual(json.loads(f.read_text())["runners"][0]["token"], self.token_b)
        st, e = self.call("POST", "/api/runners", {"id": r["id"], "name": "Renamed", "url": "http://127.0.0.1:1"})
        self.assertEqual(st, 400)
        self.assertNotIn(self.token_b, json.dumps(e))

    def test_validation_and_limits(self):
        for body in ({"name": "", "url": self.url_b, "token": "x"}, {"name": "n", "url": "http://example.com", "token": "x"},
                     {"name": "n", "url": self.url_b}, {"name": "n", "url": self.url_b, "token": "a b"}, {"name": "n\x01", "url": self.url_b, "token": "x"}):
            self.assertEqual(self.call("POST", "/api/runners", body)[0], 400, body)
        self.add("one")
        self.assertEqual(self.call("POST", "/api/runners", {"name": "ONE", "url": self.url_b, "token": "x"})[0], 400)
        self.assertEqual(self.call("POST", "/api/runners", {"id": "nope", "name": "x", "url": self.url_b, "token": "x"})[0], 404)
        self.assertEqual(self.call("POST", "/api/runners/delete", {"id": "nope"})[0], 404)
        for i in range(self.m.RUNNERS_MAX - 1):
            self.add(f"r{i}")
        self.assertEqual(self.call("POST", "/api/runners", {"name": "extra", "url": self.url_b, "token": "x"})[0], 400)

    def test_delete(self):
        r = self.add()
        self.assertEqual(self.call("POST", "/api/runners/delete", {"id": r["id"]})[0], 200)
        self.assertEqual(self.call("GET", "/api/runners")[1]["runners"], [])

    def test_auth_everywhere(self):
        for method, path in (("GET", "/api/runners"), ("GET", "/api/runners/data?id=x"), ("GET", "/api/info"), ("POST", "/api/runners"),
                             ("POST", "/api/runners/delete"), ("POST", "/api/runners/test")):
            for tok in ("", "wrong"):
                self.assertIn(self.call(method, path, {} if method == "POST" else None, token=tok)[0], (401, 403), path)

    def test_header_auth_and_guards_on_the_remote(self):
        self.assertEqual(self.call("GET", "/api/info", token="b", port=self.port_b)[0], 200)
        self.assertEqual(self.call("GET", "/api/info", token="wrong", port=self.port_b)[0], 401)
        self.assertEqual(self.call("GET", "/api/info", token="", port=self.port_b)[0], 401)
        self.assertEqual(self.call("POST", "/api/automations/toggle", {"id": "x"}, token="wrong", port=self.port_b)[0], 403)   # no Origin and no valid header
        self.assertEqual(self.call("GET", "/api/info", token="b", port=self.port_b, headers={"Host": "evil.example"})[0], 403)
        self.assertEqual(self.call("POST", "/api/automations/toggle", {"id": "x"}, token="b", port=self.port_b, headers={"Origin": "http://evil.example"})[0], 403)

    def test_info_and_test_endpoint(self):
        st, i = self.call("GET", "/api/info")
        self.assertEqual(st, 200)
        self.assertEqual(set(i), {"name", "version", "agents", "readonly_agents", "github", "engine", "kinds", "followup", "tools"})
        self.assertIn("claude", i["agents"])
        r = self.add()
        st, t = self.call("POST", "/api/runners/test", {"id": r["id"]})
        self.assertEqual((st, t["ok"], t["automations"]), (200, True, 0))
        self.assertIn("claude", t["agents"])
        st, t = self.call("POST", "/api/runners/test", {"url": self.url_b, "token": self.token_b})
        self.assertEqual((st, t["ok"]), (200, True))
        st, e = self.call("POST", "/api/runners/test", {"url": self.url_b, "token": "wrong"})
        self.assertEqual(st, 502)
        self.assertIn("rejected", e["error"])
        self.assertNotIn("wrong", e["error"])
        self.assertEqual(self.call("POST", "/api/runners/test", {"url": "http://example.com", "token": "x"})[0], 400)
        self.assertEqual(len(self.call("GET", "/api/runners")[1]["runners"]), 1)

    def test_proxy_round_trip(self):
        r = self.add()
        rid = r["id"]
        st, a = self.call("POST", "/api/automations", self.job(runner=rid))
        self.assertEqual(st, 200, a)
        self.assertEqual(a["runner"], rid)
        self.assertEqual(self.m.auto_load(), [])
        self.assertEqual([x["id"] for x in self.mod_b.auto_load()], [a["id"]])
        self.assertEqual(self.call("POST", "/api/automations", self.job(name="Local job"))[0], 200)
        st, d = self.call("GET", "/api/automations")
        self.assertEqual({(x["name"], x["runner"]) for x in d["automations"]}, {("Remote job", rid), ("Local job", "local")})
        self.assertEqual([(x["id"], x["status"], x["error"]) for x in d["runners"]], [(rid, "ok", None)])
        st, b = self.call("POST", "/api/automations", self.job(runner=rid, id=a["id"], name="Renamed"))
        self.assertEqual((st, b["name"]), (200, "Renamed"))
        st, t = self.call("POST", "/api/automations/toggle", {"runner": rid, "id": a["id"], "enabled": True})
        self.assertEqual((st, t["enabled"]), (200, True))
        st, run = self.call("POST", "/api/automations/run", {"runner": rid, "id": a["id"]})
        self.assertEqual((st, run["status"], run["session"]), (200, "running", "atlas-claude-b"))
        self.assertEqual(self.started, ["Do it"])
        self.assertEqual(self.m.AUTO.runs(), [])
        st, h = self.call("GET", f"/api/automations/runs?runner={rid}&id={a['id']}")
        self.assertEqual([x["id"] for x in h["runs"]], [run["id"]])
        st, p = self.call("GET", f"/api/automations/preview?runner={rid}&cron=0%209%20*%20*%201&n=2")
        self.assertEqual((st, len(p["next"])), (200, 2))
        d = self.call("GET", "/api/automations")[1]
        self.assertTrue(next(x for x in d["automations"] if x["runner"] == rid)["running"])
        st, data = self.call("GET", f"/api/runners/data?id={rid}")
        self.assertEqual(st, 200)
        self.assertTrue({"projects", "agents", "version", "readonly_agents"} <= set(data))
        self.assertTrue(any(x["id"] == "claude" for x in data["agents"]))
        self.assertEqual(self.call("POST", "/api/automations", self.job(runner=rid, name=""))[0], 400)
        self.assertEqual(self.call("POST", "/api/automations/delete", {"runner": rid, "id": "nope"})[0], 404)
        self.assertEqual(self.call("POST", "/api/automations", self.job(runner="nope"))[0], 404)
        self.assertEqual(self.call("GET", "/api/automations/templates?runner=" + rid)[0], 404)
        self.assertEqual(self.call("POST", "/api/automations/delete", {"runner": rid, "id": a["id"]})[0], 200)
        self.assertEqual(self.mod_b.auto_load(), [])

    def test_remote_down_is_reported_per_runner(self):
        s = socket.socket()
        s.bind(("127.0.0.1", 0))
        dead = s.getsockname()[1]
        s.close()
        r = self.add("Dead", f"http://127.0.0.1:{dead}", token="x")
        good = self.add("Good")
        self.call("POST", "/api/automations", self.job(name="L"))
        st, d = self.call("GET", "/api/automations")
        self.assertEqual(st, 200)
        by = {x["id"]: x for x in d["runners"]}
        self.assertEqual((by[r["id"]]["status"], by[good["id"]]["status"]), ("offline", "ok"))
        self.assertIn("cannot reach", by[r["id"]]["error"])
        self.assertEqual([x["name"] for x in d["automations"]], ["L"])
        self.assertEqual(self.call("POST", "/api/automations/run", {"runner": r["id"], "id": "x"})[0], 502)
        self.assertEqual({x["id"]: x["status"] for x in self.call("GET", "/api/runners")[1]["runners"]}[r["id"]], "offline")

    def test_wrong_token_is_a_502_not_a_401(self):
        r = self.add("Bad", token="wrong-token")
        d = self.call("GET", "/api/automations")[1]
        self.assertEqual(d["runners"][0]["status"], "offline")
        self.assertIn("rejected", d["runners"][0]["error"])
        st, e = self.call("POST", "/api/automations/run", {"runner": r["id"], "id": "x"})
        self.assertEqual(st, 502)
        self.assertNotIn("wrong-token", json.dumps(e))

    def test_cache_is_used_for_15_seconds(self):
        r = self.add()
        self.call("GET", "/api/automations")
        calls = []
        real = self.m.runner_call
        self.m.runner_call = lambda *a, **k: (calls.append(a), real(*a, **k))[1]
        self.call("GET", "/api/automations")
        self.assertEqual(calls, [])
        self.m._runner_cache[r["id"]]["t"] -= 20
        self.call("GET", "/api/automations")
        for _ in range(50):
            if calls:
                break
            time.sleep(0.1)
        self.assertEqual(len(calls), 1)

    def test_token_not_in_logs(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            r = self.add("Bad", token="secret-token-123")
            self.call("GET", "/api/automations")
            self.call("POST", "/api/runners/test", {"id": r["id"]})
        self.assertNotIn("secret-token-123", out.getvalue())


class Fake(BaseHTTPRequestHandler):
    """A runner that misbehaves: slow, huge, redirecting or not JSON."""
    def log_message(self, *a):
        pass

    def do_GET(self):
        if self.path == "/slow":
            time.sleep(3)
        if self.path == "/redirect":
            self.send_response(302)
            self.send_header("Location", f"http://127.0.0.1:{self.server.server_address[1]}/leak")
            self.end_headers()
            return
        if self.path == "/leak":
            self.server.leaked = self.headers.get("X-Atlas-Token")
        body = {"/huge": b'{"x":"' + b"a" * 3000 + b'"}', "/text": b"<html>hello</html>"}.get(self.path, b"{}")
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except OSError:
            pass


class Limits(Env):
    def setUp(self):
        super().setUp()
        self.srv = ThreadingHTTPServer(("127.0.0.1", 0), Fake)
        self.srv.leaked = None
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.r = {"id": "r1", "name": "n", "url": f"http://127.0.0.1:{self.srv.server_address[1]}", "token": "tok"}

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()
        super().tearDown()

    def test_defaults(self):
        self.assertEqual((self.m.RUNNER_TIMEOUT, self.m.RUNNER_MAX_BYTES), (8, 2 * 1024 * 1024))

    def test_size_cap(self):
        self.m.RUNNER_MAX_BYTES = 1000
        with self.assertRaisesRegex(self.m.RunnerError, "too large"):
            self.m.runner_call(self.r, "GET", "/huge")
        self.m.RUNNER_MAX_BYTES = 10000
        self.assertEqual(len(self.m.runner_call(self.r, "GET", "/huge")["x"]), 3000)

    def test_timeout(self):
        self.m.RUNNER_TIMEOUT = 1
        t = time.time()
        with self.assertRaisesRegex(self.m.RunnerError, "too long"):
            self.m.runner_call(self.r, "GET", "/slow")
        self.assertLess(time.time() - t, 2.5)

    def test_not_json_and_redirect(self):
        with self.assertRaisesRegex(self.m.RunnerError, "did not answer like"):
            self.m.runner_call(self.r, "GET", "/text")
        with self.assertRaises(self.m.RunnerError):
            self.m.runner_call(self.r, "GET", "/redirect")
        self.assertIsNone(self.srv.leaked)

    def test_ca_file_must_be_readable(self):
        os.environ["ATLAS_RUNNER_CA"] = str(self.tmp / "missing.pem")
        try:
            with self.assertRaisesRegex(self.m.RunnerError, "CA file"):
                self.m.runner_call(self.r, "GET", "/")
        finally:
            os.environ.pop("ATLAS_RUNNER_CA", None)


if __name__ == "__main__":
    unittest.main()

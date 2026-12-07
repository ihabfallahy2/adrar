import http.client
import importlib.util
import json
import os
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
KEYS = ("ATLAS_TMUX_PREFIX", "ATLAS_COOKIE", "ATLAS_DIR_NAME", "ATLAS_UPLOADS_DIRNAME", "ATLAS_APP_NAME",
        "ATLAS_ALLOWED_HOSTS", "ATLAS_TRUST_PROXY", "ATLAS_EXTENSIONS_DIR")


def load(**env):
    """Import a fresh copy of atlas_command.py with the given deployment options in the environment."""
    tmp = tempfile.mkdtemp()
    base = {k: v for k, v in os.environ.items() if k not in KEYS}
    base.update({"HOME": tmp, "XDG_CONFIG_HOME": tmp + "/c", "XDG_STATE_HOME": tmp + "/s",
                 "ATLAS_TMUX_SOCKET": f"o{os.getpid()}"})
    base.update(env)
    with mock.patch.dict(os.environ, base, clear=True):
        spec = importlib.util.spec_from_file_location("atlas_command_opt", ROOT / "atlas_command.py")
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
    m.tmp = Path(tmp)
    return m


class Defaults(unittest.TestCase):
    def test_defaults_are_unchanged(self):
        m = load()
        self.assertEqual(m.PREFIX, "atlas-")
        self.assertEqual(m.COOKIE, "atlas_command")
        self.assertEqual(m.CONF_DIR, m.tmp / "c" / "atlas-command")
        self.assertEqual(m.STATE_DIR, m.tmp / "s" / "atlas-command")
        self.assertEqual(m.UPLOADS.as_posix(), ".atlas-command/uploads")
        self.assertEqual(m.APP_NAME, "Atlas Command")
        self.assertIn(b"<title>Atlas Command</title>", m.page_html())


class Options(unittest.TestCase):
    def test_tmux_prefix(self):
        m = load(ATLAS_TMUX_PREFIX="deck-")
        self.assertEqual(m.PREFIX, "deck-")
        self.assertIn(b'name="atlas-tmux-prefix" content="deck-"', m.page_html())

    def test_tmux_prefix_validated(self):
        for bad in ("a b", "x;y", "../x", "é-"):
            with self.assertRaises(SystemExit, msg=bad):
                load(ATLAS_TMUX_PREFIX=bad)

    def test_cookie_name(self):
        m = load(ATLAS_COOKIE="agent_deck")
        self.assertEqual(m.COOKIE, "agent_deck")
        for bad in ("a b", "a;b", "a=b", "a,b", "ñ"):
            with self.assertRaises(SystemExit, msg=bad):
                load(ATLAS_COOKIE=bad)

    def test_dir_name(self):
        m = load(ATLAS_DIR_NAME="agent-deck")
        self.assertEqual(m.TOKEN_FILE, m.tmp / "c" / "agent-deck" / "token")
        self.assertEqual(m.STATE_DIR, m.tmp / "s" / "agent-deck")
        self.assertEqual(m.OPEN_FILE, m.tmp / "s" / "agent-deck" / "open.json")
        for bad in ("../x", "a/b", "", ".."):
            if bad == "":
                self.assertEqual(load(ATLAS_DIR_NAME=bad).DIR_NAME, "atlas-command")
                continue
            with self.assertRaises(SystemExit, msg=bad):
                load(ATLAS_DIR_NAME=bad)

    def test_uploads_dirname_and_served_file(self):
        m = load(ATLAS_UPLOADS_DIRNAME=".deck")
        self.assertEqual(m.UPLOADS.as_posix(), ".deck/uploads")
        ok = m.tmp / "proj" / ".deck" / "uploads" / "2026-01-01" / "a.txt"
        ok.parent.mkdir(parents=True)
        ok.write_text("x")
        other = m.tmp / "proj" / ".atlas-command" / "uploads" / "a.txt"
        other.parent.mkdir(parents=True)
        other.write_text("x")
        self.assertEqual(m.served_file(str(ok)), ok.resolve())
        with self.assertRaises(ValueError):
            m.served_file(str(other))
        for bad in ("..", ".", "a/b", "a b"):
            with self.assertRaises(SystemExit, msg=bad):
                load(ATLAS_UPLOADS_DIRNAME=bad)

    def test_app_name(self):
        name = "Bot <b>&\"'"
        with self.assertRaises(SystemExit):
            load(ATLAS_APP_NAME=name)           # markup characters are refused outright
        m = load(ATLAS_APP_NAME="Bottega & Co")
        self.assertEqual(json.loads(m.MANIFEST)["name"], "Bottega & Co")
        page = m.page_html()
        self.assertIn(b"<title>Bottega &amp; Co</title>", page)
        self.assertIn(b'content="Bottega &amp; Co"', page)
        srv = ThreadingHTTPServer(("127.0.0.1", 0), m.Handler)
        m.Handler.token = "t"
        m.Handler.bound_host = "127.0.0.1"
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            c = http.client.HTTPConnection("127.0.0.1", srv.server_address[1], timeout=10)
            c.request("GET", "/")
            r = c.getresponse()
            body = r.read().decode()
            self.assertEqual(r.status, 401)
            self.assertIn("<h2>Bottega &amp; Co</h2>", body)
        finally:
            srv.shutdown()
            srv.server_close()

    def test_cookie_is_used_for_auth(self):
        m = load(ATLAS_COOKIE="agent_deck")
        m.Handler.token = "tok123"
        m.Handler.bound_host = "127.0.0.1"
        srv = ThreadingHTTPServer(("127.0.0.1", 0), m.Handler)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            def get(cookie):
                c = http.client.HTTPConnection("127.0.0.1", srv.server_address[1], timeout=10)
                c.request("GET", "/api/agents", headers={"Cookie": cookie})
                r = c.getresponse()
                r.read()
                return r.status
            self.assertEqual(get("agent_deck=tok123"), 200)
            self.assertEqual(get("atlas_command=tok123"), 401)
        finally:
            srv.shutdown()
            srv.server_close()

    def test_extensions_dir_follows_dir_name(self):
        m = load(ATLAS_DIR_NAME="agent-deck")
        self.assertEqual(m.extensions_dir(), m.tmp / "c" / "agent-deck" / "extensions")


if __name__ == "__main__":
    unittest.main()

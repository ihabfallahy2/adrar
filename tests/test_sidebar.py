import importlib.util
import json
import os
import shutil
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def jl(path, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(json.dumps(r) for r in rows) + "\n")


def claude_rows(cwd, entry, user=None, reply="ok"):
    rows = []
    if user:
        rows.append({"type": "user", "cwd": cwd, "entrypoint": entry, "timestamp": "t1",
                     "message": {"content": user}})
    rows.append({"type": "assistant", "cwd": cwd, "entrypoint": entry, "timestamp": "t2",
                 "message": {"content": [{"type": "text", "text": reply}]}})
    return rows


class SidebarData(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.keys = ("HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "ADRAR_CLI_NAME")
        self.old = {k: os.environ.get(k) for k in self.keys}
        os.environ.update({"HOME": str(self.tmp), "XDG_CONFIG_HOME": str(self.tmp / "c"),
                           "XDG_STATE_HOME": str(self.tmp / "s")})
        os.environ.pop("ADRAR_CLI_NAME", None)
        spec = importlib.util.spec_from_file_location("adrar_sidebar", ROOT / "adrar.py")
        self.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.m)

    def tearDown(self):
        for k, v in self.old.items():
            os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
        shutil.rmtree(self.tmp, ignore_errors=True)

    def sessions(self):
        return {s["id"]: s for s in self.m.list_sessions()}

    def test_fields_and_interactive(self):
        jl(self.tmp / ".claude/projects/p/a.jsonl", claude_rows("/w/my-proj", "cli", "hello", "line one\n\n  line   two " + "x" * 300))
        s = self.sessions()["claude:a"]
        self.assertEqual(s["project"], "my-proj")
        self.assertEqual(s["cwd"], "/w/my-proj")
        self.assertEqual(s["user_turns"], 1)
        self.assertEqual(s["kind"], "interactive")
        self.assertIsNone(s["repo_root"])   # /w/my-proj does not exist
        self.assertNotIn("\n", s["preview"])
        self.assertTrue(s["preview"].startswith("line one line two"))
        self.assertLessEqual(len(s["preview"]), 120)

    def test_claude_print_run_is_automated(self):
        jl(self.tmp / ".claude/projects/p/b.jsonl", claude_rows("/w/x", "sdk-cli", "do it"))
        s = self.sessions()["claude:b"]
        self.assertEqual(s["kind"], "automated")
        self.assertEqual(s["user_turns"], 1)

    def test_no_user_turns_is_automated(self):
        jl(self.tmp / ".claude/projects/p/c.jsonl", claude_rows("/w/x", "cli"))
        s = self.sessions()["claude:c"]
        self.assertEqual((s["user_turns"], s["kind"]), (0, "automated"))

    def test_codex_exec_is_automated(self):
        def rows(orig, src):
            return [{"type": "session_meta", "payload": {"cwd": "/w/q", "originator": orig, "source": src}},
                    {"type": "event_msg", "payload": {"type": "item_completed", "item": {
                        "type": "UserMessage", "content": [{"type": "text", "text": "go"}]}}}]
        jl(self.tmp / ".codex/sessions/2026/01/01/x1.jsonl", rows("codex_exec", "exec"))
        jl(self.tmp / ".codex/sessions/2026/01/01/x2.jsonl", rows("codex-tui", "cli"))
        s = self.sessions()
        self.assertEqual(s["codex:x1"]["kind"], "automated")
        self.assertEqual(s["codex:x2"]["kind"], "interactive")
        self.assertEqual(s["codex:x2"]["project"], "q")

    def test_pending_decisions_validate_and_persist(self):
        m = self.m
        out = m.save_sidebar({"pending": {"adrar-ab": {"state": "later", "text": " a\nb ", "manual": False}}, "pendingAuto": False})
        self.assertEqual(out["pending"], {"adrar-ab": {"state": "later", "text": "a b", "manual": False}})
        self.assertIs(m.read_sidebar()["pendingAuto"], False)
        m.save_sidebar({"names": {}})   # omitted keys are kept
        self.assertEqual(list(m.read_sidebar()["pending"]), ["adrar-ab"])
        for bad in ({"pending": []}, {"pending": {"a b": {"state": "open"}}}, {"pending": {"adrar-ab": {"state": "x"}}},
                    {"pending": {"adrar-ab": {"state": "open", "text": 5}}}, {"pending": {"adrar-ab": {"state": "open", "text": "x" * 301}}},
                    {"pendingAuto": "yes"}):
            with self.assertRaises(ValueError, msg=bad):
                m.save_sidebar(bad)

    def test_suggestion_send_validates_and_persists(self):
        m = self.m
        self.assertIs(m.save_sidebar({"suggestionSend": True})["suggestionSend"], True)
        m.save_sidebar({"names": {}})   # omitted keys are kept
        self.assertIs(m.read_sidebar()["suggestionSend"], True)
        for bad in ("yes", 1, None):
            with self.assertRaises(ValueError, msg=bad):
                m.save_sidebar({"suggestionSend": bad})

    def test_sidebar_save_validates_and_persists(self):
        m = self.m
        self.assertEqual(m.read_sidebar(), {"names": {}, "pinned": [], "hidden": [], "links": {}, "pending": {}, "pendingAuto": True, "suggestionSend": False})
        out = m.save_sidebar({"names": {"claude:a": " My\nname "}, "pinned": ["claude:a", "claude:a"]})
        self.assertEqual(out["names"], {"claude:a": "My name"})
        self.assertEqual(out["pinned"], ["claude:a"])
        out = m.save_sidebar({"hidden": ["codex:z"]})  # omitted keys are kept
        self.assertEqual(m.read_sidebar()["names"], {"claude:a": "My name"})
        self.assertEqual(out["hidden"], ["codex:z"])
        self.assertEqual(oct(m.SIDEBAR_FILE.stat().st_mode & 0o777), "0o600")
        self.assertFalse(m.SIDEBAR_FILE.with_suffix(".tmp").exists())
        m.save_sidebar({"names": {"claude:a": "   "}})  # empty name removes the override
        self.assertEqual(m.read_sidebar()["names"], {})
        for bad in ([], {"names": []}, {"names": {"../x": "a"}}, {"names": {"claude:a": 5}},
                    {"pinned": "claude:a"}, {"hidden": ["bad id"]},
                    {"pinned": [f"claude:{i}" for i in range(501)]}):
            with self.assertRaises(ValueError):
                m.save_sidebar(bad)

    def test_cli_name_default(self):
        self.assertEqual(self.m.CLI_NAME, "adrar")


if __name__ == "__main__":
    unittest.main()

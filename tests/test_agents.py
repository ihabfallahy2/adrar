import importlib.util
import json
import os
import shutil
import sqlite3
import stat
import tempfile
import time
from types import SimpleNamespace
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent


class AgentRegistry(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        bindir = self.tmp / "bin"
        bindir.mkdir()
        for name in ("claude", "codex", "agy"):
            path = bindir / name
            path.write_text("#!/bin/sh\nexit 0\n")
            path.chmod(path.stat().st_mode | stat.S_IEXEC)
        self.old = {k: os.environ.get(k) for k in ("HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "PATH")}
        os.environ.update({
            "HOME": str(self.tmp),
            "XDG_CONFIG_HOME": str(self.tmp / "config"),
            "XDG_STATE_HOME": str(self.tmp / "state"),
            "PATH": f"{bindir}:{self.old['PATH'] or ''}",
        })
        spec = importlib.util.spec_from_file_location("adrar_agents", ROOT / "adrar.py")
        self.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.m)

    def tearDown(self):
        for key, value in self.old.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_long_agent_reply_keeps_its_closing_fence(self):
        """#432: an agent reply with an HTML demo longer than 4,000 characters reaches the chat whole, so its block closes
        and the chat previews it; tool output keeps the short limit."""
        html = "```html\n<!DOCTYPE html>\n" + "<p>demo</p>\n" * 500 + "```"
        rows = [{"type": "assistant", "timestamp": "2026-01-01T10:00:00Z", "message": {"role": "assistant", "content": [
                    {"type": "text", "text": "A demo:\n\n" + html},
                    {"type": "tool_use", "id": "t1", "name": "Bash", "input": {"command": "x" * 9000}}]}}]
        path = self.tmp / "t.jsonl"
        path.write_text("".join(json.dumps(r) + "\n" for r in rows))
        events = self.m.parse_claude(path)["events"]
        agent = next(e for e in events if e["k"] == "agent")
        self.assertGreater(len(html), self.m.MAX_TEXT)
        self.assertTrue(agent["text"].endswith(html))
        tool = next(e for e in events if e["k"] == "tool")
        self.assertLess(len(json.dumps(tool, ensure_ascii=False)), 9000)
        self.assertEqual(len(self.m.clip("y" * 70000, self.m.MAX_MESSAGE).split("\n")[0]), self.m.MAX_MESSAGE)

    def test_catalog_declares_agy_and_safe_absent_capabilities(self):
        catalog = {a["id"]: a for a in self.m.agent_catalog()}
        self.assertEqual(set(catalog), {"claude", "codex", "gemini"})
        gemini = catalog["gemini"]
        self.assertEqual(gemini["command"], "agy")
        self.assertTrue(gemini["installed"])
        self.assertIn("resume", gemini["capabilities"])
        self.assertNotIn("approvals", gemini["capabilities"])
        self.assertNotIn("cost", gemini["capabilities"])
        self.assertEqual(set(gemini["unsupported"]), {"approvals", "cost", "session_model"})
        self.assertEqual(gemini["launchMode"], "accept-edits")
        self.assertIn("review", gemini["launchModeNote"])
        self.assertNotIn("--dangerously-skip-permissions", json.dumps(gemini))

    def test_duplicate_transcript_id_resolves_to_the_newest(self):
        # a conversation resumed from another folder: Claude writes a second transcript with the same id there
        sid = "aaaaaaaa-1111-2222-3333-444444444444"
        old = self.tmp / ".claude" / "projects" / "-old-folder" / f"{sid}.jsonl"
        new = self.tmp / ".claude" / "projects" / "-new-folder" / f"{sid}.jsonl"
        for path, cwd, text in ((old, "/old/folder", "before the move"), (new, "/new/folder", "after the move")):
            path.parent.mkdir(parents=True)
            path.write_text(json.dumps({"type": "user", "cwd": cwd, "sessionId": sid, "timestamp": "2026-01-01T00:00:00Z",
                                        "message": {"role": "user", "content": text}}) + "\n")
        now = time.time()
        os.utime(old, (now - 3600, now - 3600))
        os.utime(new, (now, now))
        self.assertEqual(self.m.find_session(f"claude:{sid}"), ("claude", str(new)))
        rows = [r for r in self.m.list_sessions() if r["id"] == f"claude:{sid}"]
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["cwd"], "/new/folder")
        os.utime(old, (now + 60, now + 60))   # whichever is written last wins
        self.assertEqual(self.m.find_session(f"claude:{sid}"), ("claude", str(old)))

    def test_handoff_text_starts_with_stable_marker_and_is_recognised(self):
        text = self.m.handoff_text("Did A and B.", "/tmp/x.jsonl")
        self.assertTrue(text.startswith(self.m.HANDOFF_MARK + "\n"))
        self.assertIn("Did A and B.", text)
        self.assertIn("/tmp/x.jsonl", text)
        self.assertTrue(self.m.is_handoff(text))
        # histories written before the marker existed are still recognised
        self.assertTrue(self.m.is_handoff(self.m.HANDOFF_LEGACY + " Este es su resumen: ..."))
        self.assertFalse(self.m.is_handoff("Please explain this handoff"))

    def test_continue_new_sends_marked_handoff(self):
        sent = []
        self.m.last_compact = lambda sid: ("/tmp", "/tmp/s.jsonl", "The summary")
        self.m.launch = lambda *a, **k: "adrar-claude-test"
        self.m.claude_ready = lambda name: True
        self.m.send_text = lambda name, text: sent.append((name, text))
        self.assertEqual(self.m.continue_new("claude:abc"), {"name": "adrar-claude-test", "sent": True})
        self.assertEqual(sent[0][0], "adrar-claude-test")
        self.assertTrue(sent[0][1].startswith(self.m.HANDOFF_MARK))
        self.assertIn("The summary", sent[0][1])

    def test_server_labels_are_language_neutral_english(self):
        import re
        catalog = self.m.agent_catalog()
        blob = json.dumps(catalog, ensure_ascii=False)
        self.assertNotRegex(blob, r"[áéíóúñ¿¡]")
        claude = next(a for a in catalog if a["id"] == "claude")
        self.assertEqual(claude["models"][0]["label"], "Default")
        self.assertEqual({c["id"] for c in claude["commands"]}, {"model", "permissions", "compact", "clear"})
        self.assertEqual(self.m.denial("Permission for this action was denied by a built-in Claude Code safety check."),
                         "Claude Code safety check")
        self.assertEqual(self.m.denial("Permission for this action was denied by the Claude Code auto mode classifier."),
                         "Auto mode classifier")
        self.assertFalse(re.search(r"[áéíóúñ¿¡]", " ".join(t for _, t in self.m.CLAUDE_BUILTIN)))

    def test_blocked_reply_prefixes_cover_current_and_old_texts(self):
        self.assertTrue("I approve the action Claude Code just blocked (Bash). Retry it as is:".startswith(self.m.BLOCK_OK_PREFIXES))
        self.assertTrue("Apruebo la acción que Claude Code acaba de bloquear (Bash).".startswith(self.m.BLOCK_OK_PREFIXES))
        self.assertTrue("I do not approve the blocked action (Bash). Continue".startswith(self.m.BLOCK_NO_PREFIXES))

    def test_agy_history_is_read_from_sqlite_and_metadata(self):
        conversations = self.m.AGY_DIR / "conversations"
        conversations.mkdir(parents=True)
        sid = "11111111-2222-3333-4444-555555555555"
        dbpath = conversations / f"{sid}.db"
        db = sqlite3.connect(dbpath)
        db.execute("create table steps (idx integer primary key, step_type integer, step_payload blob)")
        db.execute("insert into steps values (0, 14, ?)", (b"\x00User asks for a safe change",))
        db.execute("insert into steps values (1, 15, ?)", (b"\x00Assistant replies with a plan",))
        db.commit()
        db.close()
        cache = self.m.AGY_DIR / "cache"
        cache.mkdir()
        (cache / "conversation_metadata.json").write_text(json.dumps({"conversations": {
            sid: {"summary": {"Title": "Gemini test", "Preview": "User asks for a safe change",
                               "WorkspaceURIs": [f"file://{self.tmp}"]}}
        }}))

        parsed = self.m.parse_agy(str(dbpath))
        self.assertEqual(parsed["title"], "Gemini test")
        self.assertEqual(parsed["cwd"], str(self.tmp))
        self.assertEqual([e["k"] for e in parsed["events"]], ["user", "agent"])
        self.assertEqual(self.m.find_session(f"gemini:{sid}")[0], "gemini")

    def test_agy_history_falls_back_to_immutable_read_only_sqlite(self):
        conversations = self.m.AGY_DIR / "conversations"
        conversations.mkdir(parents=True)
        dbpath = conversations / "11111111-2222-3333-4444-555555555555.db"
        db = sqlite3.connect(dbpath)
        db.execute("create table steps (idx integer primary key, step_type integer, step_payload blob)")
        db.execute("insert into steps values (0, 14, ?)", (b"\x00Read from immutable storage",))
        db.commit()
        db.close()

        original_connect = sqlite3.connect
        calls = []

        class FailFirstQuery:
            def __init__(self, connection):
                self.connection = connection

            def execute(self, *args):
                self.connection.close()
                raise sqlite3.OperationalError("auxiliary lock file unavailable")

            def close(self):
                self.connection.close()

        def connect(database, **kwargs):
            calls.append(database)
            if "immutable=1" not in database:
                return FailFirstQuery(original_connect(database, **kwargs))
            return original_connect(database, **kwargs)

        self.m.sqlite3.connect = connect
        try:
            parsed = self.m.parse_agy(str(dbpath))
        finally:
            self.m.sqlite3.connect = original_connect
        self.assertEqual([e["text"] for e in parsed["events"]], ["Read from immutable storage"])
        self.assertEqual(len(calls), 2)
        self.assertIn("mode=ro", calls[0])
        self.assertIn("immutable=1", calls[1])

    def test_agy_uri_escapes_special_path_characters(self):
        conversations = self.m.AGY_DIR / "conversations"
        conversations.mkdir(parents=True)
        dbpath = conversations / "11111111-2222-3333-4444-555555555555#?.db"
        db = sqlite3.connect(dbpath)
        db.execute("create table steps (idx integer primary key, step_type integer, step_payload blob)")
        db.execute("insert into steps values (0, 14, ?)", (b"\x00safe path",))
        db.commit()
        db.close()

        parsed = self.m.parse_agy(str(dbpath))
        self.assertEqual(parsed["events"][0]["text"], "safe path")

    def test_agy_does_not_use_immutable_for_wal_sidecars(self):
        conversations = self.m.AGY_DIR / "conversations"
        conversations.mkdir(parents=True)
        dbpath = conversations / "11111111-2222-3333-4444-555555555555.db"
        dbpath.touch()
        Path(f"{dbpath}-wal").write_bytes(b"active")
        original_connect = sqlite3.connect
        calls = []

        def connect(database, **kwargs):
            calls.append(database)
            raise sqlite3.OperationalError("active WAL cannot be read")

        self.m.sqlite3.connect = connect
        try:
            self.m.parse_agy(str(dbpath))
        finally:
            self.m.sqlite3.connect = original_connect
        self.assertEqual(len(calls), 1)
        self.assertNotIn("immutable=1", calls[0])

    def test_agy_connection_closes_when_iteration_fails(self):
        conversations = self.m.AGY_DIR / "conversations"
        conversations.mkdir(parents=True)
        dbpath = conversations / "11111111-2222-3333-4444-555555555555.db"
        dbpath.touch()

        class BrokenRows:
            def __iter__(self):
                raise sqlite3.DatabaseError("corrupt page")

        class TrackingConnection:
            closed = False

            def execute(self, *_):
                return BrokenRows()

            def close(self):
                self.closed = True

        connection = TrackingConnection()
        original_connect = sqlite3.connect
        self.m.sqlite3.connect = lambda *args, **kwargs: connection
        try:
            self.m.parse_agy(str(dbpath))
        finally:
            self.m.sqlite3.connect = original_connect
        self.assertTrue(connection.closed)

    def test_agy_keeps_short_messages_and_first_model(self):
        conversations = self.m.AGY_DIR / "conversations"
        conversations.mkdir(parents=True)
        dbpath = conversations / "11111111-2222-3333-4444-555555555555.db"
        db = sqlite3.connect(dbpath)
        db.execute("create table steps (idx integer primary key, step_type integer, step_payload blob)")
        db.execute("insert into steps values (0, 14, ?)", (b"\x00ok",))
        db.execute("insert into steps values (1, 15, ?)", (b"\x00continue",))
        db.execute("insert into steps values (2, 1, ?)", (b"\x00gemini-first-model",))
        db.execute("insert into steps values (3, 14, ?)", (b"\x00Please use gemini-other-model",))
        db.commit()
        db.close()

        parsed = self.m.parse_agy(str(dbpath))
        self.assertEqual([e["text"] for e in parsed["events"]], ["ok", "continue", "Please use gemini-other-model"])
        self.assertEqual(parsed["model"], "gemini-first-model")

    def test_agy_decodes_real_protobuf_message_fields_and_workspace(self):
        conversations = self.m.AGY_DIR / "conversations"
        conversations.mkdir(parents=True)
        dbpath = conversations / "11111111-2222-3333-4444-555555555555.db"

        def varint(value):
            out = bytearray()
            while value > 127:
                out.append((value & 127) | 128)
                value >>= 7
            out.append(value)
            return bytes(out)

        def string_field(number, value):
            value = value.encode() if isinstance(value, str) else value
            return varint(number << 3 | 2) + varint(len(value)) + value

        user = string_field(19, string_field(2, "Pregunta real") +
                            string_field(12, "file:///tmp/gemini%20workspace"))
        agent = string_field(20, string_field(1, "Respuesta real"))
        db = sqlite3.connect(dbpath)
        db.execute("create table steps (idx integer primary key, step_type integer, step_payload blob)")
        db.execute("insert into steps values (0, 14, ?)", (user,))
        db.execute("insert into steps values (1, 15, ?)", (agent,))
        db.commit()
        db.close()

        parsed = self.m.parse_agy(str(dbpath))
        self.assertEqual(parsed["cwd"], "/tmp/gemini workspace")
        self.assertEqual(parsed["title"], "Pregunta real")
        self.assertEqual([e["text"] for e in parsed["events"]], ["Pregunta real", "Respuesta real"])
        self.assertNotIn("*", parsed["events"][0]["text"])

    def test_session_without_cwd_is_not_matched_to_server_cwd(self):
        conversations = self.m.AGY_DIR / "conversations"
        conversations.mkdir(parents=True)
        dbpath = conversations / "11111111-2222-3333-4444-555555555555.db"
        db = sqlite3.connect(dbpath)
        db.execute("create table steps (idx integer primary key, step_type integer, step_payload blob)")
        db.commit()
        db.close()

        self.assertEqual(self.m.session_candidates("gemini", time.time(), os.getcwd()), [])

    def test_gemini_cache_invalidates_for_metadata_and_wal(self):
        conversations = self.m.AGY_DIR / "conversations"
        conversations.mkdir(parents=True)
        dbpath = conversations / "11111111-2222-3333-4444-555555555555.db"
        db = sqlite3.connect(dbpath)
        db.execute("create table steps (idx integer primary key, step_type integer, step_payload blob)")
        db.commit()
        db.close()
        cache = self.m.AGY_DIR / "cache"
        cache.mkdir()
        metadata = cache / "conversation_metadata.json"
        sid = dbpath.stem
        metadata.write_text(json.dumps({"conversations": {sid: {"summary": {"Title": "Old"}}}}))

        first = self.m.parsed("gemini", str(dbpath))
        metadata.write_text(json.dumps({"conversations": {sid: {"summary": {"Title": "New title"}}}}))
        second = self.m.parsed("gemini", str(dbpath))
        self.assertEqual(first["title"], "Old")
        self.assertEqual(second["title"], "New title")

        Path(f"{dbpath}-wal").write_bytes(b"active")
        self.assertIsNot(self.m.parsed("gemini", str(dbpath)), second)

    def test_empty_xdg_values_use_home_fallback(self):
        old_config = os.environ["XDG_CONFIG_HOME"]
        old_state = os.environ["XDG_STATE_HOME"]
        old_cwd = os.getcwd()
        work = self.tmp / "work"
        work.mkdir()
        os.environ["XDG_CONFIG_HOME"] = ""
        os.environ["XDG_STATE_HOME"] = ""
        os.chdir(work)
        try:
            spec = importlib.util.spec_from_file_location("adrar_empty_xdg", ROOT / "adrar.py")
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            self.assertEqual(module.CONF_DIR, self.tmp / ".config" / "adrar")
            self.assertEqual(module.STATE_DIR, self.tmp / ".local" / "state" / "adrar")
            module.get_token()
            self.assertTrue(module.TOKEN_FILE.exists())
            self.assertFalse((work / "adrar" / "token").exists())
        finally:
            os.chdir(old_cwd)
            os.environ["XDG_CONFIG_HOME"] = old_config
            os.environ["XDG_STATE_HOME"] = old_state

    def test_gemini_rejects_auto_after_another_mode(self):
        for args in ("--mode plan --mode auto", "--mode=plan --mode auto", "--mode plan --mode=auto"):
            with self.subTest(args=args), self.assertRaisesRegex(ValueError, "auto mode"):
                self.m.launch("gemini", str(self.tmp), args)

    def test_gemini_resume_and_dangerous_flag_are_explicit(self):
        sid = "11111111-2222-3333-4444-555555555555"
        self.assertEqual(self.m.resume_args("gemini", f"gemini:{sid}"), f"--conversation {sid}")
        with self.assertRaisesRegex(ValueError, "dangerously"):
            self.m.launch("gemini", str(self.tmp), "--dangerously-skip-permissions")

    def test_gemini_launch_uses_agy_and_declared_options(self):
        calls = []
        original_tmux = self.m.tmux
        self.m.tmux = lambda *args, **kwargs: calls.append(args) or SimpleNamespace(returncode=0, stderr="", stdout="")
        try:
            name = self.m.launch("gemini", str(self.tmp), "", "gemini-4-hydrogen-high", "high")
        finally:
            self.m.tmux = original_tmux
        self.assertTrue(name.startswith("adrar-gemini-"))
        command = calls[0][-1]
        self.assertIn("agy --mode accept-edits --model gemini-4-hydrogen-high --effort high", command)
        self.assertNotIn("dangerously", command)


if __name__ == "__main__":
    unittest.main()

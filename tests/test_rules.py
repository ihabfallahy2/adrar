import hashlib, importlib.util, json, os, re, shlex, shutil, stat, subprocess, sys, tempfile, time, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def sh(*a, cwd=None):
    subprocess.run(a, cwd=cwd, check=True, capture_output=True)


def sh_out(*a, cwd=None):
    return subprocess.run(a, cwd=cwd, check=True, capture_output=True, text=True).stdout.strip()


class Rules(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        (self.tmp / "bin").mkdir()
        for c in ("claude", "codex", "agy"):
            f = self.tmp / "bin" / c
            f.write_text("#!/bin/sh\n")
            f.chmod(f.stat().st_mode | stat.S_IEXEC)
        self.env = {"HOME": str(self.tmp), "XDG_CONFIG_HOME": str(self.tmp / "cfg"), "XDG_STATE_HOME": str(self.tmp / "st"),
                    "PATH": f"{self.tmp / 'bin'}:{os.environ['PATH']}", "SHELL": "/bin/sh"}
        self.old = {k: os.environ.get(k) for k in self.env}
        os.environ.update(self.env)
        spec = importlib.util.spec_from_file_location("adrar_rules", ROOT / "adrar.py")
        self.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.m)
        self.repo = self.tmp / "repo"
        self.repo.mkdir()
        sh("git", "init", "-q", "-b", "main", cwd=self.repo)
        sh("git", "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "--allow-empty", "-m", "i", cwd=self.repo)
        sh("git", "remote", "add", "origin", "git@example.com:octo-dev/app.git", cwd=self.repo)

    def tearDown(self):
        for k, v in self.old.items():
            os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_normalize_remote(self):
        n = self.m.normalize_remote
        want = "example.com/octo-dev/app"
        for u in ("git@example.com:octo-dev/app.git", "https://example.com/octo-dev/app.git", "https://user:tok@Example.com/octo-dev/app/",
                  "ssh://git@example.com:2222/octo-dev/app.git", "https://example.com/octo-dev/app"):
            self.assertEqual(n(u), want, u)
        self.assertIsNone(n(""))
        self.assertIsNone(n("/just/a/path"))

    def test_project_key_and_worktrees(self):
        m = self.m
        self.assertEqual(m.project_key(str(self.repo)), "git:example.com/octo-dev/app")
        wt = self.tmp / "wt"
        sh("git", "worktree", "add", "-q", "-b", "x", str(wt), cwd=self.repo)
        self.assertEqual(m.project_key(str(wt)), m.project_key(str(self.repo)))
        sh("git", "remote", "remove", "origin", cwd=self.repo)
        m._common.clear()
        self.assertEqual(m.project_key(str(self.repo)), "path:" + os.path.realpath(self.repo))
        self.assertEqual(m.project_key(str(wt)), "path:" + os.path.realpath(self.repo))
        self.assertIsNone(m.project_key(str(self.tmp / "bin")))

    def test_merge_levels(self):
        m = self.m
        g, p = m.rules_clean({}, "G"), m.rules_clean({}, "P")
        self.assertEqual(m.rules_merge(g, p)["rules"], {"global": "G", "project": "P", "local": ""})
        self.assertEqual(m.rules_merge(g, None)["rules"]["project"], "")
        self.assertNotIn("policy", m.rules_merge(g, p))

    def test_render(self):
        m = self.m
        self.assertEqual(m.rules_render(m.rules_merge(m.rules_clean({}, ""), None)), "")
        t = m.rules_render(m.rules_merge(m.rules_clean({"stop_at": "release", "deploy": "", "notify": "post it"}, "be kind"),
                                         m.rules_clean({}, "use tabs")))
        self.assertIn("stop once the release is published", t)
        self.assertIn("do not deploy", t)
        self.assertIn("post it", t)
        self.assertLess(t.index("## Project rules"), t.index("## Global rules"))      # priority order
        self.assertIn(m.RULES_PRECEDENCE, t)

    def test_restart_flag(self):
        m = self.m
        g = m.rules_clean({}, "")
        self.assertEqual(m.rules_render(m.rules_merge(g, None)), "")                      # off: nothing
        t = m.rules_render(m.rules_merge(g, None, None, True))
        self.assertIn("## Restart\n" + m.RULES_RESTART, t)
        self.assertNotIn(m.RULES_PRECEDENCE, t)
        self.assertIn("## Restart", m.rules_set_restart(True)["text"])
        self.assertIs(m.rules_load()["restart"], True)
        m.rules_save("global", None, None, "be kind")                                      # saving rules keeps the flag
        self.assertIs(m.rules_load()["restart"], True)
        self.assertNotIn("## Restart", m.rules_set_restart(False)["text"])
        with self.assertRaises(ValueError):
            m.rules_set_restart("yes")

    def test_validation(self):
        m = self.m
        for pol, rules in (({"stop_at": "ship"}, ""), ({"deploy": 3}, ""), ({}, 5), ("x", ""), ({}, "x" * (m.RULES_MAX + 1)),
                           ({"notify": "x" * (m.RULES_FIELD_MAX + 1)}, "")):
            with self.assertRaises(ValueError):
                m.rules_clean(pol, rules)
        self.assertEqual(m.rules_clean({"stop_at": ""}, ""), {"rules": ""})

    def test_save_load_permissions_and_inheritance(self):
        m = self.m
        m.rules_save("global", None, {"stop_at": "release"}, "G rule")
        info = m.rules_save("project", str(self.repo), {"deploy": "run make ship"}, "P rule")
        self.assertEqual(oct(m.RULES_FILE.stat().st_mode & 0o777), "0o600")
        self.assertIn("stop once the release is published", info["global"]["rules"])      # deprecated policy became Markdown
        self.assertIn("Deploy: run make ship", info["effective"]["rules"]["project"])
        self.assertNotIn("policy", info["global"])
        self.assertNotIn("policy", json.loads(m.RULES_FILE.read_text())["global"])
        self.assertEqual(info["project"]["key"], "git:example.com/octo-dev/app")
        self.assertEqual(info["delivery"], {"claude": "system", "codex": "system", "gemini": "message"})
        self.assertEqual(list(self.repo.iterdir()), [self.repo / ".git"])
        info = m.rules_save("project", str(self.repo), {}, "")           # an empty project layer is removed
        self.assertEqual(json.loads(m.RULES_FILE.read_text())["projects"], {})
        with self.assertRaises(ValueError):
            m.rules_save("project", str(self.tmp / "bin"), {}, "x")
        with self.assertRaises(ValueError):
            m.rules_save("other", None, {}, "")

    def launch_argv(self, agent, args=""):
        seen = []
        self.m.tmux = lambda *a, **k: (seen.append(a), subprocess.CompletedProcess(a, 0, "", ""))[1]
        self.m.launch(agent, str(self.repo), args)
        argv = shlex.split(seen[0][-1].split("; exec")[0])
        # rules travel in a file the login shell reads: resolve "$(cat -- 'file')" back to its text
        return [Path(re.fullmatch(r"\$\(cat -- '?([^']+?)'?\)", a).group(1)).read_text(encoding="utf-8")
                if a.startswith("$(cat -- ") else a for a in argv]

    def test_long_rules_stay_out_of_the_command(self):
        m = self.m
        m.rules_save("global", None, {}, "r" * m.RULES_MAX)
        m.rules_save("project", str(self.repo), {}, "p" * m.RULES_MAX)
        seen = []
        m.tmux = lambda *a, **k: (seen.append(a), subprocess.CompletedProcess(a, 0, "", ""))[1]
        for a in ("claude", "codex", "gemini"):
            seen.clear()
            m.launch(a, str(self.repo), "")
            self.assertLess(len(seen[0][-1]), 2000)                     # tmux refuses commands over ~16 KB
        files = list(m.RULES_RUN_DIR.glob("*.txt"))
        self.assertEqual(len(files), 3)
        self.assertTrue(all(f.stat().st_mode & 0o777 == 0o600 for f in files))

    def test_no_rules_no_injection(self):
        for a in ("claude", "codex", "gemini"):
            argv = self.launch_argv(a)
            for bad in ("--append-system-prompt", "developer_instructions", "-i"):
                self.assertFalse(any(x.startswith(bad) for x in argv), (a, argv))

    def test_injection_per_agent(self):
        m = self.m
        m.rules_save("global", None, {"stop_at": "pr"}, 'quote " and \'single\' $HOME\nline2')
        text = m.rules_info(str(self.repo))["text"]
        argv = self.launch_argv("claude")
        self.assertEqual(argv[argv.index("--append-system-prompt") + 1], text)
        argv = self.launch_argv("codex", "resume 11111111-2222")
        v = argv[argv.index("-c") + 1]
        self.assertTrue(v.startswith("developer_instructions="))
        self.assertEqual(json.loads(v.split("=", 1)[1]), text)                 # valid TOML basic string
        self.assertEqual(argv[-2:], ["resume", "11111111-2222"])
        argv = self.launch_argv("gemini")
        self.assertIn(text, argv[argv.index("-i") + 1])
        self.assertEqual(argv[argv.index("--mode") + 1], m.AGY_SAFE_MODE)
        # agy: never into a resumed conversation or over the user's own prompt
        self.assertNotIn("-i", self.launch_argv("gemini", "--conversation abcdefgh"))
        # the user's own flag is not duplicated
        argv = self.launch_argv("claude", "--append-system-prompt mine")
        self.assertEqual(argv.count("--append-system-prompt"), 1)
        self.assertIn("mine", argv)

    SID = "11111111-2222-3333-4444-555555555555"

    def test_three_level_precedence(self):
        m = self.m
        g, p, l = m.rules_clean({}, "G"), m.rules_clean({}, "P"), m.rules_clean({}, "L")
        t = m.rules_render(m.rules_merge(g, p, l))
        self.assertLess(t.index("## Chat rules"), t.index("## Project rules"))
        self.assertLess(t.index("## Project rules"), t.index("## Global rules"))
        self.assertIn("If rules conflict, chat rules override project rules, which override global rules.", t)
        self.assertNotIn(m.RULES_PRECEDENCE, m.rules_render(m.rules_merge(g, None)))           # one level: nothing to resolve
        self.assertEqual(m.rules_render(m.rules_merge(m.rules_clean({}, ""), None, m.rules_clean({}, ""))), "")

    def test_policy_migration_on_load_and_save(self):
        m = self.m
        m.RULES_FILE.parent.mkdir(parents=True, exist_ok=True)
        m.RULES_FILE.write_text(json.dumps({"version": 1, "global": {"policy": {"stop_at": "pr", "deploy": "", "notify": "say hi"}, "rules": "G"},
                                            "projects": {"git:example.com/octo-dev/app": {"policy": {"deploy": "make ship"}, "rules": ""}}}))
        d = m.rules_load()
        lines = m.rules_policy_lines({"stop_at": "pr", "deploy": "", "notify": "say hi"})
        self.assertEqual(d["global"], {"rules": "\n".join(lines + ["G"])})
        self.assertTrue(d["global"]["rules"].startswith("Delivery: follow issue"))
        self.assertEqual(d["projects"]["git:example.com/octo-dev/app"], {"rules": "Deploy: make ship"})
        info = m.rules_save("global", None, None, d["global"]["rules"])        # the next save drops the policy for good
        self.assertEqual(json.loads(m.RULES_FILE.read_text())["global"], {"rules": d["global"]["rules"]})
        self.assertEqual(json.loads(m.RULES_FILE.read_text())["projects"]["git:example.com/octo-dev/app"], {"rules": "Deploy: make ship"})
        self.assertEqual(info["global"]["rules"], d["global"]["rules"])
        # a migrated layer too long for the cap is cut, not lost
        m.RULES_FILE.write_text(json.dumps({"global": {"policy": {"stop_at": "pr"}, "rules": "x" * m.RULES_MAX}}))
        self.assertEqual(len(m.rules_load()["global"]["rules"]), m.RULES_MAX)

    def test_local_stored_by_conversation_id(self):
        m = self.m
        key = "claude:" + self.SID
        with self.assertRaises(ValueError):
            m.rules_save("local", str(self.repo), {}, "x")                                        # no conversation id yet
        m.rules_save("global", None, {}, "G")
        info = m.rules_save("local", str(self.repo), {}, "chat rule", session=key)
        self.assertEqual(info["local"]["key"], key)
        self.assertEqual(info["effective"]["rules"]["local"], "chat rule")
        self.assertEqual(oct(m.RULES_FILE.stat().st_mode & 0o777), "0o600")
        d = json.loads(m.RULES_FILE.read_text())
        self.assertEqual(list(d["locals"]), [key])
        self.assertEqual(d["global"]["rules"], "G")                                             # other layers untouched
        other = m.rules_info(str(self.repo), "claude:" + "9" * 12, chat=True)
        self.assertEqual(other["effective"]["rules"]["local"], "")                              # another conversation: no local
        self.assertIsNone(m.rules_info(str(self.repo))["local"])
        self.assertEqual(m.rules_info(str(self.repo), None, chat=True)["local"]["key"], None)
        m.rules_save("local", str(self.repo), {}, "", session=key)                              # empty removes it
        self.assertEqual(json.loads(m.RULES_FILE.read_text())["locals"], {})

    def test_local_cap_and_prune(self):
        m = self.m
        m.RULES_LOCAL_MAX = 3
        for i in range(4):
            m.rules_save("local", None, {}, f"r{i}", session=f"claude:conv-{i}-xxxxxxxx")
            d = json.loads(m.RULES_FILE.read_text())
            d["locals"][f"claude:conv-{i}-xxxxxxxx"]["ts"] = time.time() - 1000 + i
            m.RULES_FILE.write_text(json.dumps(d))
        self.assertEqual(sorted(json.loads(m.RULES_FILE.read_text())["locals"]), [f"claude:conv-{i}-xxxxxxxx" for i in (1, 2, 3)])
        d = json.loads(m.RULES_FILE.read_text())
        d["locals"]["claude:conv-1-xxxxxxxx"]["ts"] = 1       # long unused
        m.RULES_FILE.write_text(json.dumps(d))
        m.rules_save("local", None, {}, "new", session="claude:conv-9-xxxxxxxx")
        self.assertNotIn("claude:conv-1-xxxxxxxx", json.loads(m.RULES_FILE.read_text())["locals"])

    def test_old_rules_json_still_loads(self):
        m = self.m
        m.RULES_FILE.parent.mkdir(parents=True, exist_ok=True)
        m.RULES_FILE.write_text(json.dumps({"version": 1, "global": {"policy": {"stop_at": "pr"}, "rules": "G"}, "projects": {}}))
        info = m.rules_info(str(self.repo), "claude:" + self.SID, chat=True)
        self.assertIn("stop once the pull request is open", info["effective"]["rules"]["global"])
        self.assertEqual(m.rules_load()["locals"], {})
        m.rules_save("project", str(self.repo), {"deploy": "x"}, "")
        self.assertTrue(json.loads(m.RULES_FILE.read_text())["global"]["rules"].endswith("G"))

    def test_restore_and_resume_include_local(self):
        m = self.m
        key = "claude:" + self.SID
        m.rules_save("global", None, {}, "G rule")
        m.rules_save("local", str(self.repo), {}, "chat only rule", session=key)
        argv = self.launch_argv("claude", f"--resume {self.SID}")                                # resume from the UI: derived from the args
        text = argv[argv.index("--append-system-prompt") + 1]
        self.assertIn("chat only rule", text)
        self.assertIn("G rule", text)
        self.assertNotIn("chat only rule", "\n".join(self.launch_argv("claude")))               # a new chat does not get them
        self.assertNotIn("chat only rule", "\n".join(self.launch_argv("claude", "--resume 99999999-0000")))
        m.rules_save("local", str(self.repo), {}, "codex chat rule", session="codex:" + self.SID)
        argv = self.launch_argv("codex", f"resume {self.SID}")
        self.assertIn("codex chat rule", json.loads(argv[argv.index("-c") + 1].split("=", 1)[1]))
        # restore_open passes the conversation explicitly
        seen = []
        m.tmux = lambda *a, **k: (seen.append(a), subprocess.CompletedProcess(a, 0, "", ""))[1]
        m.list_terminals = lambda: []
        m.write_open([{"name": "x", "agent": "claude", "cwd": str(self.repo), "session": key, "ts": time.time()}])
        self.assertEqual(len(m.restore_open()), 1)
        cmd = [a for a in seen if a and a[0] == "new-session"][0][-1]
        self.assertIn("--append-system-prompt", cmd)
        text = Path(re.search(r"cat -- '?([^' )]+)", cmd).group(1)).read_text()
        self.assertIn("chat only rule", text)
        # agy takes rules only as a first message, skipped on resume: nothing is injected, local included
        m.rules_save("local", str(self.repo), {}, "agy rule", session="gemini:" + self.SID)
        self.assertNotIn("-i", self.launch_argv("gemini", f"--conversation {self.SID}"))

    def test_message_into_the_chat_on_save_and_clear(self):
        m = self.m
        said = []
        m.send_text = lambda name, text, enter=True: said.append((name, text))
        t = {"name": m.PREFIX + "claude-x", "agent": "claude", "dead": False, "working": False, "attention": False}
        m.rules_save("global", None, {}, "G")
        info = m.rules_save("local", str(self.repo), {"stop_at": "pr"}, "be brief", session="claude:" + self.SID)     # deprecated policy still accepted
        self.assertEqual(m.rules_tell(t, m.rules_chat_message(info["local"])), "")
        self.assertEqual(said[0][0], t["name"])
        for part in ("Rules for this chat updated (adrar)", "be brief", "stop once the pull request is open", m.RULES_PRECEDENCE):
            self.assertIn(part, said[0][1])
        self.assertNotIn("\nG", said[0][1])
        said.clear()
        self.assertEqual(m.rules_tell(t, m.rules_chat_message(None)), "")
        self.assertIn("removed", said[0][1])
        said.clear()
        for k, v, why in (("working", True, "busy"), ("attention", True, "attention"), ("dead", True, "gone")):
            self.assertEqual(m.rules_tell({**t, k: v}, "x"), why)
        self.assertEqual(said, [])                                                              # nothing sent to a busy agent

    def test_refusals_stay(self):
        self.m.rules_save("global", None, {"stop_at": "pr"}, "x")
        with self.assertRaises(ValueError):
            self.m.launch("claude", str(self.repo), "--dangerously-skip-permissions")
        with self.assertRaises(ValueError):
            self.m.launch("gemini", str(self.repo), "--mode auto")

    # ---- the CLIs' own rule files (#160)
    def native_env(self):
        self.codex = self.tmp / "codex-home"
        os.environ["CODEX_HOME"] = str(self.codex)
        self.addCleanup(os.environ.pop, "CODEX_HOME", None)
        (self.tmp / ".claude").mkdir(exist_ok=True)
        (self.tmp / ".claude" / "CLAUDE.md").write_text("user claude\n")
        (self.repo / "AGENTS.md").write_text("repo agents\n")
        (self.repo / "CLAUDE.md").write_text("repo claude\n")
        sh("git", "add", "AGENTS.md", "CLAUDE.md", cwd=self.repo)
        (self.repo / ".gitignore").write_text("CLAUDE.local.md\n")

    def nfile(self, fid):
        return next(f for a in self.m.native_files(str(self.repo))["agents"] for f in a["files"] if f["id"] == fid)

    def test_native_listing_per_agent(self):
        self.native_env()
        r = self.m.native_files(str(self.repo))
        self.assertEqual([a["id"] for a in r["agents"]], ["claude", "codex", "gemini"])
        ids = {a["id"]: [f["id"] for f in a["files"]] for a in r["agents"]}
        self.assertEqual(ids["claude"], ["claude-user", "claude-repo", "claude-local"])
        self.assertEqual(ids["codex"], ["codex-user", "codex-repo", "codex-override"])
        self.assertEqual(ids["gemini"], ["gemini-user", "gemini-user-agents", "gemini-repo", "gemini-repo-agents"])
        u = self.nfile("claude-user")
        self.assertTrue(u["exists"] and u["editable"])
        self.assertEqual((u["content"], u["size"], u["label"]), ("user claude\n", 12, "~/.claude/CLAUDE.md"))
        self.assertEqual(u["hash"], hashlib.sha256(b"user claude\n").hexdigest())
        self.assertFalse(self.nfile("codex-user")["exists"])                       # CODEX_HOME is respected, file missing
        self.assertTrue(self.nfile("codex-user")["editable"])                      # and can be created
        self.assertEqual(self.nfile("codex-repo")["content"], "repo agents\n")
        self.assertNotIn(str(self.tmp), json.dumps(r))                             # no absolute path reaches the client
        self.assertFalse(self.m.native_files(str(self.tmp / "bin"))["repo"])

    def test_native_editable_vs_readonly(self):
        self.native_env()
        for fid in ("claude-repo", "codex-repo", "gemini-repo-agents", "codex-override"):
            f = self.nfile(fid)
            self.assertFalse(f["editable"], fid)
            self.assertEqual((f["kind"], f["why"]), ("repo", "tracked"))
        loc = self.nfile("claude-local")
        self.assertEqual((loc["kind"], loc["editable"]), ("local", True))          # ignored by git: the user's own
        (self.repo / ".gitignore").write_text("")                                  # not ignored: treated as a repo file
        self.assertEqual((self.nfile("claude-local")["kind"], self.nfile("claude-local")["editable"]), ("repo", False))
        (self.repo / ".gitignore").write_text("CLAUDE.local.md\n")
        (self.repo / "CLAUDE.local.md").write_text("x")
        sh("git", "add", "-f", "CLAUDE.local.md", cwd=self.repo)                   # ignored but tracked anyway: a repo file
        self.assertFalse(self.nfile("claude-local")["editable"])
        with self.assertRaises(PermissionError):
            self.m.native_save("claude-repo", str(self.repo), "x", hashlib.sha256(b"repo claude\n").hexdigest())
        self.assertEqual((self.repo / "CLAUDE.md").read_text(), "repo claude\n")

    def test_native_save_rules(self):
        self.native_env()
        m, cwd = self.m, str(self.repo)
        with self.assertRaises(ValueError):
            m.native_save("../../etc/passwd", cwd, "x", "")                        # not in the allowlist
        with self.assertRaises(ValueError):
            m.native_save("claude-user/../x", cwd, "x", "")
        with self.assertRaises(ValueError):
            m.native_save("claude-user", cwd, "x" * (m.NATIVE_MAX + 1), hashlib.sha256(b"user claude\n").hexdigest())
        path = self.tmp / ".claude" / "CLAUDE.md"
        path.chmod(0o640)
        h = hashlib.sha256(b"user claude\n").hexdigest()
        with self.assertRaises(m.NativeConflict) as c:                              # stale hash
            m.native_save("claude-user", cwd, "new\n", "0" * 64)
        self.assertEqual(c.exception.current["hash"], h)
        self.assertEqual(path.read_text(), "user claude\n")
        r = m.native_save("claude-user", cwd, "new\n", h)
        self.assertEqual((path.read_text(), r["content"]), ("new\n", "new\n"))
        self.assertEqual(oct(path.stat().st_mode & 0o777), "0o640")               # mode preserved
        self.assertEqual([f.name for f in path.parent.iterdir()], ["CLAUDE.md"])  # no temp file left
        with self.assertRaises(m.NativeConflict):                                   # creating needs an empty hash and the file absent
            m.native_save("claude-user", cwd, "z", "")
        r = m.native_save("codex-user", cwd, "codex rules\n", "")                 # create (the directory too)
        self.assertEqual((self.codex / "AGENTS.md").read_text(), "codex rules\n")
        self.assertEqual(oct((self.codex / "AGENTS.md").stat().st_mode & 0o777), "0o644")
        with self.assertRaises(m.NativeConflict):
            m.native_save("codex-user", cwd, "again", "")
        m.native_save("claude-local", cwd, "mine\n", "")                           # ignored repo file: created
        self.assertEqual((self.repo / "CLAUDE.local.md").read_text(), "mine\n")
        self.assertEqual(sh_out("git", "status", "--porcelain", "--", "CLAUDE.local.md", cwd=self.repo), "")

    def test_native_symlink_escape_refused(self):
        self.native_env()
        outside = self.tmp / "outside.md"
        outside.write_text("secret\n")
        (self.tmp / ".claude" / "CLAUDE.md").unlink()
        (self.tmp / ".claude" / "CLAUDE.md").symlink_to(outside)
        f = self.nfile("claude-user")
        self.assertEqual((f["editable"], f["why"], f["content"]), (False, "symlink", ""))   # not even read
        with self.assertRaises(PermissionError):
            self.m.native_save("claude-user", str(self.repo), "pwn", hashlib.sha256(b"secret\n").hexdigest())
        self.assertEqual(outside.read_text(), "secret\n")
        (self.repo / "CLAUDE.local.md").symlink_to(outside)                        # same for an ignored repo file
        self.assertEqual(self.nfile("claude-local")["why"], "symlink")
        with self.assertRaises(PermissionError):
            self.m.native_save("claude-local", str(self.repo), "pwn", hashlib.sha256(b"secret\n").hexdigest())
        self.assertEqual(outside.read_text(), "secret\n")
        link = self.tmp / ".claude" / "CLAUDE.md"                                  # a link to another file in the same folder is fine
        link.unlink()
        (self.tmp / ".claude" / "real.md").write_text("r\n")
        link.symlink_to("real.md")
        self.assertTrue(self.nfile("claude-user")["editable"])
        self.m.native_save("claude-user", str(self.repo), "w\n", hashlib.sha256(b"r\n").hexdigest())
        self.assertEqual((self.tmp / ".claude" / "real.md").read_text(), "w\n")
        self.assertTrue(link.is_symlink())

    def test_native_local_link_to_tracked_file_is_read_only(self):
        self.native_env()
        (self.repo / "CLAUDE.md").write_text("team\n")
        subprocess.run(["git", "add", "CLAUDE.md"], cwd=self.repo, check=True, capture_output=True)
        if (self.repo / "CLAUDE.local.md").exists():
            (self.repo / "CLAUDE.local.md").unlink()
        (self.repo / "CLAUDE.local.md").symlink_to("CLAUDE.md")                    # ignored name, tracked target
        f = self.nfile("claude-local")
        self.assertEqual((f["kind"], f["editable"]), ("repo", False))
        with self.assertRaises(PermissionError):
            self.m.native_save("claude-local", str(self.repo), "pwn\n", hashlib.sha256(b"team\n").hexdigest())
        self.assertEqual((self.repo / "CLAUDE.md").read_text(), "team\n")

    def test_policy_in_api_shape_and_preview_fields(self):
        info = self.m.rules_info(str(self.repo))
        self.assertEqual(info["precedence"], self.m.RULES_PRECEDENCE)
        self.assertIn("Acknowledge", info["agyIntro"])
        self.assertNotIn("overrides", info)


if __name__ == "__main__":
    unittest.main()

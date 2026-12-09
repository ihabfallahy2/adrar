import importlib.util, json, os, re, shlex, shutil, stat, subprocess, sys, tempfile, time, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def sh(*a, cwd=None):
    subprocess.run(a, cwd=cwd, check=True, capture_output=True)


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
        spec = importlib.util.spec_from_file_location("atlas_command_rules", ROOT / "atlas_command.py")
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

    def test_merge_field_by_field(self):
        m = self.m
        g = m.rules_clean({"stop_at": "release", "deploy": "", "notify": "announce"}, "G")
        p = m.rules_clean({"stop_at": "develop", "notify": ""}, "P")
        e = m.rules_merge(g, p)
        self.assertEqual(e["policy"], {"stop_at": "develop", "deploy": "", "notify": ""})
        self.assertEqual(e["rules"], {"global": "G", "project": "P", "local": ""})
        self.assertEqual(m.rules_merge(g, None)["policy"]["stop_at"], "release")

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

    def test_validation(self):
        m = self.m
        for pol, rules in (({"stop_at": "ship"}, ""), ({"deploy": 3}, ""), ({}, 5), ("x", ""), ({}, "x" * (m.RULES_MAX + 1)),
                           ({"notify": "x" * (m.RULES_FIELD_MAX + 1)}, "")):
            with self.assertRaises(ValueError):
                m.rules_clean(pol, rules)
        self.assertEqual(m.rules_clean({"stop_at": ""}, "")["policy"]["stop_at"], None)

    def test_save_load_permissions_and_inheritance(self):
        m = self.m
        m.rules_save("global", None, {"stop_at": "release"}, "G rule")
        info = m.rules_save("project", str(self.repo), {"deploy": "run make ship"}, "P rule")
        self.assertEqual(oct(m.RULES_FILE.stat().st_mode & 0o777), "0o600")
        self.assertEqual(info["effective"]["policy"]["stop_at"], "release")
        self.assertEqual(info["effective"]["policy"]["deploy"], "run make ship")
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

    def test_three_level_merge_precedence_and_overrides(self):
        m = self.m
        g = m.rules_clean({"stop_at": "deploy", "deploy": "ship it", "notify": "g note"}, "G")
        p = m.rules_clean({"stop_at": "release"}, "P")
        l = m.rules_clean({"stop_at": "pr", "notify": ""}, "L")
        e = m.rules_merge(g, p, l)
        self.assertEqual(e["policy"], {"stop_at": "pr", "deploy": "ship it", "notify": ""})
        self.assertEqual(m.rules_merge(g, p, None)["policy"]["stop_at"], "release")
        self.assertEqual(m.rules_merge(g, None, m.rules_clean({}, ""))["policy"]["stop_at"], "deploy")   # unset inherits
        t = m.rules_render(e)
        self.assertLess(t.index("## Chat rules"), t.index("## Project rules"))
        self.assertLess(t.index("## Project rules"), t.index("## Global rules"))
        self.assertIn("If rules conflict, chat rules override project rules, which override global rules.", t)
        self.assertNotIn(m.RULES_PRECEDENCE, m.rules_render(m.rules_merge(g, None)))           # one level: nothing to resolve
        ov = {(o["field"], o["by"], o["over"]) for o in m.rules_overrides(g, p, l)}
        self.assertEqual(ov, {("stop_at", "local", "project"), ("stop_at", "local", "global"), ("stop_at", "project", "global"),
                              ("notify", "local", "global")})
        same = m.rules_clean({"stop_at": "deploy"}, "")
        self.assertEqual(m.rules_overrides(g, same, None), [])                                  # equal values are no override

    def test_local_stored_by_conversation_id(self):
        m = self.m
        key = "claude:" + self.SID
        with self.assertRaises(ValueError):
            m.rules_save("local", str(self.repo), {}, "x")                                        # no conversation id yet
        m.rules_save("global", None, {"stop_at": "release"}, "G")
        info = m.rules_save("local", str(self.repo), {"stop_at": "pr"}, "chat rule", session=key)
        self.assertEqual(info["local"]["key"], key)
        self.assertEqual(info["effective"]["policy"]["stop_at"], "pr")
        self.assertEqual([(o["field"], o["by"], o["over"]) for o in info["overrides"]], [("stop_at", "local", "global")])
        self.assertEqual(oct(m.RULES_FILE.stat().st_mode & 0o777), "0o600")
        d = json.loads(m.RULES_FILE.read_text())
        self.assertEqual(list(d["locals"]), [key])
        self.assertEqual(d["global"]["rules"], "G")                                             # other layers untouched
        other = m.rules_info(str(self.repo), "claude:" + "9" * 12, chat=True)
        self.assertEqual(other["effective"]["policy"]["stop_at"], "release")                    # another conversation: no local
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
        self.assertEqual(info["effective"]["policy"]["stop_at"], "pr")
        self.assertEqual(m.rules_load()["locals"], {})
        m.rules_save("project", str(self.repo), {"deploy": "x"}, "")
        self.assertEqual(json.loads(m.RULES_FILE.read_text())["global"]["rules"], "G")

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
        info = m.rules_save("local", str(self.repo), {"stop_at": "pr"}, "be brief", session="claude:" + self.SID)
        self.assertEqual(m.rules_tell(t, m.rules_chat_message(info["local"])), "")
        self.assertEqual(said[0][0], t["name"])
        for part in ("Rules for this chat updated (Atlas Command)", "be brief", "stop once the pull request is open", m.RULES_PRECEDENCE):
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


if __name__ == "__main__":
    unittest.main()

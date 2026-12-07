import importlib.util, os, shutil, stat, subprocess, sys, tempfile, time, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


@unittest.skipUnless(shutil.which("tmux"), "tmux no está instalado")
class Restore(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        (self.tmp / "bin").mkdir()
        fake = self.tmp / "bin" / "claude"
        fake.write_text("#!/bin/sh\necho \"$@\" > \"$HOME/args.txt\"\nsleep 30\n")
        fake.chmod(fake.stat().st_mode | stat.S_IEXEC)
        self.env = {"HOME": str(self.tmp), "PATH": f"{self.tmp / 'bin'}:{os.environ['PATH']}",
                    "ATLAS_TMUX_SOCKET": f"t{os.getpid()}", "SHELL": "/bin/sh"}
        self.old = {k: os.environ.get(k) for k in self.env}
        os.environ.update(self.env)
        spec = importlib.util.spec_from_file_location("atlas_command_t", ROOT / "atlas_command.py")
        self.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.m)

    def tearDown(self):
        subprocess.run(["tmux", "-L", self.env["ATLAS_TMUX_SOCKET"], "kill-server"], capture_output=True)
        for k, v in self.old.items():
            os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_restores_with_resume_and_skips_stale(self):
        m = self.m
        sid = "11111111-2222-3333-4444-555555555555"
        m.write_open([
            {"name": "x", "agent": "claude", "cwd": str(self.tmp), "session": f"claude:{sid}", "ts": time.time()},
            {"name": "y", "agent": "claude", "cwd": str(self.tmp), "session": "claude:" + "9" * 16, "ts": 1},
            {"name": "z", "agent": "claude", "cwd": "/no/existe", "session": "claude:" + "8" * 16, "ts": time.time()},
        ])
        made = m.restore_open()
        self.assertEqual(len(made), 1)
        time.sleep(1.5)
        self.assertEqual((self.tmp / "args.txt").read_text().strip(), f"--resume {sid}")

    def test_empty_list_does_not_overwrite_and_forget(self):
        m = self.m
        m.write_open([{"name": "a", "agent": "claude", "cwd": "/", "session": "claude:" + "1" * 16, "ts": 1}])
        m.save_open([])
        self.assertEqual(len(m.read_open()), 1)
        m.forget_open("a")
        self.assertEqual(m.read_open(), [])

    def test_bad_session_id_rejected(self):
        with self.assertRaises(ValueError):
            self.m.resume_args("claude", "claude:$(rm -rf ~)")

    def test_atlas_command_run_uses_socket_and_safe_gemini_mode(self):
        agy = self.tmp / "bin" / "agy"
        agy.write_text("#!/bin/sh\nprintf '%s\\n' \"$@\" > \"$HOME/agy-args.txt\"\nsleep 30\n")
        agy.chmod(agy.stat().st_mode | stat.S_IEXEC)
        env = os.environ.copy()
        try:
            subprocess.run([str(ROOT / "atlas-command-run"), "gemini"], cwd=self.tmp, env=env,
                           stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=2, check=False)
        except subprocess.TimeoutExpired:
            pass
        time.sleep(0.3)
        sessions = subprocess.run(["tmux", "-L", self.env["ATLAS_TMUX_SOCKET"], "list-sessions", "-F", "#{session_name}"],
                                  capture_output=True, text=True, check=False).stdout
        self.assertIn("atlas-gemini-", sessions)
        self.assertEqual((self.tmp / "agy-args.txt").read_text().splitlines(), ["--mode", "accept-edits"])


if __name__ == "__main__":
    unittest.main()

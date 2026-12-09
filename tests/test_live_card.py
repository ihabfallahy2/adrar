import unittest
from test_options import load
from pathlib import Path

SEP = "─" * 100
M = load()


def ansi_box(text_dim=None, typed=None):
    body = ""
    if text_dim:
        body = f"\x1b[7m{text_dim[0]}\x1b[27m\x1b[2m{text_dim[1:]}\x1b[22m"
    if typed:
        body = typed
    return f"\x1b[38;5;244m{SEP}\x1b[39m\n❯\xa0{body}\n\x1b[38;5;244m{SEP}\x1b[39m"


IDLE = f"""\
  Sample answer text from the previous turn.
  1. a numbered line in prose
  2. another one
✻ Worked for 5s · done 1:00 PM
                                                                            Update available · run tool upgrade
{SEP}
❯ run the tests
{SEP}
  ⏵⏵ auto mode on (shift+tab to cycle) · ← 1 agent · ↓ to manage
  ● main
  ◯ general-purpose Editing the parser… 11m 48s · ↓ 115.5k tokens
"""

WORKING = f"""\
  Previous answer.
✻ Thinking… (12s · esc to interrupt)
{SEP}
❯ 
{SEP}
  ⏵⏵ auto mode on (shift+tab to cycle)
"""

WAITING = f"""\
  Previous answer.
✢ Waiting for 1 background agent to finish
{SEP}
❯ 
{SEP}
  ⏵⏵ auto mode on (shift+tab to cycle) · ← 1 agent
"""

MENU = """\
 Edit file
 ╭──────────────────────────────╮
 │ Do you want to make this edit to sample.py?
 │ ❯ 1. Yes
 │   2. Yes, allow all edits during this session
 │   3. No, and tell Claude what to do differently
 ╰──────────────────────────────╯
 Esc to cancel
"""


class LiveCard(unittest.TestCase):
    def test_screenshot_case_has_no_options(self):
        st = M.parse_screen(IDLE, "\n".join(IDLE.splitlines()[:5]) + "\n" + ansi_box(text_dim="run the tests") + "\n  rest")
        self.assertFalse(st["attention"])
        self.assertIsNone(st["prompt"])
        live = st["live"]
        self.assertEqual(live["mode"], "input")
        self.assertEqual(live["options"], [])
        self.assertEqual(live["suggestion"], "run the tests")
        f = live["footer"]
        self.assertEqual(f["mode_label"], "auto mode")
        self.assertEqual(f["branch"], "main")
        self.assertEqual(f["background"], [{"name": "general-purpose", "activity": "Editing the parser",
                                            "elapsed": "11m 48s", "tokens": "115.5k"}])
        self.assertEqual(f["notices"], ["Update available · run tool upgrade"])

    def test_typed_text_is_not_a_suggestion(self):
        st = M.parse_screen(IDLE, ansi_box(typed="run the tests"))
        self.assertEqual(st["live"]["suggestion"], "")

    def test_no_colours_no_suggestion(self):
        self.assertEqual(M.parse_screen(IDLE)["live"]["suggestion"], "")

    def test_numbered_footer_like_suggestion_never_option(self):
        screen = IDLE.replace("run the tests", "1. do this 2. do that")
        st = M.parse_screen(screen)
        self.assertEqual(st["live"]["options"], [])
        self.assertEqual(st["live"]["mode"], "input")

    def test_working_spinner(self):
        st = M.parse_screen(WORKING)
        self.assertEqual(st["live"]["mode"], "working")
        self.assertEqual(st["live"]["working"], {"label": "Thinking…", "elapsed": "12s"})
        self.assertEqual(st["live"]["options"], [])

    def test_waiting_for_background_agent(self):
        st = M.parse_screen(WAITING)
        self.assertEqual(st["live"]["mode"], "working")
        self.assertEqual(st["live"]["working"]["label"], "Waiting for 1 background agent to finish")

    def test_menu(self):
        st = M.parse_screen(MENU)
        live = st["live"]
        self.assertEqual(live["mode"], "menu")
        self.assertEqual([o["n"] for o in live["options"]], ["1", "2", "3"])
        self.assertEqual(live["options"][0]["label"], "Yes")
        self.assertIn("Do you want to make this edit to sample.py?", live["question"])

    def test_menu_must_start_at_one(self):
        screen = "Do you want to continue?\n  2. Yes\n  3. No\nEnter to confirm\n"
        self.assertEqual(M.parse_screen(screen)["live"]["options"], [])

    def test_multi_select_with_next_and_free_text(self):
        screen = ("←  ☐ Tools  ✔ Submit  →\n\nWhich tools do you want?\n\n❯ 1. [✔] Tests\n     Run the suite\n"
                  "  2. [ ] Git status\n     Branches\n  3. [ ] Type something else\n\n     Next\n\n"
                  "Enter to select · ↑/↓ to navigate · Esc to cancel\n")
        p = M.parse_screen(screen)["prompt"]
        self.assertTrue(p["multi"])
        self.assertEqual(p["submit"], {"move": 3, "label": "Next"})
        self.assertEqual(p["options"][2]["desc"], "")
        self.assertEqual((p["options"][2].get("other"), p["options"][2].get("move")), (True, 2))
        self.assertNotIn("other", p["options"][0])

    def test_single_select_free_text_option(self):
        screen = "Which one?\n  1. Alpha\n❯ 2. Beta\n  3. Type something.\nEnter to select · Esc to cancel\n"
        p = M.parse_screen(screen)["prompt"]
        self.assertIsNone(p["submit"])
        self.assertEqual((p["options"][2].get("other"), p["options"][2].get("move")), (True, 1))

    def test_empty_screen(self):
        self.assertEqual(M.parse_screen("")["live"]["mode"], "input")


if __name__ == "__main__":
    unittest.main()


class MenuIsNotInput(unittest.TestCase):
    """Regression: a permission menu whose selected option starts with the prompt glyph is a menu, not an input box."""

    def test_selected_option_is_not_an_input_box(self):
        import importlib.util
        spec = importlib.util.spec_from_file_location("ac_menu", Path(__file__).resolve().parent.parent / "atlas_command.py")
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
        st = m.parse_screen("Do you want to run the build?\n❯ 1. Yes\n  2. No\n")
        self.assertTrue(st["attention"])
        self.assertEqual(st["live"]["mode"], "menu")
        self.assertEqual([o["n"] for o in st["live"]["options"]], ["1", "2"])

    def test_unnumbered_menu_is_not_an_input_box(self):
        """The folder trust prompt: options without numbers, the selected one starting with the prompt glyph."""
        import importlib.util
        spec = importlib.util.spec_from_file_location("ac_menu2", Path(__file__).resolve().parent.parent / "atlas_command.py")
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
        screen = ("\u2500" * 60 + "\n Accessing workspace:\n /work/project\n"
                  " Quick safety check: Is this a project you created or one you trust? (Like your own code, a well-known open source\n"
                  " project, or work from your team). If not, take a moment to review what's in this folder first.\n"
                  " Claude Code'll be able to read, edit, and execute files here.\n Security guide\n"
                  " \u276f No, exit\n   Yes, I trust this folder\n Enter to confirm \u00b7 Esc to cancel\n")
        self.assertIsNone(m.find_input_box(screen.splitlines()))
        st = m.parse_screen(screen)
        self.assertTrue(st["attention"])
        self.assertEqual(st["live"]["mode"], "menu")
        opts = st["prompt"]["options"]
        self.assertEqual([o["label"] for o in opts], ["No, exit", "Yes, I trust this folder"])
        self.assertEqual([o["move"] for o in opts], [0, 1])

    def test_prompt_with_footer_is_still_an_input_box(self):
        import importlib.util
        spec = importlib.util.spec_from_file_location("ac_menu3", Path(__file__).resolve().parent.parent / "atlas_command.py")
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
        sep = "\u2500" * 60
        screen = sep + "\n\u276f \n" + sep + "\n  \u23f5\u23f5 auto mode on (shift+tab to cycle)\n"
        self.assertIsNotNone(m.find_input_box(screen.splitlines()))

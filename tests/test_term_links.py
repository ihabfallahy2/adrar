import importlib.util
import pathlib
import unittest

spec = importlib.util.spec_from_file_location("atlas_command", pathlib.Path(__file__).resolve().parent.parent / "atlas_command.py")
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class TermLinks(unittest.TestCase):
    def test_newest_first_unique_and_trimmed(self):
        text = "go to https://a.test/x. then\n(see https://b.test/y?z=1&w=2)\nagain https://a.test/x\n"
        self.assertEqual(m.term_links(text), ["https://a.test/x", "https://b.test/y?z=1&w=2"])

    def test_stops_at_quotes_and_control_characters(self):
        self.assertEqual(m.term_links('url="https://c.test/p"\x1b[0m'), ["https://c.test/p"])

    def test_limit(self):
        text = "\n".join(f"https://h{i}.test/" for i in range(40))
        self.assertEqual(len(m.term_links(text)), 15)
        self.assertEqual(m.term_links(text)[0], "https://h39.test/")

    def test_ignores_bare_scheme(self):
        self.assertEqual(m.term_links("http:// nothing"), [])


if __name__ == "__main__":
    unittest.main()


class Unfold(unittest.TestCase):
    url = ("https://auth.example.test/oauth/authorize?response_type=code&client_id=app_X&redirect_uri="
           "http%3A%2F%2Flocalhost%3A1455%2Fcb&scope=openid+profile&state=abcdefghijklmnop")

    def rows(self, width, indent=""):
        w = width - len(indent)
        return [indent + self.url[i:i + w] for i in range(0, len(self.url), w)]

    def test_full_screen_fold_is_joined(self):
        text = "\n".join(["  Visit:"] + self.rows(40) + ["", "  Press Esc to cancel"])
        self.assertEqual(m.term_links(text, cols=40)[0], self.url)

    def test_indented_continuation(self):
        self.assertEqual(m.term_links("\n".join(self.rows(40, "  ")), cols=40)[0], self.url)

    def test_short_rows_are_not_joined(self):
        self.assertEqual(m.term_links("see https://a.test/x\nnext line words", cols=40), ["https://a.test/x"])

    def test_without_width_nothing_is_joined(self):
        text = "\n".join(self.rows(40))
        self.assertEqual(m.term_links(text)[0], self.url[:40])

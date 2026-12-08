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

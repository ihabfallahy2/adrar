import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
REPO = "https://github.com/ihabfallahy2/atlas-command"


class SiteLinks(unittest.TestCase):
    def pages(self):
        return sorted((ROOT / "site").rglob("*.html"))

    def test_github_links_point_at_the_project_repository(self):
        # The website's install command is run as-is: every GitHub repository link must be the project's own,
        # never a placeholder account that someone else could claim.
        for page in self.pages():
            text = page.read_text(encoding="utf-8")
            for url in re.findall(r"https://github\.com/[\w.-]+/[\w.-]+", text):
                with self.subTest(page=str(page.relative_to(ROOT)), url=url):
                    self.assertEqual(url, REPO)

    def test_clone_command_uses_the_project_repository(self):
        for name in ("index.html", "es/index.html"):
            text = (ROOT / "site" / name).read_text(encoding="utf-8")
            self.assertIn(f"git clone {REPO} adrar", text, name)


if __name__ == "__main__":
    unittest.main()

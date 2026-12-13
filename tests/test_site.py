import importlib.util
import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
REPO = "https://github.com/ihabfallahy2/adrar"
# GitHub pages that are not repositories and that the release notes mention (the device sign-in page).
GITHUB_PAGES = {"https://github.com/login/device"}


class SiteLinks(unittest.TestCase):
    def pages(self):
        return sorted((ROOT / "site").rglob("*.html"))

    def test_github_links_point_at_the_project_repository(self):
        # The website's install command is run as-is: every GitHub repository link must be the project's own,
        # never a placeholder account that someone else could claim.
        for page in self.pages():
            text = page.read_text(encoding="utf-8")
            for url in re.findall(r"https://github\.com/[\w.-]+/[\w.-]+", text):
                if url in GITHUB_PAGES:
                    continue
                with self.subTest(page=str(page.relative_to(ROOT)), url=url):
                    self.assertEqual(url, REPO)

    def test_clone_command_uses_the_project_repository(self):
        for name in ("index.html", "es/index.html"):
            text = (ROOT / "site" / name).read_text(encoding="utf-8")
            self.assertIn(f"git clone {REPO} adrar", text, name)


class ReleasesPage(unittest.TestCase):
    def load(self):
        spec = importlib.util.spec_from_file_location("site_releases", ROOT / "tools" / "site_releases.py")
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        return mod

    def test_pages_match_the_changelog(self):
        # The Releases page is generated from CHANGELOG.md: a release that edits the changelog must run the script.
        for path, text in self.load().build().items():
            with self.subTest(path=str(path.relative_to(ROOT))):
                self.assertTrue(path.exists() and path.read_text(encoding="utf-8") == text,
                                "out of date: run python3 tools/site_releases.py")

    def test_parse_and_render(self):
        mod = self.load()
        releases = mod.parse("# Changelog\n\n## Unreleased\n\n- Not yet.\n\n## 1.2.0 - 2026-01-05\n\nSummary\nline two.\n\n"
                             "### Thing (#7)\n- A **bold** `a*b` and *mountain*\n  continued <x>.\n")
        self.assertEqual([r["version"] for r in releases], ["1.2.0"])
        self.assertEqual(releases[0]["blocks"][0], ("p", "Summary line two."))
        self.assertEqual(releases[0]["blocks"][2], ("ul", ["A **bold** `a*b` and *mountain* continued <x>."]))
        self.assertEqual(mod.inline(releases[0]["blocks"][2][1][0]),
                         "A <strong>bold</strong> <code>a*b</code> and <em>mountain</em> continued &lt;x&gt;.")
        self.assertIn(f'<a href="{REPO}/issues/7">#7</a>', mod.inline("Thing (#7)"))
        es = mod.page(releases, "es")
        self.assertIn('<section class="rel" lang="en"><h2 id="v1-2-0">', es)
        self.assertIn("5 de enero de 2026", es)
        self.assertIn("5 January 2026", mod.page(releases, "en"))

    def test_every_docs_page_links_to_it(self):
        for page in sorted((ROOT / "site").rglob("*.html")):
            with self.subTest(page=str(page.relative_to(ROOT))):
                self.assertIn('href="releases.html"', page.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()

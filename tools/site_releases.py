#!/usr/bin/env python3
"""Build the website's Releases page (site/releases.html and site/es/releases.html) from CHANGELOG.md.

Run it after every change to CHANGELOG.md that adds or edits a released version:

    python3 tools/site_releases.py

It also refreshes the page's entries in site/search-index.js. An "Unreleased" section is left out. The Spanish page
keeps the notes in English, as the changelog is written. tests/test_site.py fails when the pages are out of date.
Python standard library only.
"""
import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
REPO = "https://github.com/ihabfallahy2/adrar"
BADGE = "ⵄ"
ON = ' class="on"'

CHAPTERS = [
    ("quickstart.html", "ⴰ", "Quick start", "Inicio rápido"),
    ("install.html", "ⴱ", "Installation", "Instalación"),
    ("configuration.html", "ⴳ", "Configuration", "Configuración"),
    ("automations.html", "ⴷ", "Automations", "Automatizaciones"),
    ("extensions.html", "ⴻ", "Extensions", "Extensiones"),
    ("security.html", "ⴼ", "Security", "Seguridad"),
    ("faq.html", "ⴽ", "FAQ", "Preguntas frecuentes"),
    ("icons.html", "ⵀ", "Icons", "Iconos"),
]

MONTHS = {
    "en": "January February March April May June July August September October November December".split(),
    "es": "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(),
}

TEXT = {
    "en": {
        "title": "Releases", "desc": "Every adrar release and what changed in it, newest first.",
        "lead": "Every adrar release and what changed in it, newest first. Each version follows "
                "<a href=\"https://semver.org/\">Semantic Versioning</a>.",
        "note": "", "skip": "Skip to content", "search": "Search the documentation", "none": "No results",
        "links": "Links", "theme": "Switch between light and dark theme", "chapters": "Chapters", "guide": "Guide",
        "project": "Project", "tnote": "Each chapter carries a letter of the Tifinagh alphabet, in its order: ⴰ, ⴱ, ⴳ, ⴷ…",
        "otp": "On this page", "latest": "Latest", "copy": "Copy", "copied": "Copied",
        "gh": f"The same notes are in <a href=\"{REPO}/releases\">the releases on GitHub</a> and in "
              f"<a href=\"{REPO}/blob/main/CHANGELOG.md\"><code>CHANGELOG.md</code></a>.",
        "foot": "adrar is an independent project. Claude Code, Codex and Gemini CLI are products of their respective "
                "owners and are used here only to describe compatibility.",
    },
    "es": {
        "title": "Versiones", "desc": "Todas las versiones de adrar y lo que cambió en cada una, de la más reciente a la más antigua.",
        "lead": "Todas las versiones de adrar y lo que cambió en cada una, de la más reciente a la más antigua. "
                "Los números siguen el <a href=\"https://semver.org/lang/es/\">versionado semántico</a>.",
        "note": "Las notas de cada versión están en inglés, como el <code>CHANGELOG.md</code> del repositorio.",
        "skip": "Saltar al contenido", "search": "Buscar en la documentación", "none": "Sin resultados",
        "links": "Enlaces", "theme": "Cambiar entre tema claro y oscuro", "chapters": "Capítulos", "guide": "Guía",
        "project": "Proyecto", "tnote": "Cada capítulo lleva una letra del alfabeto tifinagh, en su orden: ⴰ, ⴱ, ⴳ, ⴷ…",
        "otp": "En esta página", "latest": "Última", "copy": "Copiar", "copied": "Copiado",
        "gh": f"Las mismas notas están en <a href=\"{REPO}/releases\">las versiones de GitHub</a> y en "
              f"<a href=\"{REPO}/blob/main/CHANGELOG.md\"><code>CHANGELOG.md</code></a>.",
        "foot": "adrar es un proyecto independiente. Claude Code, Codex y Gemini CLI son productos de sus respectivos "
                "propietarios y se nombran aquí solo para describir la compatibilidad.",
    },
}

VERSION = re.compile(r"^## (\d+\.\d+\.\d+) - (\d{4})-(\d{2})-(\d{2})$")


def parse(text):
    """Released versions of the changelog: [{version, date, blocks}], blocks being ("p"|"h3"|"ul", content)."""
    releases, cur = [], None
    for line in text.splitlines():
        if line.startswith("## "):
            m = VERSION.match(line.strip())
            cur = None
            if m:
                cur = {"version": m[1], "date": (int(m[2]), int(m[3]), int(m[4])), "blocks": []}
                releases.append(cur)
            elif line.strip() != "## Unreleased":
                raise ValueError(f"unexpected changelog heading: {line!r}")
            continue
        if cur is None or line.startswith("# "):
            continue
        blocks, stripped = cur["blocks"], line.strip()
        if not stripped:
            if blocks and blocks[-1][0] == "p":
                blocks.append(("gap", ""))
        elif line.startswith("### "):
            blocks.append(("h3", line[4:].strip()))
        elif line.startswith("- "):
            if not blocks or blocks[-1][0] != "ul":
                blocks.append(("ul", []))
            blocks[-1][1].append(line[2:].strip())
        elif line.startswith("  ") and blocks and blocks[-1][0] == "ul":
            blocks[-1][1][-1] += " " + stripped
        elif blocks and blocks[-1][0] == "p":
            blocks[-1] = ("p", blocks[-1][1] + " " + stripped)
        else:
            blocks.append(("p", stripped))
    for r in releases:
        r["blocks"] = [b for b in r["blocks"] if b[0] != "gap"]
    return releases


def inline(text):
    """Escape and render the Markdown the changelog uses: `code`, **bold**, *emphasis* and #N issue references."""
    parts = re.split(r"(`[^`]+`)", text)
    out = []
    for i, part in enumerate(parts):
        if i % 2:
            out.append("<code>" + html.escape(part[1:-1], quote=False) + "</code>")
            continue
        s = html.escape(part, quote=False)
        s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
        s = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", s)
        s = re.sub(r"(?<![\w&/])#(\d+)\b", rf'<a href="{REPO}/issues/\1">#\1</a>', s)
        out.append(s)
    return "".join(out)


def anchor(version):
    return "v" + version.replace(".", "-")


def date(d, lang):
    y, m, day = d
    return f"{day} {MONTHS['en'][m - 1]} {y}" if lang == "en" else f"{day} de {MONTHS['es'][m - 1]} de {y}"


def page(releases, lang):
    t, es = TEXT[lang], lang == "es"
    up, other = ("../", "../releases.html") if es else ("", "es/releases.html")
    chap = "".join(f'<a href="{href}" class="nv"><span aria-hidden="true">{tf}</span>{es_name if es else en_name}</a>'
                   for href, tf, en_name, es_name in CHAPTERS)
    body = []
    for i, r in enumerate(releases):
        tag = f' <span class="rtag">{t["latest"]}</span>' if i == 0 else ""
        y, m, d = r["date"]
        sec = [f'<h2 id="{anchor(r["version"])}">{r["version"]}{tag}</h2>',
               f'<p class="rdate"><time datetime="{y:04d}-{m:02d}-{d:02d}">{date(r["date"], lang)}</time></p>']
        for kind, content in r["blocks"]:
            if kind == "ul":
                sec.append("<ul>" + "".join(f"<li>{inline(item)}</li>" for item in content) + "</ul>")
            else:
                sec.append(f"<{kind}>{inline(content)}</{kind}>")
        lang_attr = ' lang="en"' if es else ""
        body.append(f'<section class="rel"{lang_attr}>' + "".join(sec) + "</section>")
    otp = "".join(f'<a href="#{anchor(r["version"])}"{ON if i == 0 else ""}>{r["version"]}</a>'
                  for i, r in enumerate(releases))
    note = f'<p>{t["note"]}</p>' if t["note"] else ""
    switch = ('<a class="lang" href="../releases.html" hreflang="en" lang="en">EN</a>' if es
              else '<a class="lang" href="es/releases.html" hreflang="es" lang="es">ES</a>')
    return f"""<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{t["title"]} · adrar docs</title>
<meta name="description" content="{t["desc"]}">
<meta name="color-scheme" content="light dark">
<script>try{{var m=localStorage.getItem("adrar.site-theme");if(m==="light"||m==="dark")document.documentElement.dataset.theme=m}}catch(e){{}}</script>
<link rel="stylesheet" href="{up}fonts.css">
<link rel="stylesheet" href="{up}docs.css">
<script src="{up}search-index.js" defer></script>
<script src="{up}site.js" defer data-copy="{t["copy"]}" data-copied="{t["copied"]}"></script>
</head>
<body class="dp">
<!-- Generated by tools/site_releases.py from CHANGELOG.md. Do not edit by hand. -->
<a class="skip" href="#main">{t["skip"]}</a>
<header class="dh"><div class="dh-in"><a class="brand" href="index.html"><svg width="26" height="26" viewBox="0 0 64 64" aria-hidden="true"><circle class="ring" cx="32" cy="32" r="14" fill="none" stroke-width="5.5"/><line class="axis" x1="32" y1="10" x2="32" y2="54" stroke-width="5.5" stroke-linecap="round"/></svg><span class="b1">adrar</span><span class="b2">docs</span></a><div class="sq"><label for="q">{t["search"]}</label><input id="q" type="search" placeholder="{t["search"]}" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="sr" data-none="{t["none"]}"><ul id="sr" class="sr" role="listbox" hidden></ul></div><nav class="dl" aria-label="{t["links"]}"><a class="web" href="index.html">Web</a><a href="{REPO}">GitHub</a><button type="button" class="theme" aria-label="{t["theme"]}"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 2a6 6 0 0 1 0 12z" fill="currentColor"/></svg></button>{switch}</nav></div></header>
<div class="dw"><nav class="chap" aria-label="{t["chapters"]}"><p class="lab">{t["guide"]}</p>{chap}<p class="lab">{t["project"]}</p><a href="releases.html" class="nv" aria-current="page"><span aria-hidden="true">{BADGE}</span>{t["title"]}</a><p class="tnote">{t["tnote"]}</p></nav>
<main id="main"><p class="crumb">{t["project"]} / {t["title"]}</p><div class="ttl"><span class="badge" aria-hidden="true">{BADGE}</span><h1>{t["title"]}</h1></div><p class="lead">{t["lead"]}</p>{note}<p>{t["gh"]}</p>{"".join(body)}</main><aside class="otp" aria-label="{t["otp"]}"><p class="lab">{t["otp"]}</p>{otp}</aside></div>
<footer class="df"><p>{t["foot"]}</p></footer>
</body>
</html>
"""


def index(current, releases):
    """search-index.js with the Releases entries replaced by the current versions."""
    head, _, data = current.partition("window.ADRAR_INDEX=")
    data = data.strip()
    entries = [e for e in json.loads(data.rstrip(";")) if e["u"].split("#")[0] not in ("releases.html", "es/releases.html")]
    for lang, prefix in (("en", ""), ("es", "es/")):
        title = TEXT[lang]["title"]
        entries.append({"l": lang, "u": f"{prefix}releases.html", "p": title, "t": title})
        entries += [{"l": lang, "u": f"{prefix}releases.html#{anchor(r['version'])}", "p": title, "t": r["version"]}
                    for r in releases]
    end = ";" if data.endswith(";") else ""
    return head + "window.ADRAR_INDEX=" + json.dumps(entries, ensure_ascii=False, separators=(",", ":")) + end + "\n"


def build(root=ROOT):
    """{path: text} of every file this script writes."""
    releases = parse((root / "CHANGELOG.md").read_text(encoding="utf-8"))
    site = root / "site"
    return {
        site / "releases.html": page(releases, "en"),
        site / "es" / "releases.html": page(releases, "es"),
        site / "search-index.js": index((site / "search-index.js").read_text(encoding="utf-8"), releases),
    }


def main():
    for path, text in build().items():
        if not path.exists() or path.read_text(encoding="utf-8") != text:
            path.write_text(text, encoding="utf-8")
            print(f"wrote {path.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

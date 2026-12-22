<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/readme/logo-animated-dark.svg">
    <img src="brand/readme/logo-animated-light.svg" width="96" height="96" alt="adrar animated logo">
  </picture>
  <br>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/wordmark-dark.svg">
    <img src="brand/wordmark-light.svg" width="136" height="52" alt="adrar">
  </picture>
  <p>Run and watch every coding agent from one summit.</p>
  <p>
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="brand/readme/badge-python-dark.svg">
      <img src="brand/readme/badge-python-light.svg" width="120" height="24" alt="python ≥ 3.10">
    </picture>
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="brand/readme/badge-deps-dark.svg">
      <img src="brand/readme/badge-deps-light.svg" width="142" height="24" alt="deps: stdlib only">
    </picture>
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="brand/readme/badge-platform-dark.svg">
      <img src="brand/readme/badge-platform-light.svg" width="172" height="24" alt="runs on: linux · tmux">
    </picture>
  </p>
</div>

A local web workspace to run and watch your coding-agent CLIs (Claude Code, Codex, Gemini/agy) side by side from a browser, using the subscriptions you already have. Agents run in `tmux` sessions named `adrar-*`; adrar reads their transcripts and lets you send text and keys, launch new sessions, attach files and close them. Search (`Ctrl/Cmd+K`, History) also looks inside the text of every conversation, and a session has an address `#s=<agent>:<id>` (session menu: Copy link); session ids mentioned in a chat become links.

<table><tr><td><picture><source media="(prefers-color-scheme: dark)" srcset="brand/readme/state-working-dark.svg"><img src="brand/readme/state-working-light.svg" width="22" height="22" align="absmiddle" alt=""></picture>&nbsp;working&nbsp;&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="brand/readme/state-waiting-dark.svg"><img src="brand/readme/state-waiting-light.svg" width="22" height="22" align="absmiddle" alt=""></picture>&nbsp;waiting&nbsp;for&nbsp;you&nbsp;&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="brand/readme/state-done-dark.svg"><img src="brand/readme/state-done-light.svg" width="22" height="22" align="absmiddle" alt=""></picture>&nbsp;done&nbsp;&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="brand/readme/state-free-dark.svg"><img src="brand/readme/state-free-light.svg" width="22" height="22" align="absmiddle" alt=""></picture>&nbsp;free</td></tr></table>

Python standard library only on the server; nothing to install. The desktop terminal view ships a vendored copy of xterm.js (see [Third-party software](#third-party-software)).

## Requirements

- Linux with Python 3.10 or newer
- `tmux`
- Any of the agent CLIs you use: `claude`, `codex`, `agy`

## Run

```sh
./adrar serve
./adrar url        # prints the link with your access token
./adrar-run claude # start an agent here, drive it from the web
```

Open the printed link once per browser. Running it as a service, updating and rotating the token are in the [documentation](#documentation).

## Why “adrar”?

*adrar* means “mountain” in Amazigh (Berber). The logo comes from Tifinagh, the Amazigh alphabet: the circle is ⵔ, the *r* of adrar, crossed by the axis of the mountain. ⴷ, the *d*, is shaped like a peak.

| Tifinagh | ⴰ | ⴷ | ⵔ | ⴰ | ⵔ |
| --- | :-: | :-: | :-: | :-: | :-: |
| Latin | **a** | **d** | **r** | **a** | **r** |

## MCP servers in the Store

With `ADRAR_STORE_MCP=1` the Store gains an **MCP servers** switch fed by the official MCP Registry (`registry.modelcontextprotocol.io`). It is off by default and then contacts nothing. When on, only adrar's server sends GET requests to that one address (the text you search for, a cursor and `version=latest`; no icons or other files are loaded in the page; answers are cached for 10 minutes). Each server shows how it runs (npm/npx, PyPI/uvx, OCI/docker or a remote HTTP/SSE URL) and installs into **one agent at a time**, through that agent's own CLI (`claude mcp add -s user ...` or `codex mcp add ...`), after a confirmation that shows the exact command the agent will launch. Required variables and headers are asked in a form (secrets as password fields), passed to the CLI and never stored or logged by adrar. Options an agent cannot take (SSE or custom headers in Codex) are shown as not available for it; adrar never copies one agent's MCP configuration to another and removes only through the same agent's `mcp remove`. See [Configuration](site/configuration.html#mcp-servers).

## Plugin store

The **Store** page lists the plugins of the marketplaces that Claude Code already keeps on disk and installs them through `claude plugin ...`. adrar reads those local catalog files and makes no network request of its own; installing, uninstalling, enabling, disabling, refreshing and adding a marketplace always ask for a confirmation (third-party code that runs as you), and a command that a marketplace declares for an install is shown verbatim and accepted explicitly. Agents do not cross: items belong to the CLI they come from (today only Claude Code), adrar never copies files into another agent's folders, and the skills sheet keeps listing only the current agent's own skills. See [Configuration](site/configuration.html#plugin-store).

## Documentation

The documentation is the website at **https://ihabfallahy2.github.io/adrar/** ([en español](https://ihabfallahy2.github.io/adrar/es/)), in English and Spanish, with a search field. Its source is in `site/` (plain HTML and CSS, no build step); preview it locally with `python3 -m http.server -d site`. It is deployed automatically with every release, when a change reaches `main`.

| Chapter | English | Español | What it covers |
| --- | --- | --- | --- |
| ⴰ Quick start | [quickstart](site/quickstart.html) | [inicio rápido](site/es/quickstart.html) | From a clone to a first agent |
| ⴱ Installation | [install](site/install.html) | [instalación](site/es/install.html) | Requirements, service, update, uninstall |
| ⴳ Configuration | [configuration](site/configuration.html) | [configuración](site/es/configuration.html) | Environment variables, files, rules, language, desktop layout, shortcuts, Home, workbench panel, terminal |
| ⴷ Automations | [automations](site/automations.html) | [automatizaciones](site/es/automations.html) | Schedules, GitHub triggers, runs on a server |
| ⴻ Extensions | [extensions](site/extensions.html) | [extensiones](site/es/extensions.html) | `window.Adrar` API and embedding |
| ⴼ Security | [security](site/security.html) | [seguridad](site/es/security.html) | Token, checks, reaching it from another device |
| ⴽ FAQ | [faq](site/faq.html) | [preguntas](site/es/faq.html) | Common questions |

Release notes are in [`CHANGELOG.md`](CHANGELOG.md).

## Tests

```sh
python3 -m unittest discover -s tests
for f in tests/*.mjs; do node "$f"; done   # browser checks, one at a time
```

Tests use temporary HOME/XDG directories and a private tmux socket; they never start a real agent. Some are skipped if `tmux` is missing.

## Contributing

Questions and ideas go to [Discussions](../../discussions); bugs and focused proposals to issues. [`CONTRIBUTING.md`](CONTRIBUTING.md) explains the workflow, the project rules and how to run the tests. Report vulnerabilities privately as described in [`SECURITY.md`](SECURITY.md).

## License

adrar is licensed under the [Apache License 2.0](LICENSE); see also [`NOTICE`](NOTICE). Contributions are accepted under the same license. The license grants no rights to the adrar name or its brand.

## Third-party software

`ui/vendor/xterm/` contains unmodified copies of [xterm.js](https://github.com/xtermjs/xterm.js) 6.0.0 and its fit
addon 0.11.0 (MIT licence, copyright The xterm.js authors; licence texts next to the files). Versions and the
registry integrity hashes are in `ui/vendor/xterm/VERSIONS`. They are served locally; nothing is loaded from a CDN.

<h2><picture><source media="(prefers-color-scheme: dark)" srcset="brand/readme/thanks-dark.svg"><img src="brand/readme/thanks-light.svg" width="120" height="16" alt=""></picture><br>Thanks</h2>

To everyone who opened an issue, tried a release or suggested a name. The Tifinagh lettering uses Noto Sans Tifinagh.

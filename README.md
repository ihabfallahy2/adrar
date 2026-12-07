# Atlas Command

A local web workspace to run and watch your coding-agent CLIs (Claude Code, Codex, Gemini/agy)
side by side from a browser, using the subscriptions you already have. Agents run in `tmux`
sessions named `atlas-*`; Atlas Command reads their transcripts and lets you send text and keys,
launch new sessions, attach files and close sessions.

Python standard library only; no dependencies to install.

## Documentation site

`site/` holds a static documentation site (English and Spanish; plain HTML and CSS, no build step) with
installation, configuration, security and extension guides. Preview it locally with:

```sh
python3 -m http.server -d site
```

It is not published yet; `.github/workflows/pages.yml` can deploy it manually once the project is public.

## Requirements

- Linux with Python 3.10 or newer
- `tmux`
- Any of the agent CLIs you use: `claude`, `codex`, `agy`

## Run

```sh
python3 atlas_command.py serve        # or ./atlas-command serve
./atlas-command url                   # prints the link with your access token
```

Open the printed link once per browser; it stores a cookie. To start an agent from a terminal and
still drive it from the web UI, use `./atlas-command-run claude|codex|gemini`.

A user service is provided in `atlas-command.service` (edit `ExecStart` to point at your clone, then
copy it to `~/.config/systemd/user/` and `systemctl --user enable --now atlas-command`).

`./atlas-command rotate-token` replaces the token.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `ATLAS_HOST` | `127.0.0.1` | Address to bind (also `serve --host`) |
| `ATLAS_PORT` | `8790` | Port |
| `ATLAS_ALLOWED_HOSTS` | empty | Extra Host names accepted, comma separated (needed behind a proxy or on a LAN name) |
| `ATLAS_TRUST_PROXY` | unset | `1` = trust `X-Forwarded-Proto: https` from a reverse proxy (marks the cookie `Secure`) |
| `ATLAS_TMUX_SOCKET` | default tmux server | tmux socket name (`tmux -L`) |
| `ATLAS_EXTENSIONS_DIR` | `$XDG_CONFIG_HOME/atlas-command/extensions` | Directory with optional extension scripts (see Extensions) |
| `ATLAS_DEBUG` | unset | Log every request |
| `XDG_CONFIG_HOME`, `XDG_STATE_HOME` | `~/.config`, `~/.local/state` | Token in `$XDG_CONFIG_HOME/atlas-command/`, state in `$XDG_STATE_HOME/atlas-command/` |

## Desktop layout & shortcuts

On a window at least 1024 px wide with a mouse, the UI becomes a desktop workspace: a left sidebar (new chat,
search, live agents with a status dot, history grouped by date, settings), the conversation filling the main
area under a 48 px header, and an optional right context panel (see below). Narrower windows and
touch devices keep the phone layout. Sheets open as centred dialogs.

| Shortcut | Action |
| --- | --- |
| Alt+N | New chat (Ctrl/Cmd+N is reserved by browsers) |
| Ctrl/Cmd+K | Focus the sidebar search |
| Ctrl/Cmd+B | Show or hide the sidebar |
| Ctrl/Cmd+. | Show or hide the context panel |
| Esc | Close the dialog or the open chat |

Sidebar and panel state are remembered in `localStorage` (`atlas.side`, `atlas.ctx`).

## Context panel

The right panel (Ctrl/Cmd+.) shows what the selected chat or session has done, read from the local transcript
and the working directory only (no network):

- **Session**: agent, model, effort (Codex), folder, git branch with a "N changed" chip, start time, duration and turns.
- **Usage**: context bar plus input / output / cache tokens.
- **Activity**: tool-call counts and a timeline of the last 30 calls with status (ok, error, denied, running).
- **Files**: files read / edited / written (R / E / W badges, relative to the folder; click to copy the path).
- **Background**: background commands and subagents, and a banner when an approval is pending.

It only fetches while the panel is open, the page is visible and something is selected: every 4 s for live
terminals, once for history. On a phone, "Details" in the session or terminal menu opens the same sections in a sheet.

The context percentage is an **estimate**. Claude Code does not record the model's context window, so it is
assumed to be 200k tokens (1M if the model id contains `[1m]` or the last turn already exceeds 200k) and the used
context is the last turn's input + cache read + cache write. Codex reports its own window, so no estimate is
needed. Fields an agent does not record are shown as unavailable, never guessed: Gemini (agy) has no token usage,
file list or timestamps; Codex has no background tracking; Claude has no effort field.

`GET /api/context?term=<terminal>` or `?session=<id>` returns the data as JSON (same authentication as the other
endpoints). Transcripts are parsed incrementally and cached by file size and modification time, and `git` runs at
most once every 10 s per folder.

## Languages

The UI is available in English (default) and Spanish. The language is taken from `localStorage["atlas.lang"]`
(`en` or `es`) when set, otherwise from the browser language (`es*` selects Spanish, anything else English).
On the desktop layout, Settings & shortcuts has an Auto / English / Español selector that stores the choice and
reloads the page; on other layouts set `atlas.lang` in the browser or rely on the browser language. Strings live in
`ui/i18n.js` (`t(key, vars)`); to add a language, add a dictionary there and an entry to the list.

The server sends language-neutral English labels and the UI translates them. The first message of a continued
(compacted) session starts with the marker line `[atlas:handoff]`; the UI detects it and shows a collapsed summary.

## Extensions

Drop `*.js` files into `$XDG_CONFIG_HOME/atlas-command/extensions/` (or the directory named by
`ATLAS_EXTENSIONS_DIR`) to add integrations without patching the core. Files are picked up on each page load, in
alphabetical order. Only regular files named with `[A-Za-z0-9._-]` and ending in `.js` count; dot files and symlinks
that point outside the directory are ignored. Each one is served at `/ext/<name>` to authenticated clients only
(same token/cookie, Host and Origin checks as everything else) and added to the page as
`<script src="/ext/<name>" defer>` just before `</body>`. With no extensions the page is served unchanged.

The page exposes `window.Atlas`:

| API | Meaning |
|---|---|
| `Atlas.on(event, fn)` / `Atlas.off(event, fn)` | Subscribe / unsubscribe. A listener added late is called once at once with the latest value, if any. Errors thrown by listeners are caught and logged to the console. |
| event `"agents"` | Array with one summary per terminal: `{name, agent, title, state, text, background}`. `state` is `"working"`, `"waiting"` (needs your answer or has a blocked action) or `"idle"`; `text` is what it is doing or asking (may be empty); `background` is the number of background processes. Emitted whenever the page receives fresh terminal status. |
| event `"visibility"` | `true` / `false` when the page becomes visible or hidden. |
| `Atlas.openTerminal(name)` | Opens that terminal in the Agents tab. |
| `Atlas.version` | Atlas Command version string. |

Minimal example (`~/.config/atlas-command/extensions/title.js`) that shows how many agents wait for you in the tab title:

```js
Atlas.on("agents", list => {
  const n = list.filter(a => a.state === "waiting").length;
  document.title = (n ? `(${n}) ` : "") + "Atlas Command";
});
```

**Security:** an extension runs with the full privileges of the page, so it can read the token-authenticated API and
control every session. Only install files you wrote or trust.

## Security model

- **The token is full control of your user account.** Anyone holding it can make an agent run
  commands as you. Treat it like an SSH key. It is stored in `~/.config/atlas-command/token` (mode 600).
- Binds to **loopback only** by default. Binding elsewhere prints a warning.
- Every request must carry a `Host` that is `localhost`, `127.0.0.1`, `::1`, the bound address or a
  name in `ATLAS_ALLOWED_HOSTS` (otherwise 403; defends against DNS rebinding).
- Requests with an `Origin` header must be same-origin; a POST authenticated only by cookie must
  carry one. Scripts can POST without `Origin` using the `X-Atlas-Token` header. JSON endpoints
  require `Content-Type: application/json`.
- The cookie is `HttpOnly; SameSite=Strict`, plus `Secure` over HTTPS.
- Tokens are compared in constant time; `--dangerously-skip-permissions` and agy auto mode are
  refused; uploads go only to a per-project `.atlas-command/uploads` folder with a size cap.
- To reach it from another device, prefer an SSH tunnel or a private network (VPN/Tailscale) and
  keep the default loopback bind, or put a TLS reverse proxy in front with `ATLAS_ALLOWED_HOSTS`
  and `ATLAS_TRUST_PROXY=1`. Do not expose the plain HTTP port to the internet.

## Tests

```sh
python3 -m unittest discover -s tests
```

Tests use temporary HOME/XDG directories and a private tmux socket; they never start a real agent.
Some tests are skipped if `tmux` is missing.

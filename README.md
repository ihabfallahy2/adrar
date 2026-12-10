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

A local web workspace to run and watch your coding-agent CLIs (Claude Code, Codex, Gemini/agy) side by side from a browser, using the subscriptions you already have. Agents run in `tmux` sessions named `adrar-*`; adrar reads their transcripts and lets you send text and keys, launch new sessions, attach files and close them.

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

You can also start the server with `python3 adrar.py serve`. Open the printed link once per browser; it stores a cookie that lasts 30 days and is renewed each time you open the page. To start an agent from a terminal and still drive it from the web UI, use `./adrar-run claude|codex|gemini`.

A user service is provided in `adrar.service` (edit `ExecStart` to point at your clone, then copy it to `~/.config/systemd/user/` and `systemctl --user enable --now adrar`).

`./adrar rotate-token` replaces the token and so logs out every device.

## Why “adrar”?

*adrar* means “mountain” in Amazigh (Berber). The logo comes from Tifinagh, the Amazigh alphabet: the circle is ⵔ, the *r* of adrar, crossed by the axis of the mountain. ⴷ, the *d*, is shaped like a peak.

| Tifinagh | ⴰ | ⴷ | ⵔ | ⴰ | ⵔ |
| --- | :-: | :-: | :-: | :-: | :-: |
| Latin | **a** | **d** | **r** | **a** | **r** |

## Documentation

Quick start, installation, configuration, automations, extensions, security and FAQ, in English and Spanish, with a search field: [adrar docs](site/index.html) (plain HTML and CSS, no build step). Preview it locally with:

```sh
python3 -m http.server -d site
```

It is not published yet; [`.github/workflows/pages.yml`](.github/workflows/pages.yml) can deploy it manually once the project is public.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `ADRAR_HOST` | `127.0.0.1` | Address to bind (also `serve --host`) |
| `ADRAR_PORT` | `8790` | Port |
| `ADRAR_ALLOWED_HOSTS` | empty | Extra Host names accepted, comma separated (needed behind a proxy or on a LAN name) |
| `ADRAR_GITHUB` | unset | `1` = show a read-only GitHub section (PR, checks, runs, issues) in the workbench panel and the session details. Privacy: the only network access adrar makes, done by your own authenticated `gh` CLI (`pr view`, `run list`, `pr list`, `issue list`); results are cached 10 s (the session's PR and runs), 30 s (repository lists) |
| `ADRAR_GITHUB_WRITE` | unset | `1` (needs `ADRAR_GITHUB=1`) = allow GitHub write actions from the workbench: comment, create issue / PR, labels, review, merge, re-run failed jobs. Every action asks for an explicit confirmation that shows exactly what will be done. Off by default; see "GitHub workspace" below |
| `ADRAR_AUTOMATIONS` | on | `0` = do not start the automations scheduler (definitions are still stored and editable; nothing runs by itself). See "Automations" |
| `ADRAR_AUTOMATIONS_POLL` | `300` | Seconds between GitHub checks for each (repository, event), at least 60. Needs `ADRAR_GITHUB=1` |
| `ADRAR_AUTOMATIONS_MAX` | `2` | Automation runs allowed at the same time on this machine (1 to 20) |
| `ADRAR_AUTOMATIONS_TIMEOUT` | `7200` | Seconds before a run that is still going is marked "timeout" (the session is left open, never killed) |
| `ADRAR_AUTOMATIONS_TICK` | `20` | Seconds between scheduler steps (1 to 600); mostly for tests |
| `ADRAR_TRUST_PROXY` | unset | `1` = trust `X-Forwarded-Proto: https` from a reverse proxy (marks the cookie `Secure`) |
| `ADRAR_TLS_RELAY` | unset | `1` = a TLS relay on this machine forwards decrypted bytes from loopback without `X-Forwarded-Proto`: an `Origin` of `https://<Host>` is then accepted too (only for loopback peers; the cookie is not marked `Secure`) |
| `ADRAR_TMUX_SOCKET` | default tmux server | tmux socket name (`tmux -L`) |
| `ADRAR_EXTENSIONS_DIR` | `$XDG_CONFIG_HOME/adrar/extensions` | Directory with optional extension scripts (see Extensions) |
| `ADRAR_TMUX_PREFIX` | `adrar-` | Prefix of the tmux sessions that are listed and driven (`[A-Za-z0-9_-]+`; also read by `adrar-run`) |
| `ADRAR_COOKIE` | `adrar` | Name of the authentication cookie (cookie token characters only) |
| `ADRAR_DIR_NAME` | `adrar` | Name of the subdirectory under `XDG_CONFIG_HOME` and `XDG_STATE_HOME` (token, `open.json`, extensions) |
| `ADRAR_UPLOADS_DIRNAME` | `.adrar` | Folder created in the project for attachments (`<cwd>/<name>/uploads`); only files under it are served |
| `ADRAR_APP_NAME` | `adrar` | Name shown in the page title, the manifest, the sidebar and the 401 page (up to 40 characters, no `<` or `>`) |
| `ADRAR_CLI_NAME` | name of the launcher (`adrar`) | Command name printed in the startup hint (`<name> url`); the launcher script sets it from its own file name, so a renamed or symlinked launcher is shown as such (letters, digits, `.`, `_`, `-`) |
| `ADRAR_DEBUG` | unset | Log every request |
| `XDG_CONFIG_HOME`, `XDG_STATE_HOME` | `~/.config`, `~/.local/state` | Token in `$XDG_CONFIG_HOME/adrar/`, state in `$XDG_STATE_HOME/adrar/` |

## Desktop layout & shortcuts

On a window at least 480 px wide with a mouse, the UI becomes a desktop workspace: a left sidebar (history arrows,
a tree of sessions), the conversation or a page filling the main
area, and an optional right context panel (see below). Above all of it a top bar (the same on every screen size) holds the symbol,
which breathes while any agent works, the `adrar` wordmark, the section tabs (Agents, My work, Repositories, History, Automations), a gear
for Settings and live counters (`2 working · 1 waiting`). On phones the bar sits above the Agents and History screens and its tabs scroll sideways.
Home opens with the Tifinagh greeting `ⴰⵣⵓⵍ`, a time-of-day greeting, a summary line, the composer, the agents that need you, the running agents and your
projects; on phones the composer is compact (text above one row: `+`, agent, folder, send). Below 1100 px (a tiled window) the sidebar and the context panel float over the page
instead of taking columns, and a button opens the sidebar. Touch devices keep the phone layout. Sheets open as centred dialogs.

| Shortcut | Action |
| --- | --- |
| Alt+H | Home (close the open chat) |
| Alt+M | My work |
| Alt+A | Automations |
| Alt+R | Repositories |
| Alt+N | New chat (Ctrl/Cmd+N is reserved by browsers) |
| Ctrl/Cmd+K | Search sessions, projects and GitHub |
| Ctrl/Cmd+B | Show or hide the sidebar |
| Ctrl/Cmd+. | Show or hide the workbench panel |
| Ctrl/Cmd+, | Settings |
| ? (outside a text field) or Ctrl/Cmd+/ | Keyboard shortcuts (a small floating window; Esc closes it) |
| Esc | Close the dialog or the open chat |

**Settings** is a page of its own (the gear at the right end of the top bar, `Ctrl/Cmd+,` or Ctrl+K). A category list on the left and a search box that filters settings by name: General (language, version), Agents (installed CLIs, command, how rules reach each one), Rules (level switcher, Markdown editor, live preview and the agents' own rule files), Automations & runners, GitHub and Server & security (both read-only: `ADRAR_GITHUB`, `ADRAR_GITHUB_WRITE`, host, port, allowed hosts, trust proxy and the config, state and extensions directories; never the token or the cookie; they are environment options, changed outside the page) and Shortcuts. On narrow windows the category list becomes a selector. `GET /api/settings` returns those read-only facts (same authentication as the other endpoints). Extensions can add a category with `Adrar.registerSettingsSection` (see the extension API below).

Sidebar and panel state are remembered in `localStorage` (`adrar.side`, `adrar.ctx`, and `adrar.sb*` for the agent
filter, grouping, width, collapsed folders and the show-automated / show-temporary / show-hidden toggles).

The sidebar has, from the top: back / forward arrows (history across Home, pages, chats and
sessions) and the collapse button; and the "Sessions" tree
with a filter menu (agent, group by project or date, show automated / temporary / hidden sessions) and a "+" for a new
chat. The tree has "Quick chats" (sessions without a project) and one folder per project; git worktrees are nested under
their main repository's folder. Rows are one line: the icon shows the state (spinner while working, amber dot while
waiting for you, green pull-request icon for an open PR, purple for a merged one, branch icon otherwise, dashed circle
outside git), the time shows on the right and turns into a "..." menu on hover (open, rename, pin, hide, terminal).
Live agents are marked in the tree (a green dot when idle); a collapsed folder with a waiting agent shows an amber
dot. Pinned sessions go first in their folder. The PR icon needs `ADRAR_GITHUB=1`: one `gh pr list` per repository,
cached 60 s and fetched lazily (`GET /api/prmap`). Sessions that are automated (no user messages, `claude -p` / SDK
runs recognised by the transcript's `entrypoint`, `codex exec` runs recognised by `originator`) and sessions in
temporary folders are hidden until shown from the filter menu. The row menu (right click or the "..." button)
renames, pins or hides a session; those choices live in `$XDG_CONFIG_HOME/adrar/sidebar.json`
(`ADRAR_DIR_NAME`), so they are shared by every device that opens the app. Drag the sidebar edge to resize it.
`GET /api/sessions` items (and terminals) carry `repo_root`, the main working tree of their git repository.

Pages in the main area: **My work** (your open PRs, review requests and assigned issues with a repository filter,
needs `ADRAR_GITHUB=1`), **Automations** (Alt+A, see below), **Repositories** (every local repository seen in your sessions, worktrees included, with branch,
changes, GitHub address and open PRs; `GET /api/projects?all=1`) and a repository page (local branch and worktrees,
"New chat here", and with GitHub: branches, releases, milestones, recent activity and a PR / issue search). Search
(Ctrl/Cmd+K) is a palette over pages, sessions, projects and, with GitHub, your work items.

## Home

With nothing open, the desktop main area is Home (also the "Home" item at the top of the sidebar, Alt+H):

- a greeting by time of day and a one-line status ("1 agent running · 1 needs you");
- a composer ("What should we work on?"): pick the agent, the folder (recent projects, or Browse) and, where the agent
  supports it, model and effort. Enter sends, Shift+Enter adds a line. Sending launches a session with the normal
  launch API, waits until the agent is ready and types the text as its first message, then opens it. If the agent never
  becomes ready (for example it asks to trust the folder) nothing is typed and the text is put in the new chat's box;
  the "+" button, paste or drag and drop attach files and photos: they are uploaded when you send, into the
  `.adrar/uploads` folder of the chosen project (`POST /api/upload?cwd=<folder>`), and listed in the first
  message as in a chat;
- "Needs your attention" (agents waiting for an approval or an answer, hidden when none), "Running now";
- "Projects": the six most recent project folders with branch, uncommitted changes, last session and, with
  `ADRAR_GITHUB=1`, a PR / CI badge; "New chat here" fills the composer, "Open last" reopens the last session;
- "Recent sessions".

`GET /api/projects` (per folder: name, cwd, branch, dirty count, last activity, session count, last session, remote,
GitHub badge data; cached 10 s, git with short timeouts) feeds it; `GET /api/mywork` (cached 120 s, refreshed in the
background, errors reported as unavailable) feeds the My work page, where "Work on this" fills the composer (folder = the
matching local repository when there is one); `POST /api/launch` accepts an optional `text` (first message,
returns `sent`). On a phone the Agents list gets a "Needs your attention" block on top.

Sessions in a temporary folder (under the system temp directory, `/tmp`, `/var/tmp`, or named like `tmp.XXXX`) have
kind `temporary`: they are not Projects; the sidebar lists them under "Quick chats" only after "Temporary" is switched on in the filter
menu.

## Workbench panel

The right panel (Ctrl/Cmd+.) is a tabbed workbench for the selected chat or session. Drag its left edge to resize it
(320 px to 70 % of the window, remembered; double-click resets), use the expand button for full screen (Esc returns).
The active tab is remembered per session.

- **Overview**: session (agent, model, effort, folder, branch, start, duration, turns), usage (context bar and tokens),
  activity as one line ("N actions, top 3 tools") plus the last 3 actions with "Show all", background work and a banner
  when an approval is pending. Read from the local transcript, no network.
- **Work** (labelled `#<PR>` when the branch has a pull request, else `#<issue>` when an issue is linked, else "Work",
  followed by `+a -d`): one scrolling column with the session's whole thread, live. It opens with the *Flow*: a branch tree with one
  lane per task in flight. The trunk is `develop` (or `main` in repositories without one), drawn under a `main` line with
  an arrow. Each lane forks down from the trunk, carries one dot per commit and the nodes branch → pull request → checks →
  merge, then rises back into the trunk. A release node (tag icon) links `develop` to `main`. A release branch, as in gitflow, ends in a tag
  node and rises into `main` at that release node instead. A release branch is one with a pull request into `main`, or one named
  `release/…` or `hotfix/…`; once its content is in `main`, it no longer counts as pending. The session's own lane comes
  first and is highlighted.

  The other lanes are the repository's other worktrees, its open pull requests and those merged into `develop` but not
  yet released. Up to six lanes are drawn; the rest are counted.

  Done nodes are green, and purple once the change is in `main`. The current node pulses: blue while running (the checks
  node spins), amber while waiting on a person, red when checks failed or the PR was closed. The line leading into it
  carries moving dashes and a travelling dot, and a node pops when its state changes. With `prefers-reduced-motion`
  nothing moves.

  A line below says what is happening to the session's change (commits, uncommitted changes, checks running or failed,
  ready to merge, waiting for the release), followed by a short list of the other tasks. A session on `develop` shows the
  commits not yet released. On `main` / `master` the Flow appears only when some task is in flight.

  It is the `flow` field of `GET /api/gh/work`. The session's PR comes from the PR data the tab already reads. The other
  tasks' PRs come from one cached `gh pr list` per repository (30 s). Worktrees and commit counts are read locally, and
  "in main" is checked with `git merge-base --is-ancestor` against the known `origin/main` (no fetch, so it is as
  fresh as your last fetch). Then: the linked *issue* (title,
  state, labels, assignees, collapsible description), the *pull request* of the branch (large title, state pill, author
  and age, description card, review / mergeability, agent actions and, with `ADRAR_GITHUB_WRITE=1`, the write actions),
  *Check Status* (the PR's checks grouped failed / pending / successful) together with the branch's *workflow runs*
  (in-progress runs show their step progress, a failed run shows the log of the failing step inline), the *Changes*
  (the git work tree of the session folder against HEAD with +/- bars, files this session touched marked with a dot,
  commits ahead of the base, a coloured unified diff per file; local `git` only) and a compact *Related* list: the
  repository's open PRs, open issues and latest runs in one list sorted by update time, with filter chips (All / PRs /
  Issues / Runs); a row opens its detail (see "GitHub workspace") inside the panel. "Open repository" goes to the
  Repositories page when the app offers one (`window.Adrar.openRepository(repo)`), else to GitHub. With no issue and no PR
  the changes come first, followed by "New issue" / "New pull request" (write flag) and "Link issue". Without
  `ADRAR_GITHUB=1` the tab shows the changes only.
  *Which issue*: a link you chose ("Link issue" / "Change", a searchable list of the repository's open issues; stored per
  session in `sidebar.json` under `links`, `POST /api/gh/link`) wins over the issue the PR closes, which wins over the
  number in the branch name (`feature/29-x`, `fix/30-y`, `29-z`, `issue-31`).
  *Live*: while the Work tab is visible and the page is visible, the session's PR / runs / issue are polled every 10 s
  (`GET /api/gh/work`), in-progress runs every 3 s (`GET /api/gh/run`), the related list every 30 s
  (`GET /api/gh/related`); the refresh button polls at once and "Updated Xs ago" shows the age of the data. When the
  server says it has just started to re-read (`refreshing`), the client asks again after 1.5 s instead of waiting for
  the next turn. Polling stops when the tab or the page is hidden. This works for history sessions too.
- **Terminal**: the same xterm.js view as the full terminal, for the live terminal of this session; it disconnects when
  you leave the tab.

Above the desktop message box, chips "Changes +a -d" and "#N" open the panel on the Work tab. The PR description is
markdown, sanitised like the chat. Agent actions ("Fix failing checks", "Address
review", "Prepare merge", "Work on #N", "Investigate this failure") only put a prepared prompt in the message box of the
live agent: nothing is sent until you press send. adrar stays read-only on GitHub unless you also set `ADRAR_GITHUB_WRITE=1` (see below).

**Extra terminals ("+")**: the "+" at the end of the tab strip opens "Shell here" (your `$SHELL -l` in the session folder)
or "Run command..." (one line, up to 500 characters, e.g. a dev server). Each becomes its own tab ("Shell" / "Run:
<command>") with the live xterm stream, a status dot (running / exited N; the output stays after the command ends) and
a close button that asks first and then kills it. They are plain tmux sessions named `<prefix>run-<id>` (a user option
`@adrar_parent` ties them to the session they were opened from, so the tabs survive reloads); they are listed apart from
agents (`shells` in `/api/sessions`), are never treated as agents (no transcript, no attention state, not restored) and
need no extra setting. Security: `POST /api/run {cwd, command, label, parent}` has the same token and Host/Origin guard as
`/api/launch` and the same power (it runs what you type as your user); `cwd` must be an existing folder and the command is
passed to the shell as one argument, never through a string built by the server.

**GitHub workspace** (`ADRAR_GITHUB=1`, reached from the Work view's related list, all through your own `gh` login):
- *Item detail*: click a PR or issue to open it inside the panel (back button): state, author, dates, coloured labels,
  assignees, milestone, linked items (closing references, "Closes #N", mentions), the description and the comments
  (markdown, sanitised), and for a PR the reviews, files changed (+/-), commits, checks and a compact timeline.
  `GET /api/gh/item?repo=&kind=issue|pr&n=` (cached 10 s).
- *Live Actions*: click a run to see its jobs and steps with status and duration; an in-progress run shows its progress
  and refreshes every 5 s while open. "View log" shows the log of the failed steps (`gh run view --log-failed`, last
  300 KB, ANSI stripped, monospace with line numbers). `GET /api/gh/run?repo=&id=`, `GET /api/gh/runlog?repo=&id=`.
- *Repo* view (the repository-wide lists and this view live on the Repositories page, not in the panel): description, default branch, visibility, stars, the 10 most recently updated branches (with their open
  PR), the latest 5 releases, open milestones with progress and the latest commits on the default branch
  (`GET /api/gh/repo`, one GraphQL query through `gh api graphql`, read-only).
- *Search and filters* in the PR and issue lists: text, state, label, author and assignee (`GET /api/gh/list`). Each value
  is validated and length-capped and passed to `gh` as a single argument.
- *Write actions* (only with `ADRAR_GITHUB_WRITE=1`, `POST /api/gh/action`): comment on an issue or PR, create an issue
  (title, text, labels from the repository), create a PR from the session's current branch (base = default branch,
  title and text prefilled from the branch commits; if the branch is not pushed it says "push first" and never pushes),
  add / remove labels, approve / request changes / review comment, merge (merge, squash or rebase, optional delete-branch;
  the button is disabled unless GitHub reports the PR mergeable, and failing or pending checks need a second, explicit
  confirmation) and re-run failed jobs. Each one first shows a dialog with the repository, the number and the exact text;
  nothing happens until you confirm, and cancelling does nothing. The server checks again: flag, token, Host/Origin,
  strict validation (repo `owner/name`, numbers, ids), size caps (text 65 KB, title 256 characters) and that the repository
  is the session's own or one of your recent projects. Text reaches `gh` through a private temporary `--body-file` (removed
  afterwards), never through a shell. After a success the related caches are dropped and the view refreshes. Texts are not logged.

Security note for `ADRAR_GITHUB_WRITE=1`: anyone holding the adrar token can then change your repositories with
your `gh` permissions (comment, merge, re-run). Keep the server on loopback or behind your own trusted access, and leave
the flag off unless you want this.

With `ADRAR_GITHUB=1` the PR author, reviewers and the PR / issue list authors and assignees get 20 px round avatars
loaded from `https://github.com/<login>.png?size=40` (login validated, lazy, no referrer, the initial as fallback). Without
`ADRAR_GITHUB` no external image URL is ever used. In the read-only session view the agent actions also appear when the
session has a live terminal: they open its live view and prefill the message box (still no auto-send).

Session data (`/api/context`, `/api/changes`) is fetched only while the panel is open and the page is visible: every 4 s
for live terminals and every 10 s for history while the Work tab is open. On a phone, "Details" in the session or
terminal menu opens Overview and Work (tap a file for its diff) as sections of a sheet (no terminal tab).

`GET /api/changes?term=<terminal>` or `?session=<id>` returns branch, base, ahead/behind, up to 500 files and up to 50
commits ahead of the base (cached 5 s per folder, `GIT_OPTIONAL_LOCKS=0`). `GET /api/diff?...&path=<file>` returns the
diff of one file of that list (200 KB cap; untracked files are shown as all added; binary files are flagged; any other
path is refused).

The context percentage is an **estimate**. Claude Code does not record the model's context window, so it is
assumed to be 200k tokens (1M if the model id contains `[1m]` or the last turn already exceeds 200k) and the used
context is the last turn's input + cache read + cache write. Codex reports its own window, so no estimate is
needed. Fields an agent does not record are shown as unavailable, never guessed: Gemini (agy) has no token usage,
file list or timestamps; Codex has no background tracking; Claude has no effort field.

`GET /api/context?term=<terminal>` or `?session=<id>` returns the data as JSON (same authentication as the other
endpoints). Transcripts are parsed incrementally and cached by file size and modification time, and `git` runs at
most once every 10 s per folder.

## Rules for agents

One place for the rules every agent should follow, kept in adrar and not in your repositories or in the agents'
own config files. There are three levels, and the higher one wins: **chat (local) > project > global**.

- Rules are **Markdown only**. **Settings → Rules** is one page: a level switcher (Global, or Project with a picker of the
  projects adrar knows), one Markdown editor per level, a live **What the agent receives** preview for the selected
  project (per agent, with how it is delivered, including unsaved edits) and **Files the agents already load**. **Rules for this
  chat** is in the chat's "more" menu and applies to that chat only. Each level is up to 20 KB, in priority order (chat,
  project, global), followed by a line telling the agent "If rules conflict, chat rules override project rules, which override
  global rules." The other levels' rules appear as plain collapsed notes; there is no conflict detection.
- **Migration**: the structured delivery policy of earlier versions (`stop_at`, `deploy`, `notify`) is gone from the UI. A layer
  in `rules.json` that still has policy values is converted when it is loaded into Markdown lines at the top of that layer's text
  ("Delivery: ...", "Deploy: ...", "When finished: ..."), and the policy is dropped on the next save. `POST /api/rules` still
  accepts `policy` for compatibility and converts it the same way; it is **deprecated**. The Work tab no longer has a Delivery line.
- **Files the agents already load**: for the selected project, per agent, the rule files the programs read by themselves. Claude:
  `~/.claude/CLAUDE.md`, the repository's `CLAUDE.md` and `CLAUDE.local.md`. Codex: `$CODEX_HOME/AGENTS.md` (default
  `~/.codex/AGENTS.md`), the repository's `AGENTS.md` and `AGENTS.override.md`. agy: `~/.gemini/GEMINI.md` and
  `~/.gemini/AGENTS.md`, and the repository's `GEMINI.md` and `AGENTS.md` (taken from agy's own bundled documentation and release
  notes: it has no help text for this). Only the repository root is listed; files in subfolders also apply to what is under them.
  Your own files (the user-level ones, and a repo-local file git ignores, such as `CLAUDE.local.md`) can be edited from the page with
  a line diff and an explicit confirmation before anything is written; files tracked by the repository (or not ignored by git)
  are read-only, change them through an issue and a pull request. A file is written only when you confirm it, never by itself.
  Writing is safe by construction: the client sends a fixed file id and the project folder, never a path; the server resolves
  the path, refuses links that leave the expected folder, refuses a save when the file changed since it was loaded (409, the page
  sends the hash it edited from; creating a missing file sends an empty hash), caps files at 64 KB and replaces the file
  atomically keeping its mode (new files are 0644, in a directory created if needed for user-level files).

A project is identified by its git `origin` URL (ssh and https clones and worktrees of a repository share it), or by the
repository path when it has no remote. A chat's rules are stored with the agent and its conversation id (for example
`claude:<id>`), not the tmux name, so they follow the conversation across restores. Everything is stored in
`$XDG_CONFIG_HOME/adrar/rules.json` (mode 600; chat rules under the separate `locals` key, at most 500, and those
not saved or used at launch for 30 days are pruned). A chat with no conversation id yet (the agent has not written its first
message) cannot have its own rules. When saving rules for a live chat adrar also sends a visible message into it
("Rules for this chat updated (adrar): ...", or a short one when they are removed), unless the agent is working or
waiting for an approval, in which case the rules are saved and the chat reads them at its next start.
When all levels are empty nothing is injected. The rules are handed to agents adrar starts (new chats, restored
sessions, resumes from the UI and automation runs): Claude Code gets `--append-system-prompt`, Codex `-c developer_instructions=...`,
and Gemini (agy), which has no system prompt, gets them as its first message (not on a resumed conversation, so a resumed agy chat
does not receive any level, its own included). A flag you pass yourself for the same purpose wins. The text reaches the agent through a
file under `$XDG_STATE_HOME/adrar/rules/` (mode 600) read at launch, so long rules do not hit tmux's command size limit. They are informative: adrar does not block any action. API:
`GET /api/rules?cwd=` or `?term=`/`?session=` (the latter add the chat's `local` layer), returning the layers (`{rules}` each), the `effective` result, the rendered `text` and the delivery method per agent, and `POST /api/rules` with `{scope, cwd, rules}` (and the deprecated `policy`) where `scope` is `global`, `project` or `local` (with `term` or `session`; the reply has `sent` when a message was tried).

## Terminal on desktop

On the desktop layout, the terminal view of an agent is a real terminal (xterm.js) that fills the main area: type
directly, 5000 lines of scrollback, colours, `Ctrl+Shift+C` copies the selection, `Ctrl+Shift+V` or right-click
pastes. The page only loads xterm.js when you open that view; phones and narrow windows keep the screen-capture view
with its key bar.

How it works: each open view runs its own `tmux attach-session -t =<name>` client on a pty (Python `os.openpty`, no
extra packages) and streams its output to the browser as Server-Sent Events (`GET /api/term/stream?name=`; the first
event `hello` carries the stream id). Keystrokes go to `POST /api/term/input` (`{id, data}`, at most 64 KB) and the
size to `POST /api/term/resize` (`{id, cols, rows}`, 20-500 by 5-200). Same token/cookie and Host/Origin checks as
every other endpoint; ids are random 128-bit values; at most 8 streams at once (HTTP 429 beyond that); a closed
page, a dropped connection or an ended session kills only that viewer's tmux client, never the session or other
clients. If the connection drops the page shows "Disconnected / Reconnect" and retries with backoff.

tmux's default `window-size latest` is left untouched: the window follows the size of the most recent viewer, so two
browsers (or a browser and a real terminal) attached to the same session resize it back and forth.

## Third-party software

`ui/vendor/xterm/` contains unmodified copies of [xterm.js](https://github.com/xtermjs/xterm.js) 6.0.0 and its fit
addon 0.11.0 (MIT licence, copyright The xterm.js authors; licence texts next to the files). Versions and the
registry integrity hashes are in `ui/vendor/xterm/VERSIONS`. They are served locally; nothing is loaded from a CDN.

## Languages

The UI is available in English (default) and Spanish. The language is taken from `localStorage["adrar.lang"]`
(`en` or `es`) when set, otherwise from the browser language (`es*` selects Spanish, anything else English).
On the desktop layout, Settings → General has an Auto / English / Español selector that stores the choice and
reloads the page; on other layouts set `adrar.lang` in the browser or rely on the browser language. Strings live in
`ui/i18n.js` (`t(key, vars)`); to add a language, add a dictionary there and an entry to the list.

The server sends language-neutral English labels and the UI translates them. The first message of a continued
(compacted) session starts with the marker line `[adrar:handoff]`; the UI detects it and shows a collapsed summary.

## Extensions

Drop `*.js` files into `$XDG_CONFIG_HOME/adrar/extensions/` (or the directory named by
`ADRAR_EXTENSIONS_DIR`) to add integrations without patching the core. Files are picked up on each page load, in
alphabetical order. Only regular files named with `[A-Za-z0-9._-]` and ending in `.js` count; dot files and symlinks
that point outside the directory are ignored. Each one is served at `/ext/<name>` to authenticated clients only
(same token/cookie, Host and Origin checks as everything else) and added to the page as
`<script src="/ext/<name>" defer>` just before `</body>`. With no extensions the page is served unchanged.

The page exposes `window.Adrar`:

| API | Meaning |
|---|---|
| `Adrar.on(event, fn)` / `Adrar.off(event, fn)` | Subscribe / unsubscribe. A listener added late is called once at once with the latest value, if any. Errors thrown by listeners are caught and logged to the console. |
| event `"agents"` | Array with one summary per terminal: `{name, agent, label, title, state, text, background, working, attention}` (`working` and `attention` are the raw flags: `state` also counts background processes and blocked actions). `state` is `"working"`, `"waiting"` (needs your answer or has a blocked action) or `"idle"`; `text` is what it is doing or asking (may be empty); `background` is the number of background processes. Emitted whenever the page receives fresh terminal status. |
| event `"visibility"` | `true` / `false` when the page becomes visible or hidden. |
| `Adrar.openTerminal(name)` | Opens that terminal in the Agents tab. |
| `Adrar.showHome()` | Goes to the Agents list. |
| `Adrar.current()` | `{tab, kind, terminal}` of the view on screen (`kind` is `"home"`, `"hist"`, `"term"`, `"sess"`…; `terminal` is the open terminal's name or `null`). |
| `Adrar.version` | adrar version string. |

Minimal example (`~/.config/adrar/extensions/title.js`) that shows how many agents wait for you in the tab title:

```js
Adrar.on("agents", list => {
  const n = list.filter(a => a.state === "waiting").length;
  document.title = (n ? `(${n}) ` : "") + "adrar";
});
```

**Security:** an extension runs with the full privileges of the page, so it can read the token-authenticated API and
control every session. Only install files you wrote or trust.

## Embedding

adrar can run inside another page (an iframe in a host shell) and let an extension hand the app bar and
visibility to that host. Nothing changes until an extension calls these functions. Combine them with the deployment
options above (`ADRAR_TMUX_PREFIX`, `ADRAR_COOKIE`, `ADRAR_DIR_NAME`, `ADRAR_UPLOADS_DIRNAME`, `ADRAR_APP_NAME`) to keep
existing sessions, token and folders, and with `ADRAR_ALLOWED_HOSTS` / `ADRAR_TRUST_PROXY` for the names and proxy the
host uses.

| API | Meaning |
|---|---|
| `Adrar.registerSettingsSection({ id, title, icon?, render(container) })` | Adds a category to the Settings page (desktop layout). `id` is 1–41 letters, digits, `_` or `-` and may not be one of the built-in ids (`general`, `agents`, `rules`, `automations`, `github`, `server`, `shortcuts`); `title` is a non-empty string (shown in the list and found by the search); `icon` is optional inline `<svg>` markup; `render(container)` fills the content area when the category is shown (errors are caught and logged). A section with the same id replaces the earlier one. Invalid input logs a warning and returns `null`; otherwise returns `{ unregister() }`. Optional: existing hooks are unchanged. |
| `Adrar.registerBarHost(host)` | `host = { update(state), detach?() }`. The local tab bar is removed from the page and `update(state)` is called with the bar state on registration and after every change (batched per microtask). Works at any time, also when the extension loads after start-up. One host at a time: a new one replaces the previous, which gets `detach()`. Returns `{ tap(what, id, i), setSpace(px), unregister() }`. |
| Optional host methods | `host.minimize(v)` when scrolling minimises (`true`) or expands (`false`) the bar; `host.modal(open)` while a sheet or menu covers the page (so the host can fade its bar). |
| `state` | Plain data, no functions: `{ tabs: [{id, label, icon}], selected, badges: {id: text}, tint, hidden, scheme, action: {icon, label, badge} \| null, accessory: {icon, title, subtitle, iconBg, image, buttons: [{icon, text, label, x}]} \| null }`. |
| `handle.tap(what, id, i)` | Runs what the local bar would: `what` is `"tab"` (with the tab `id`), `"action"`, `"acc"` (the accessory) or `"accbtn"` (accessory button number `i`). |
| `handle.setSpace(px)` | Bottom space the host covers; sets the `--k-bar-space` CSS variable (0 by default while hosted). |
| `handle.unregister()` | Brings the local bar back (the host gets `detach()`). |
| `Adrar.getBarState()` | The current state (same shape), for an initial sync; `null` before the bar exists. |
| `Adrar.setVisibility(true\|false\|null)` | Overrides `document.visibilityState` (for a page the host has hidden). Polling, the `visibility` event and the context panel all honour it; `null` follows the document again. |
| `Adrar.setPerf("low"\|"medium"\|"high"\|null)` | Sets `<html data-k-perf>` (the CSS drops costly effects at `low`); `null` returns to the level the page started with. |

On the desktop layout (`html.dsk`) there is no bottom bar; a registered host still receives the state and the page
shows nothing extra.

```js
const h = Adrar.registerBarHost({ update: s => hostShell.draw(s), detach: () => hostShell.clear() });
hostShell.onTab = id => h.tap("tab", id);
h.setSpace(hostShell.height);
```

## Security model

- **The token is full control of your user account.** Anyone holding it can make an agent run
  commands as you. Treat it like an SSH key. It is stored in `~/.config/adrar/token` (mode 600).
- Binds to **loopback only** by default. Binding elsewhere prints a warning.
- Every request must carry a `Host` that is `localhost`, `127.0.0.1`, `::1`, the bound address or a
  name in `ADRAR_ALLOWED_HOSTS` (otherwise 403; defends against DNS rebinding).
- Requests with an `Origin` header must be same-origin; a POST authenticated only by cookie must
  carry one. Scripts can POST without `Origin` using the `X-Adrar-Token` header. JSON endpoints
  require `Content-Type: application/json`.
- The cookie is `HttpOnly; SameSite=Strict`, plus `Secure` over HTTPS. It lasts 30 days and is renewed while you use the app.
- Tokens are compared in constant time; `--dangerously-skip-permissions` and agy auto mode are
  refused; uploads go only to a per-project `.adrar/uploads` folder (name configurable) with a size cap.
- To reach it from another device, prefer an SSH tunnel or a private network (VPN/Tailscale) and
  keep the default loopback bind, or put a TLS reverse proxy in front with `ADRAR_ALLOWED_HOSTS`
  and `ADRAR_TRUST_PROXY=1`. Do not expose the plain HTTP port to the internet.

## Automations

Recurring agent work that starts by itself on the machine where adrar runs: a nightly review, a digest of each
new pull request, a fix attempt when CI fails. Open **Automations** (Alt+A) in the left navigation. Start from a template
(PR triage digest, Nightly security review, Fix failing CI, Issue triage, Weekly dependency check) or create one from
scratch. Every automation is **off until you turn it on**.

An automation is: a name, a folder, an agent (with optional model and effort), a prompt, a mode, a trigger and limits.

- **Triggers.** *Schedule*: a 5-field cron expression (`minute hour day-of-month month day-of-week`, with `*`, lists,
  ranges, steps and month / day names) in the server's local time zone; presets (hourly, daily, weekdays, weekly) write it
  for you and the editor shows the next three runs. *GitHub*: a new pull request, a failed workflow run, a new issue, an
  issue that gets a label, or a review requested from you, optionally filtered by branch. GitHub events are found by
  polling every `ADRAR_AUTOMATIONS_POLL` seconds through your own `gh` login with read-only commands (`gh pr list`,
  `gh run list --status failure`, `gh issue list`, `gh search prs --review-requested=@me`); this needs `ADRAR_GITHUB=1`
  and the repository must be the folder's repository or a project you work in. The first poll only remembers what already
  exists, so old items never fire; each new event starts one run, and its number, title and link are appended to the prompt.
- **Kinds without AI.** An automation is an *AI agent* (above), a *Command* or a *Built-in tool*; the editor has a kind
  selector first. A **command** is a script (up to 4096 bytes, several lines allowed) run in the folder by your login shell
  (`$SHELL -lc`), so it gets your `PATH`. A **tool** is one of four scripts in the `tools/` folder, Python standard library
  only: `git-hygiene` (uncommitted changes, unpushed and already merged branches, missing worktrees), `gh-review` (open pull
  requests without a review or with failing checks, issues without labels; read-only `gh`, needs `ADRAR_GITHUB=1`),
  `deps-outdated` (npm, a project `.venv`/`venv`, Go, Cargo) and `run-tests` (detects `npm test`, pytest, unittest, `cargo
  test`, `go test ./...` or `make test`). Tools take no arguments. The first three only read (Propose mode); `run-tests` and
  every command run project code or arbitrary scripts (Act mode, with your permissions): saving one with a GitHub trigger
  asks for confirmation and only events from authors with write access start a run, as for agents. Exit codes: 0 nothing to
  report or success, 1 findings or failed tests, 2 could not run (not a repository, `gh` missing, no tests detected);
  a run is *done* on exit 0 and *failed* (`exit code N`) otherwise. The run is a tmux session like a shell started from the
  app (the session stays open at the end), the history shows the exit code and the last 200 lines (8 KB) of the output.
  Environment of a command or tool: `ADRAR_AUTOMATION_ID`, `ADRAR_RUN_ID`, `ADRAR_TRIGGER` (`manual`, `schedule` or
  `github`), `ADRAR_GITHUB_ENABLED` (`1`/`0`) and, for GitHub events, `ADRAR_REPO`, `ADRAR_EVENT`, `ADRAR_EVENT_NUMBER`,
  `ADRAR_EVENT_TITLE`, `ADRAR_EVENT_URL`, `ADRAR_EVENT_BRANCH`. Event data is written by other people: titles are cleaned
  to one line, the URL and branch are only set when they are valid, but a script must still never run them as code
  (quote them: `"$ADRAR_EVENT_TITLE"`). API: `kind` (`agent` by default), `command` or `tool`; `GET /api/automations` and
  `GET /api/info` list `kinds` and `tools`, and a runner that does not report them only offers agents.
- **Failure hand-off.** A command or tool automation may have `on_failure` (`{agent, model?, effort?, mode, prompt}`, validated
  like an agent automation). When a run ends `failed` with a non-zero exit code (not after a timeout, a closed session or a
  skip) and the automation still has `on_failure`, a separate agent run starts (`kind: agent`, `parent`, trigger
  `{type: "followup", run}`) with the prompt, the GitHub event data if any and the command output (200 lines, 8 KB, control
  characters removed, runs of `<` and `>` collapsed) between `COMMAND OUTPUT` markers as untrusted text. It does not count
  against `max_per_day`, respects the global concurrency limit (otherwise the failed run gets `followup_error`), and the parent
  run gets `followup`. An Act follow-up with a GitHub trigger needs `confirm_act`, and for a read-only tool the author is checked
  again. `GET /api/automations` reports `followup: true` when supported.
- **Modes.** *Propose* starts the agent read-only and asks for a report: Claude with `--permission-mode plan`, Codex with
  `--sandbox read-only --ask-for-approval on-request`, Gemini (agy) with `--mode plan`. An agent without a read-only mode
  cannot be used in Propose mode. *Act* is a normal session with the usual approvals: edits and commands still ask you, and
  waiting approvals show up in "Needs your attention" with an **Automation** chip. Dangerous bypass flags are never used.
  Saving an Act automation with a GitHub trigger asks for confirmation (`confirm_act` in the API), and its runs only start for
  events whose author has write, maintain or admin access to the repository (checked read-only through `gh`); other events
  are recorded as skipped. Run history shows a Propose or Act badge.
- **Limits.** At most `ADRAR_AUTOMATIONS_MAX` runs at once; an automation never overlaps itself (the extra run is recorded
  as *skipped*); a per-automation daily cap (default 10); and a missed-run policy for when the server was off: *skip* it or
  *run once* at start-up (for GitHub triggers, "once" runs one catch-up for the newest event). A run that exceeds
  `ADRAR_AUTOMATIONS_TIMEOUT` is marked *timeout*; its session stays open.
- **Runs.** A run is an ordinary tmux session (normal prefix) of the agent in the folder, marked with the tmux user
  options `@adrar_automation` and `@adrar_run`; the sidebar shows a small bolt on it. Status: running, waiting (the agent
  asks for something), done (the agent went idle after working, or the session ended), failed, skipped, timeout. The
  report is the last assistant message of the session's transcript. History per automation (trigger, times, session link,
  report) is on the page ("..." > History). Clicking an automation's card expands it and shows its last three runs
  underneath, with a link to the full history. In Propose mode a menu shown after the work (the agent offering its plan) counts
  as done.
- **Storage.** Definitions: `$XDG_CONFIG_HOME/adrar/automations.json` (written atomically, mode 0600, validated,
  at most 100, prompts up to 20 KB). Runs: `$XDG_STATE_HOME/adrar/automation-runs.jsonl` (last 2000, rotated);
  scheduler memory (next runs, seen GitHub ids, last check): `automation-state.json` in the same state directory.
- **API** (token required, like the rest): `GET /api/automations` (list with `next_run`, `last_run`, `running`),
  `POST /api/automations` (create, or update with `id`), `POST /api/automations/delete|toggle|run` (`{id}`),
  `GET /api/automations/runs?id=`, `GET /api/automations/templates`, `GET /api/automations/preview?cron=&n=`.
- **Safety.** Automations run agents with your account's permissions, unattended: that is why they start disabled, why
  Propose mode exists and why the GitHub side is read-only. Set `ADRAR_AUTOMATIONS=0` to turn the scheduler off.

## Run automations on a server

Automations run on this computer by default. To run them on an always-on server, install adrar there and connect
it as a runner.

1. **On the server.** Install `python3`, `tmux`, `git` and the agent CLIs you want (Claude Code, Codex, Gemini), log each
   one in as the account that will run adrar, and run `gh auth login` if you use GitHub triggers
   (`ADRAR_GITHUB=1`). Run adrar as a systemd user unit and enable lingering so it survives logouts:
   `loginctl enable-linger $USER`, then `systemctl --user enable --now adrar` (see `adrar.service`).
2. **Bind it to a private address.** `ADRAR_HOST=<private or tailnet address>`, and list the names clients will use in
   `ADRAR_ALLOWED_HOSTS` (the host name or address used in the runner URL, for example `server.tailnet.ts.net`). Or keep it
   on loopback behind a TLS reverse proxy with `ADRAR_TRUST_PROXY=1`. `adrar url` on the server prints its access token.
3. **Connect it.** Settings → Automations & runners, Add a runner: a name, the server URL and the token. Use "Test connection"
   to see its version and installed agents. The Automations page then shows a chip with where each automation runs, a
   filter, an offline banner per runner, and a "Runs on" menu in the editor (folders and agents come from the runner).

- **URL rules.** `https://` is required, except `http://` for localhost, RFC 1918 addresses, tailnet addresses
  (100.64.0.0/10) and `*.ts.net` / `*.local` names. No credentials, path, query or fragment in the URL. At most 10 runners.
  The name is resolved when you save it and again on every connection, and the connection goes to the address that was
  checked (no second lookup). Link-local (including cloud metadata 169.254.169.254), unspecified, multicast and reserved
  addresses are never allowed; with `http://` the name must resolve only to loopback, private, tailnet or IPv6 ULA addresses.
  The UI warns when an `http://` runner is not on loopback, because the token then travels unencrypted.
- **Token.** Stored in `$XDG_CONFIG_HOME/adrar/runners.json` (mode 0600), sent only to that runner in the
  `X-Adrar-Token` header, never returned by the API, never logged. A new URL needs the token typed again. Redirects are
  not followed. TLS is always verified; for a private CA set `ADRAR_RUNNER_CA` to the CA file.
- **Limits.** 8 s per call, 2 MB per answer. A runner that is down shows as offline without slowing the local list;
  runner lists are cached for 15 s.
- **API.** `GET /api/info` (version, agents, read-only agents, GitHub, scheduler), `GET /api/runners`,
  `POST /api/runners` (add, or update with `id`; the token is optional on update), `POST /api/runners/delete|test`,
  `GET /api/runners/data?id=` (folders and agents of a runner). Automation calls take `runner` (query or body).
- **Security.** Anyone with the runner's token can run agents on the server. Keep it on a private network, give the server
  account only what its automations need, and rotate the token by deleting its `token` file and restarting.

## Tests

```sh
python3 -m unittest discover -s tests
```

Tests use temporary HOME/XDG directories and a private tmux socket; they never start a real agent.
Some tests are skipped if `tmux` is missing.

<h2><picture><source media="(prefers-color-scheme: dark)" srcset="brand/readme/thanks-dark.svg"><img src="brand/readme/thanks-light.svg" width="120" height="16" alt=""></picture><br>Thanks</h2>

To everyone who opened an issue, tried a release or suggested a name. The Tifinagh lettering uses Noto Sans Tifinagh.

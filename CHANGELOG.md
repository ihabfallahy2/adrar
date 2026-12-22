# Changelog

## Unreleased

### MCP servers in the Store (#468)
- The Store has a Plugins / MCP servers switch. With `ADRAR_STORE_MCP=1` (off by default) the MCP servers come from the official MCP Registry: `GET /api/store/mcp?q=&cursor=` (server side only, fixed host and path, 15 s timeout, 10 minute cache, size cap, only active entries, one per name). Without the option the section explains how to turn it on and nothing is requested.
- `POST /api/store/mcp/install` (`{name, run, agent, values, alias?, confirm}`) re-reads the entry from the registry, rebuilds the command on the server (npm `npx`, PyPI `uvx`, OCI `docker run`, remote HTTP/SSE), validates every name, URL, identifier and value, and runs only the chosen agent's CLI (`claude mcp add -s user`, `codex mcp add`) with an argument list. `POST /api/store/mcp/remove` runs that agent's `mcp remove`. Both need confirmation. Secrets are never logged or returned, and are scrubbed from CLI errors.
- Agents do not cross: each action names one agent, installed state is read per agent from its own configuration (read only), Codex options it cannot take (SSE, custom headers) are shown as unavailable, and adrar writes no agent configuration itself. Settings > Server shows the option.
- Why: adding an MCP server meant reading its registry entry and typing `claude mcp add` or `codex mcp add` with its package, arguments and variables by hand.

## 0.30.0 - 2026-12-18

A Store for real Claude Code plugins, installed through Claude Code itself.

### Store for Claude Code plugins (#463)
- A Store page (desktop page, and a full-screen sheet on phones and from the skills sheet) lists the plugins of the marketplaces Claude Code keeps on disk, with search, category, marketplace and installed filters, an official mark, details with what a plugin brings, and install, uninstall, enable and disable through `claude plugin ...` after a confirmation. A marketplace-declared command is shown verbatim and accepted explicitly. No network request of adrar's own; refresh and add marketplace run Claude Code's own commands.
- Agents do not cross: store items belong to Claude Code and are never copied to other agents' folders.
- Why: finding and installing plugins meant leaving adrar for a terminal, although Claude Code already keeps its marketplaces (hundreds of real plugins) on disk.

## 0.29.0 - 2026-12-17

Find a session by what was said in it, and open a session from a link.

### Search inside sessions and links to a session (#456)
- The search palette (Ctrl/Cmd K) and History show an "In conversations" group: sessions of every agent whose user or agent messages contain every word of the search, case- and accent-insensitive, newest first, with a snippet. All sessions are searched, not only the 60 newest. The first search reads every transcript once; later ones only read what changed.
- `#s=<agent>:<id>` opens that session in the app; the session menu has "Copy link".
- A session id in an agent message (`claude:<id>` or a bare id) that names an existing session becomes a link that opens it inside adrar. Ids that name no session stay text.
- Why: search only matched a session's title, folder and last message, and only among the 60 newest sessions, so older conversations could not be found; an agent asked which session talked about something could only answer with a plain-text id.

## 0.28.0 - 2026-12-17

On the tailnet, adrar can let you in without its token link.

### Tailscale users enter without the token (#446)
- New opt-in `ADRAR_TAILSCALE_USERS`: listed Tailscale logins arriving through `tailscale serve` need no token and any host name works. The `Tailscale-User-Login` header is honored only when adrar is bound to loopback and the peer is loopback; otherwise it is ignored. A POST still needs an `Origin` of our own page (`https://<Host>` is accepted for these users) or the token header.
- Settings > Server shows how many users are listed.
- Why: from tailnet devices adrar needed its token link.

## 0.27.3 - 2026-12-16

A message sent from the chat arrives once.

### Chat: a sent message is sent once and its Enter is confirmed (#441)
- A second tap or Enter while a message is still on its way no longer sends it again.
- After typing a message into the agent, adrar checks that the text left the input box and presses Enter again if it did not. A screen without an input box, or a box already showing the agent's grey suggestion of the same text, still gets a single Enter.
- A message waiting to appear in the chat is matched to the transcript by its text first, so no grey copy is left behind.
- Why: on a slow connection a message was sometimes sent twice, and an Enter that arrived while the agent was still taking the text was lost, leaving the message unsent in the input box.

## 0.27.2 - 2026-12-15

A long agent reply with an HTML demo shows the preview instead of the code.

### Chat: agent replies keep up to 60,000 characters (#432)
- Agent messages now reach the chat with up to 60,000 characters; tool output keeps its short limits.
- Why: agent messages were cut at 4,000 characters like tool output, so a longer reply lost the closing fence of its HTML block and the chat showed the code instead of the preview.

## 0.27.1 - 2026-12-15

The large HTML preview zooms with a pinch.

### Preview: pinch to zoom in the large HTML preview (#420)
- Pinch with two fingers on the large preview of an HTML block or file to zoom out or in; one finger still scrolls and taps the page. The − / + buttons stay.
- To report pinches, the previewed page gets a small script at its end (in the chat block's preview, and in HTML files served under /preview/). adrar accepts its messages only from the open preview and keeps the zoom between 25% and 200%.
- Why: the preview runs sandboxed, so its touches never reach adrar and a pinch could not zoom it.

## 0.27.0 - 2026-12-15

Decisions no longer fill Home: they have their own Pending tab, and Home shows how many are waiting.

### Pending: a dedicated inbox for decisions, with a counter in the top bar (#419)
- A Pending tab (Alt+P) holds everything waiting for you, grouped by cause: Blocked (an agent waiting for an approval or an answer), Decisions (a suggested next step), Marked by you and Later. Compact rows show the session, its folder, how long it has waited and what it asks or suggests, with Now (Reply for blocked agents), Later and Dismiss; Decisions and Later have "Dismiss all", and on a computer j/k move the selection, Enter or n opens it, l postpones it and d dismisses it.
- Home keeps a card only for blocked agents; open decisions collapse into one line, "3 decisions pending", which opens Pending. The Later section moved to Pending.
- The Pending tab carries a count of blocked agents plus open decisions (blue when an agent is blocked); the browser title uses the same count, and the "N waiting" counter in the top bar opens Pending.
- A suggestion left open for a day moves to Later by itself.
- Why: with automatic detection on, every finished chat added a large card with three buttons to "Needs your attention", so the list grew long and pushed the rest of Home down.

## 0.26.0 - 2026-12-15

A phone widget can show which agents need you, without the token: an opt-in, read-only status route.

### Opt-in read-only status route for Home Screen widgets (#412)
- `ADRAR_PUBLIC_STATUS=1` turns on `GET /api/status`: the counts and, per agent terminal, its title, agent, project folder and state (`waiting`, `working`, `idle`). It needs no token, answers only to loopback and tailnet peers, keeps the Host check, returns no questions, paths, output or tool details, and changes nothing. Off by default.
- Why: a Home Screen widget runs its requests on the phone and cannot hold a secret, so it could not read any part of the API. The Security page states what the route exposes and how to publish it over https in a tailnet.

## 0.25.2 - 2026-12-15

On a phone, chat tables stay readable and the large HTML preview can zoom out to show a wide page whole.

### Mobile: readable chat tables, zoom in the large preview (#409)
- Chat tables on a phone keep whole words, give each column a minimum width and scroll sideways inside the message.
- The large preview of an HTML block or file has − / + zoom buttons; tapping the percentage goes back to 100%. Zooming out lays the page out wider and scales it into the screen, so a page wider than the phone shows whole.
- Why: the chat's break-anywhere wrapping squeezed table columns to one letter per line, and pages wider than the phone were cut off on the right with no way to see the rest.

## 0.25.1 - 2026-12-14

On a phone, the History tab's new-chat button no longer floats over a chat opened from History.

### History: hide the new-chat button over an open chat (#400)
- The floating "+" button of the History tab hides while a chat or session is open on top of the list, and returns when you go back to it.
- Why: the button is fixed-positioned beside the tab's view stack, so it stayed over the open chat and overlapped its working bar.

## 0.25.0 - 2026-12-14

The Work page lists every open issue of your repositories, not only those assigned to you, and filters them.

### Work page: every open issue of my repositories, with a filter (#394)
- The Issues section, and the "Open issues" tab of a repository page, now show the open issues of the repositories of your recent projects together with the issues assigned to you anywhere, newest first.
- A filter in the Issues section picks All, Assigned to me or Unassigned, and is remembered. Each issue shows who it is assigned to.
- Why: the list only ran `gh search issues --assignee=@me`, so in a repository where issues are rarely assigned it looked empty although many were open.

## 0.24.2 - 2026-12-14

Automations no longer run project code under a read-only tool, and an Act follow-up never starts unconfirmed or with other people's text from gh-review.

### Automations: deps-outdated runs in Act mode and no longer runs a pip from the project (#166)
- `deps-outdated` ran pip as `python -m pip` from the project folder. A `pip.py` or `pip/` placed there ran instead of pip, as the server user, under a tool marked read-only. pip now runs with `-I`, which keeps the project folder off the import path.
- The tool is no longer marked read-only. It still runs the project's own virtualenv interpreter, and npm, Go and Cargo read the project's configuration, so it now runs in Act mode. With a GitHub trigger that means confirming on save, and only authors with write access start it. Automations saved earlier switch to Act when loaded.
- When pip cannot run, the tool now says it could not check, instead of reporting "up to date".

### Automations: an Act follow-up asks on every trigger, and gh-review's output never reaches one (#165)
- Saving a command or tool automation with an Act follow-up now asks for confirmation on every trigger, not only GitHub ones. The confirmation is stored with the follow-up.
- `gh-review` prints titles that anyone can write, so its follow-up can only propose. The editor disables Act there and says why.
- Act follow-ups saved before this change, or fed `gh-review` output, run in Propose mode. They are skipped when the agent has no read-only mode.
- Why: on a schedule trigger, an unconfirmed Act follow-up started unattended with an outsider's issue title in its prompt.

## 0.24.1 - 2026-12-14

On phones and tablets, long terminal lines wrap to the screen width and boxes are cut to it: nothing scrolls sideways.

### Phone: terminal lines wrap to the screen width (#381)
- On phones and tablets the terminal view wraps long lines to the width of the screen instead of cutting them at the right edge; nothing scrolls sideways. Why: anything wider than about 45 columns could only be read by scrolling sideways. Box borders drawn for a wider terminal are cut to the screen, and rows framed by `│ … │` drop their right edge so their text wraps like any other line. Only the view changes: the terminal keeps its size, so the desktop and the agent are not affected. "Fit width to the screen" still makes the CLI redraw at the phone's width, and measures the characters correctly again with wrapping on.

## 0.24.0 - 2026-12-14

The first-access welcome screen gets adrar's own backdrop: large Tifinagh letters drifting behind the card, and an animated entrance.

### Welcome screen: Tifinagh backdrop and entrance (#376)
- The first-access welcome now shows large Tifinagh letters of ⴰⴷⵔⴰⵔ and ⴰⵏⵙⵓⴼ drifting slowly behind a translucent card, over a soft ochre glow; the card and its contents rise in one after another and the symbol breathes in a halo. Decorative only, in light and dark, and still with reduced motion.
- Why: the first screen a new browser sees was a plain card on a flat background, with nothing of adrar's identity around it.

## 0.23.1 - 2026-12-14

An HTML preview's address is of no use without your login, and HTML blocks in the chat stay off the network.

### HTML file previews: a leaked address is of no use without the login (#356)
- A preview key now does nothing until a request with adrar's cookie or token opens it. The preview frame's own load carries the cookie. After that the key serves the page's files (which load without the cookie) until 30 minutes pass without a request.
- Every Preview press mints a new key.
- `/preview/` answers `Access-Control-Allow-Origin: null` (the page's own opaque origin) instead of `*`.
- Why: the key in the address was the only credential for 12 hours, and any site that learned it could read the folder.

### Chat HTML previews: no way out to other hosts (#357)
- An HTML or SVG block previewed in the chat now carries a Content-Security-Policy that keeps it off the network. Inline scripts and styles, `data:` and `blob:` still work, and libraries can still load from jsDelivr, unpkg, cdnjs and esm.sh (plus Google Fonts for fonts). Other hosts are refused: no external images, `fetch()` or forms.
- Why: the sandbox already kept a block away from adrar, but a block could still contact any host, either to track or to send out what it shows.

## 0.23.0 - 2026-12-14

Every state icon that can mean more than one thing now shows its cause, and file previews stay off the network.

### State icons by cause for the other states (#364)
- Loading, working, free, paused, offline and done split into the causes the app tells apart, each with three animated variants of its own: loading data, signing in and running a tool; a background task, checks and an automation running; nothing running; a task stopped and a run skipped; a terminal disconnected; and a background task, checks, a sign-in and an automation done. States with a single cause keep their variants as alternatives of that cause. Why: a variant should never stand for a different cause, so the symbol says what is happening.
- Broken stroke moves from the generic Error to Connection error, as its default and now animated: the halves try to rejoin, a spark jumps and they fall apart again. It replaces Gap; the generic Error gets Tilt instead. A saved pick of a variant that moved falls back to the default.

### HTML file previews: web assets only, and no way out to other hosts (#355)
- A file preview now serves only web assets from the page's folder (HTML, scripts, style sheets, JSON, CSV, images, fonts, audio, video, WebAssembly, 3D models). Keys, configuration files, databases and other files next to the page get 404.
- Its Content-Security-Policy keeps the page off the network. Images, frames, media and `fetch()` reach only its own folder. Scripts, style sheets and fonts may also load from jsDelivr, unpkg, cdnjs, esm.sh and Google Fonts.
- Why: a key gives a script-capable page the whole folder, and nothing stopped it from sending those files to any host.

## 0.22.2 - 2026-12-14

On phones and tablets the terminal mode of a chat is readable again: dark and opaque, with nothing showing through.

### Phone: the terminal mode is readable again (#361)
- On phones and tablets the terminal view of a chat was transparent: its header, chips and terminal let the Home page show through, and in light mode the terminal text was light on light. Forcing the view dark left two colour variables referring to each other (`--k-bg` and `--chat-bg`), which made both invalid; the view now keeps its own dark background. The desktop was not affected.

## 0.22.1 - 2026-12-14

On a phone inside a host shell, History's new-chat button no longer hides under the host's bottom bar.

### History: the new-chat button stays above an embedding host's bar (#360)
- On a phone inside a host shell that takes over the bottom bar, History's floating + button sat under that bar. Why: it was placed a fixed 24px from the bottom and ignored the space the host reserves with `setSpace(px)`. That space is now also exposed as the `--k-host-space` CSS variable (0 when there is no host) and the button stays above it.

## 0.22.0 - 2026-12-14

The error symbol says what failed: processing, checks, connection or authentication, each with its own animated variants.

### Error icons by cause (#351)
- The error symbol now says what failed: **processing error** (a tool, background task or automation failed), **checks failed** (tests, CI or pull request checks), **connection error** (a request to an outside service) and **authentication error** (expired session, access denied). Each cause has three animated variants of its own, chosen in Settings → Icons and listed on the website's Icons page. Why: the three error variants read as different kinds of failure while they were only visual alternatives of one state.
- `AdrarUI.stateIcon` accepts `"<state>.<cause>"` (`error.processing`, `error.checks`, `error.connection`, `error.auth`); an unknown cause falls back to its base state, and plain `error` keeps its meaning and variants.

## 0.21.0 - 2026-12-13

HTML files an agent writes can be previewed from the chat with their style sheets, scripts and images.

### My work: the tapped pull request card renders properly again (#341)
- On a phone, the card shown under "When you tap a pull request" (or an issue) sat beside its heading, ran the title into the repository and number, and drew its buttons as small pills; on a wide screen it showed even though the rows already carry those actions. Why: the page shared the `wk-acts` and `wk-btn` class names with the session panel's Work view, whose stylesheet loads later and won. The page now uses its own class names.

### Preview the HTML files an agent writes (#339)
- When an agent writes or edits an `.html` file, the chat shows a **Preview** button under that group of actions (visible with the actions folded). It opens the large preview with the page loaded from its own folder, so style sheets, scripts (modules included), images and `fetch()` of its own files work, plus **Open in a new tab**. Why: agents often write a demo to disk with its assets, which a chat block cannot show.
- `POST /api/preview` (`{path, cwd?}`) returns `/preview/<key>/<name>`. The key is random, kept in memory for 12 hours (64 at most) and reads only the file's folder (never the home folder itself or `/`): no dot-files or dot-folders, no `..`, nothing outside once links are resolved. Under `/preview/` the key is the only credential (no cookie or token read or set; the Host check stays), and every response carries `Content-Security-Policy: sandbox allow-scripts`, `nosniff`, `no-referrer` and `no-store`, so the page has an opaque origin even in its own tab. For its module scripts and `fetch()` to work from that origin, `GET /preview/` accepts `Origin: null` and answers `Access-Control-Allow-Origin: *`; every other path keeps its Origin rules.

## 0.20.1 - 2026-12-13

The website now deploys by itself with every release.

### The website deploys with every release (#340)
- The Pages workflow runs on every push to `main`, so the website and its Releases page follow each release without a manual deploy; it can still be started by hand. A failed deploy is retried once after a minute, since GitHub Pages sometimes fails a deploy that succeeds on the next try. Why: the site was deployed by hand from `develop` and fell behind after releases.

## 0.20.0 - 2026-12-13

The Connect GitHub card draws the repositories adrar can see as branches of your account.

### Connected repositories drawn as branches (#330)
- Once connected, the Sign in with GitHub card draws the repositories the GitHub App can see as branches of your account: alphabetical, the first 6, a lock on private ones, `owner/` in grey for repositories that are not yours, "+N more" and a last node that manages them on GitHub (it replaces the "Manage repositories" button). Clicking a repository opens it with `Adrar.openRepository`: the repository page for a known project, GitHub otherwise.
- New `GET /api/gh/auth/repos` (needs a connection; cached 30 seconds) lists `GET /user/installations` and each installation's repositories with your own token, only while Settings > GitHub is open and you are connected. No other network access.

## 0.19.0 - 2026-12-13

Agents' HTML and SVG answers show as live previews in the chat, and adrar is licensed under Apache-2.0.

### Apache License 2.0 (#327)
- adrar is now licensed under the Apache License 2.0: `LICENSE` holds the unmodified text and `NOTICE` the copyright line ("the adrar contributors") and the bundled xterm.js. The README gains a License section, `CONTRIBUTING.md` says contributions come under the same license, and the FAQ (English and Spanish) answers the license question, which said "To be announced". Why: the repository is public, and without a license its code could not be reused; Apache-2.0 adds a patent grant, covers contributions without a separate agreement and gives no rights to the adrar name or brand.
- The README's Tests section, cut off by an earlier edit together with the start of "Third-party software", is restored.

### HTML and SVG previews in the chat (#328)
- A fenced `html` or `svg` block in an agent message is shown as a live page with a Preview / Code switch, Expand and Copy. The frame follows the page's height up to about 70% of the window; Expand opens it large (a wide dialog on the desktop with a Wide / Phone width switch, full screen on phones) with Reload. GitHub text rendered with the same Markdown stays as code. Why: agents often answer with a small demo or mock-up, and seeing it meant copying it into a file and opening it by hand.
- The page runs in an `<iframe srcdoc>` with `sandbox="allow-scripts"` and no `allow-same-origin`: an opaque origin, so it cannot read the cookie or token, call the API or reach the page. No server change and no request from adrar.

## 0.18.0 - 2026-12-13

The Connect GitHub card draws the connection between adrar and your GitHub account.

### Sign-in card with the connection drawn (#318)
- Settings > GitHub > Sign in with GitHub now opens with the adrar symbol and your GitHub account (your avatar once connected, loaded only with `ADRAR_GITHUB=1` like the other avatars) joined by a dashed line. The node in the middle is a state symbol: resting before connecting, loading (with a moving line) while the code is pending, done with a green ring when connected, error when the connection expired.

## 0.17.1 - 2026-12-13

The website gains a Releases page, generated from this changelog.

### Releases page on the website (#315)
- The documentation (English and Spanish) gains a **Releases** page under a new "Project" heading: every version with its date, summary and changes, newest first, each with its own anchor (`#v0-16-0`), in "On this page" and in the search. Issue numbers link to GitHub. The Spanish page keeps the notes in English, as the changelog is written. It is linked from every documentation page and the landing footer.
- `tools/site_releases.py` (standard library only) builds the page and its search entries from `CHANGELOG.md`, leaving out "Unreleased"; a unit test fails when the page is out of date, and the release step in `AGENTS.md` now runs it. Why: the release notes were only on GitHub, and a generated page cannot drift from the changelog.

## 0.17.0 - 2026-12-13

A chat can continue in a new one without AI: adrar drafts the first message from the transcript and you edit it before it is sent.

### Continue in a new chat without AI (#263)
- The chat's more menu gains **Continue in a new chat (no AI)**, for every agent. adrar builds a draft from the chat's transcript itself, with no model call and no new network access: the original request, the last messages, the files the chat edited, the git branch (and its pull request when GitHub is on and already known) and where the old transcript is. You edit it in a sheet, then it is sent as the first message of a new chat of the same agent in the same folder. An option, off by default, closes the old chat afterwards. New endpoints `GET /api/handoff?id=` (the draft) and `POST /api/handoff` (`{id, text, close?}`).

## 0.16.0 - 2026-12-13

The agent's suggested next message can be sent with one click.

### Send a suggestion with one click (#301)
- The suggestion chip above the message box (the agent's suggested next message) only filled the box. Settings > General > Suggestions gains a switch, off by default: "Send a suggestion with one click". When on, the chip reads "Send: ..." and a click sends it straight to the agent; Tab still only fills the box. Stored as `suggestionSend` with the shared preferences (`/api/sidebar`), so it applies on every device.

## 0.15.0 - 2026-12-13

Each state can use any of its animated icons, Connect GitHub works without setup and links to the app install, agents can be asked to restart what serves a change, the choice card breathes better, and web addresses in the chat are clickable.

### Choose the icon of each state (#283)
- Settings has a new Icons section with one row per state and a tile for each of its animated variants (22 more than the app shipped, from the states board), with live previews, the default marked and a "Restore defaults" button.
- The pick is kept in the browser (`adrar.si`) and applies at once to every symbol of that state. `AdrarUI.stateIcon` gains `variants`, `choice`, `choose`, `reset` and a `variant` option; existing calls are unchanged.

### GitHub App defaults (#297)
- Connect GitHub works out of the box: the public client id and slug of the adrar GitHub App (`adrar-app`) are the defaults. `ADRAR_GITHUB_CLIENT_ID` and `ADRAR_GITHUB_APP_SLUG` still override them.

### Install link for the GitHub App (#289)
- After connecting, Settings > GitHub shows "Choose repositories" (a link to install the GitHub App) when the app is not installed for you yet, and "Manage repositories" otherwise. adrar checks the installations with `GET /user/installations`, cached 30 seconds. `GET /api/gh/auth` gains `installed` and `install_url`; new option `ADRAR_GITHUB_APP_SLUG`.

### Restart after a change (#285)
- Settings > Rules gains a switch, off by default: "Ask agents to restart what serves a finished change". When on, one rule is added to what every agent receives ("After you finish a change the user asked for, restart whatever serves it..."), so changes become visible without asking. It applies to sessions that start afterwards; adrar itself runs nothing. Stored as `restart` in `rules.json`; `POST /api/rules` accepts `{"scope": "restart", "on": true|false}`.

### Choice card spacing (#279)
- The choice card ("Waiting for you") breathes better when questions or option descriptions are long: more padding and space between options, a clear gap between an option's title and its description, and the number stays on the first line.

### Clickable web addresses in chat messages (#299)
- A bare `http(s)://` address in a message is now a link, and so is an inline code span that is exactly one address (it keeps its code style), such as `https://github.com/login/device` in sign-in instructions. Trailing punctuation and a closing parenthesis the address did not open stay outside the link. Links open in a new tab; code blocks are unchanged.

## 0.14.0 - 2026-12-13

My work loads in milliseconds, Home shows the decisions agents leave for you, adrar can sign in to GitHub with its own token, the UI uses the state symbols everywhere, and the site gains an Icons chapter.

### My work loads at once (#273, #275)
- My work ran its three GitHub searches and then one request per pull request for its checks one after another: about 10 s with ten open pull requests. They now run in parallel (about 2.4 s).
- The last good result is kept in the state directory (`mywork.json`, 0600) and served right away after a restart, then refreshed in the background as before; before, every restart meant waiting for GitHub again. Errors are never saved.

### Pending decisions on Home (#284)
- An idle agent that ends its turn with a suggested next step (the ghost text of its input box) now appears in "Needs your attention" on Home as a decision for you, with **Now** (opens the session), **Later** (moves it to a "Later" section that survives restarts) and **Dismiss** (a different suggestion in the same session shows again). A session can also be marked by hand from its menu.
- Settings > General > Pending decisions turns the automatic detection off for people who prefer not to be nudged; marks made by hand always show. Stored with the other sidebar preferences (`pending` and `pendingAuto` in `/api/sidebar`); no new network access or background behaviour.

### Sign in with GitHub (#189)
- Until the public GitHub App is registered, Connect needs `ADRAR_GITHUB_CLIENT_ID` set to the client id of your own GitHub App; without it the card says sign in is not configured and nothing else changes.
- Settings > GitHub gains "Connect GitHub": the OAuth device flow of a GitHub App. adrar shows a short code, you approve it at github.com/login/device, and adrar keeps its own token (0600, in the state directory) and gives it to `gh` as `GH_TOKEN`. Without it `gh` keeps using your own login, so existing setups do not change. Disconnect removes the token.
- Opt-in and explicit: it needs `ADRAR_GITHUB=1`, nothing is sent to GitHub until you press Connect, and write actions keep their confirmation. New option `ADRAR_GITHUB_CLIENT_ID` (a public client id) selects the GitHub App; new endpoints `GET /api/gh/auth` and `POST /api/gh/auth/start|poll|disconnect`.

### State symbols where the UI used spinners, dots and text (#280)
- The tool-call spinner and the list and project loading texts use the `loading` symbol; the typing indicator uses `working`.
- Blocked-action prompts use `permission`; a session also open in a terminal shows `openOnPC`; attachment progress shows `uploading`; the next run of an automation shows `scheduled`.
- The terminal disconnected banner and the offline error use `offline`; the "retrying" line uses `reconnecting`.
- Background tasks drop their hand-drawn check, cross and stop for `done`, `error` and `paused`.
- `closed` has no moment in the UI yet and stays unused.

### Icons chapter on the site (#276)
- The documentation (English and Spanish) gains an "Icons" chapter that lists the 15 states with all 37 animated variants of the states board, in light and dark, marks the variant adrar uses and can show the resting symbol or every icon in its state.

## 0.13.3 - 2026-12-13

Fixes a chat that stopped updating after its conversation was resumed in another folder.

### Chat of a conversation resumed in another folder (#262)
- A conversation resumed from another folder (for example after the project folder was renamed) has two transcripts with the same id, and adrar read the first one it found, which no longer changes. Its chat stopped updating: a sent message turned grey and disappeared although the agent had received it and answered. adrar now reads the transcript written last, and the session list shows each conversation once.

## 0.13.2 - 2026-12-13

Maintenance release with no change to the app: the Pages workflow moves to the current artifact upload action and a browser check that failed now and then in CI is fixed.

### Pages workflow (#260)
- `actions/upload-pages-artifact` goes from v3 to v5, the update Dependabot proposed in #255. Since v4 it leaves hidden files out of the artifact; `site/` has none, so the published site does not change.

### flow_check (#226)
- The "PR opened, checks running" step read each part of the lane separately while the lane was being redrawn, so one read could see the old lane and another the new one, and the check failed now and then in CI. It now reads every part in one evaluation and waits until all of them hold together.

## 0.13.1 - 2026-12-11

The app screens now match the approved designs on PC, tablet and phone, in light and dark. 0.13.0 had put the new top bar on top of the old sidebar and bottom tab bar; this release replaces them: one navigation on every size, the session sidebar only beside a chat on PC, and phone layouts of their own instead of the PC ones made smaller.

### Settings screen as on the boards (#241)
- Settings has the boards' layout on PC and tablet: title, a search field over the category column on the left, and the selected category's sections as titled cards on the right. The category selector is gone.
- On the phone Settings is a grouped list (Appearance, Work, System) with coloured icons and the current value (language, installed agents, GitHub access); tapping a row opens the category with a back link and hides the top bar, which stays on the list. Extension sections join the System group.
- No settings added or changed. The boards' Theme and Animations rows and the separate About entry have no setting behind them and are not drawn; About stays under General.

### Automations screen as on the boards (#240)
- The Automations page has the boards' layout: title and lead, All / Active / With failures filters with counts, and one card per automation with schedule, kind, mode tag, on/off switch, the state icons of its last runs, Run now and the more menu. The expanded card lists its last runs under a heading, with Investigate on failed runs (opens its session, or the history). The old Active / Inactive sections are replaced by the filter; the old page strip is hidden on this page.
- On the phone each automation is a row (name, schedule, last-run icons, kind and mode, switch); tapping opens it with its runs and Run now, a floating button creates a new one, and the top bar with the section tabs stays visible. Templates stay reachable below the hint.

### Repositories list and detail as on the boards (#239)
- The Repositories page is a title, a filter and a card grid (name, changes or clean, branch, worktrees, GitHub slug, open pull requests, last activity); on the phone it is rows with the repository initial and a chevron. The old page strip is gone.
- The repository page has a back link, name, branch and changes, "New chat here", "Open on GitHub", the search, open pull requests (with checks state) and issues, and the sessions in that repository (including its worktrees), followed by the existing worktrees and GitHub summary. On the phone it has PR / Issues / Sessions tabs and a fixed new-chat button, with a single top bar. Pull requests and issues listed are your own (from `/api/mywork`), as the repository data has no per-repository open list; the search still finds any. No API change.

### My work screen as on the boards (#238)
- My work is laid out as on the boards: big title, filter chips and three sections (My pull requests, Review requested, Assigned issues) of rows with a state symbol, repository, number, age, a draft tag, "Work on this" and an open-on-GitHub button. The old page strip under the top bar is gone.
- Each of your own pull requests shows its checks state (passed, running or failed) with the matching symbol; `/api/mywork` gains a `checks` map for it (one extra `gh pr view` per pull request, read-only). Review requests and issues have no checks data and show a neutral symbol or dot.
- Phone: one top bar, a segmented control (My PRs / Review / Issues), compact rows with a chevron and, when a row is tapped, a card with its actions. Not on the boards' data: approvals and the "ready to merge" label.
- `tests/home_check.mjs` covers the layout on PC and phone (sections, segmented control, actions, no sideways scroll).
- Fix: going back from the phone size to the PC size (rotating a tablet, resizing a window) left Home bound to the hidden phone block, so "Work on this" and the folder picker filled a composer you could not see.

### History screen as on the boards (#237)
- History is a real page: title and session count, search field, agent filter chips (All, Live and each agent), a by date / by project switch and grouped rows (state icon, title, agent and folder, relative time; the branch too on PC). Full width under the top bar on PC and tablet, with no sidebar; the sidebar inside a chat is unchanged.
- Phone: full-width grouped list, swipe a row to pin or hide it (the same pinned and hidden sessions as the sidebar), a floating new-session button, and a single top bar.
- The 0.13.0 stop-gap that showed the sidebar list as the page is removed. Not on the boards' data: the "x2" badge of repeated titles and the branch on phones.
- `tests/shell_check.mjs` covers History on PC (page, search, filters, groups, opening a row) and phone (grouped list, no sideways scroll).

### App shell and Home match the boards (#233)
- PC: Home and the other pages use the full width under the top bar. The session sidebar (with back, forward and collapse) now appears only while a chat or terminal is open, to switch sessions. History on the PC is the full-width session list instead of the phone list squeezed into a narrow column, until its own board exists (#234).
- Phones and tablets: the bottom tab bar is no longer shown, so navigation is only the top bar with its scrolling tabs. Tablets (touch, 600 px and wider) use the wider Home layout and a one-row top bar.
- Home: the greeting, summary line and the agent and folder pickers are filled as soon as the block is built and after switching between the desktop and phone blocks (they could stay empty with stale state).
- Pickers: the agent menu also closes with Escape when focus is outside it, and is closed whenever Home is hidden, so it can no longer stay mounted on screen.
- New browser check `tests/shell_check.mjs`.
Why: 0.13.0 added the new top bar on top of the old sidebar and bottom tab bar instead of replacing them.

### Chat screen as on the boards (#236)
- PC and tablet: the chat header shows the state icon, the title in the display typeface, "agent · folder" with the branch in mono, a Chat/Terminal switch (replacing the terminal button) and a toggle for the details panel. The transcript is centred up to 760 px, tool calls are compact rows with an icon, and the question an agent waits on is a card in the transcript ("Waiting for you") with numbered options and an always visible field for another answer. From 700 px the session list stays as a column next to an open chat; the details panel is open by default from 1100 px (a choice made with the toggle is kept), 360 px wide by default (the board shows 320; the tab strip needs more, and it can still be dragged down to 320), and an overlay with its own close button below that.
- The top of the details panel (Overview) now lists the branch (ahead of the base, unsaved changes), the pull request with its checks and state icons, the changes with +/- in mono and the background tasks, above the existing session, usage and activity sections.
- Phone: back, centred title with the state icon and "agent · project · state", a chip row under the header (branch, pull request with its checks state, Terminal/Chat), tool actions folded into one line ("3 actions · 2 files · tests pass"), and the waiting question above the composer as large full-width buttons, with the composer reading "Or type another answer" (it answers the question). Details open as a bottom sheet with Checks, Changes and Branch tabs, the pull request link and "Open the terminal"; "All details" keeps the previous full sheet.
- New browser check `tests/chat_check.mjs` (PC, tablet and phone, light and dark; a temporary repository, a transcript with tool calls, a waiting question and the fake `gh`), added to the CI matrix.
Why: the chat was the screen furthest from the approved boards. Not done: durations of checks, per-file +/- in the tool rows and the "Chat/Terminal" switch on touch tablets (which use the phone layout).

### Design boards for the rest of the app (#234)
- `brand/reference/` gains 44 approved boards for the screens that had none: chat (with its details sheet on phone), History, My work, Repositories (list and detail), Automations and Settings, at 1440, 834 and 390 px, light and dark, mapped in its README. On PC the session sidebar appears only inside a chat; the phone has its own patterns (bottom sheets, answers within thumb reach, full-width lists, segmented controls, floating action button). Why: these screens were improvised during #174 and came out inconsistent between PC and phone; they are now designed and approved before being implemented.

### Dependabot sends one pull request for all GitHub Actions updates (#243)
- `.github/dependabot.yml` groups every GitHub Actions update into a single weekly pull request. Why: one pull request per action meant five reviews and five CI runs for the same kind of change.

### GitHub Actions updated (#245)
- `actions/checkout` 7, `actions/setup-python` 7, `actions/setup-node` 7, `actions/upload-artifact` 7 and `actions/deploy-pages` 5 in the workflows. Why: the updates Dependabot proposed, applied in one pull request.

## 0.13.0 - 2026-12-11

The project is now **adrar** (Amazigh for *mountain*, ⴰⴷⵔⴰⵔ), with its own brand: the ⵔ symbol, an ocre palette, self-hosted typefaces, animated state icons, a new app shell and Home, a new website and documentation, and a few Tifinagh greetings.

### Breaking renames (#168)
This release is the one deliberate exception to the compatibility rule in `AGENTS.md`: names change with no aliases, shims or migration code. An existing installation must move its config and state directories, environment variables and systemd unit to the new names.
- Commands and files: `adrar`, `adrar-run`, `adrar.py`, `adrar.service`.
- Environment variables: every option now starts with `ADRAR_` (including the variables automation runs receive).
- Browser API and UI globals: `window.Adrar`, `AdrarUI`, `AdrarI18n`, `AdrarSettings`, `adrarEmit`; local storage keys start with `adrar.`.
- HTTP: the token header is `X-Adrar-Token`; the cookie is `adrar`.
- Directories: `$XDG_CONFIG_HOME/adrar` and `$XDG_STATE_HOME/adrar`; uploads go to `.adrar/uploads`.
- tmux: session prefix `adrar-` and options `@adrar_*`; the hand-off marker is `[adrar:handoff]`.
Why: a short name of its own, written in lowercase everywhere.

### Brand source, typefaces, icon, palette and state icons (#169, #170, #171, #172, #173)
- `brand/` is the single source of truth: `BRAND.md` (symbol geometry, palette with WCAG contrast, type scale, motion, Tifinagh rules), the symbol, wordmark and lockups, social previews, state animations and the approved reference boards.
- Space Grotesk, Inter, JetBrains Mono and Noto Sans Tifinagh are self-hosted WOFF2 files (SIL OFL 1.1) in `ui/vendor/fonts/`; nothing is loaded from the network.
- New favicon, app icon (normal and maskable) and web manifest with the adrar symbol.
- The UI palette and type use the adrar tokens in light and dark.
- `AdrarUI.stateIcon` replaces the status dots with the animated symbol; animations stop under `prefers-reduced-motion` and on low-performance devices.

### Website landing page (#176)
- New landing page in English and Spanish, light and dark, responsive, ported from the web boards; works offline with the vendored fonts.

### Repository and continuous integration (#195, #197, #199, #202, #205, #208, #211)
- Branches are created from their issue, so pull requests into `develop` link to it; rulesets on `main` and `develop` require pull requests and passing checks.
- `SECURITY.md`, Dependabot for GitHub Actions and CodeQL (when the repository is public); `CONTRIBUTING.md`, code of conduct, pull request and issue templates.
- The website's links and clone command point at the real repository, with a test; the README is shorter and links the documentation.
- A `Tests` workflow runs the unit tests and every browser check on each pull request, and merges wait for it.

### Tifinagh greetings and a first-access welcome screen (#175)
- One shared helper draws the small Tifinagh word above a greeting (40 % of the phrase size, ocre in light and oro in dark, `aria-hidden`); Home uses it for ⴰⵣⵓⵍ as before. The first time a browser opens the access link it shows a welcome screen as on the greetings board: the symbol, ⴰⵏⵙⵓⴼ above "Welcome to adrar" / "Te damos la bienvenida", a line saying the browser has access for 30 days and a "Go to agents" button. The token link now redirects to `/?welcome=1`; the page removes that hint at once and shows the screen only if this browser has not seen it (`localStorage` key `adrar.welcomed`). The token, the cookie and their checks are unchanged, and an unauthenticated client never receives the page. New browser check `tests/welcome_check.mjs`, also in the CI matrix. Why: the brand greets the first access, and there was no confirmation that the link had worked.

### The repository is named adrar (#179)
- The GitHub repository is now `ihabfallahy2/adrar`; GitHub redirects the old address. The website, the README, the issue template links and the clone command use the new address, and the documentation is published at `https://ihabfallahy2.github.io/adrar/`. Past changelog entries and release notes now use the current names (commands, `ADRAR_*` variables, `window.Adrar`, `AdrarUI`, header, cookie, directories and tmux prefix); their meaning is unchanged and the tags stay as they were. Why: the old name should not remain anywhere once the rename is done.

### Documentation pages with Tifinagh chapter letters (#177)
- The documentation (`site/`, English and Spanish) is rebuilt as on the documentation boards: an `adrar docs` header with a client-side search over the pages' headings (`search-index.js`, no network), links, language switch and the same light/dark toggle as the landing page; a chapter sidebar with the letters ⴰ ⴱ ⴳ ⴷ ⴻ ⴼ ⴽ (a scrolling chip row on tablet and phone); a large chapter badge; an "On this page" index on wide screens; tip and warning callouts (the warning uses the three strokes); code blocks with a copy button; previous and next cards. New chapter **Quick start** (`quickstart.html`); the other chapters keep their content. `docs.css` replaces `style.css`; the landing page links to the quick start. Why: the website must match the approved boards.

### App shell and Home as on the design boards (#174)
- A **top bar** on every screen size: the symbol (it breathes while any agent works), the `adrar` wordmark, five section tabs (Agents, My work, Repositories, History, Automations; the active one is tinted), a Settings gear and live counters with state icons. On phones it sits above the root screens and the tabs scroll sideways under the logo; the bottom tab bar keeps working. The sidebar with the session list stays below the bar on desktop and tablet; History on the desktop shows the existing history list (with its search field), and Search is on Ctrl/Cmd+K. The sidebar keeps only the session list (header, filter, new session, every row action) plus back, forward and collapse: its navigation items and the Settings entry moved to the top bar. The desktop composer is one row (`+`, agent, folder with `~`, compact model and effort icons, Send); on phones model and effort sit in the agent menu.
- **Home** follows the boards: `ⴰⵣⵓⵍ`, time-of-day greeting, summary line, large `ⵔ` watermark, composer, "Needs your attention" card with a Reply action, "Running" cards, Projects grid and, when nothing runs, the empty state (the symbol at rest as `ⴰ`). Cards use the state icons (`AdrarUI.stateIcon`). The composer keeps attachments, agent, model, effort and folder choice; the agent choice is now a menu. On phones Home also opens the Agents screen with the compact composer (the agent list stays below it, with its swipe actions and the legacy "needs your attention" block is replaced by the Home card).
- Colours come from new tokens in `ui/ui.css` (`--k-label1`, `--k-wait-bd`, `--k-wm`, `--k-hdr-bd`); new strings are in English and Spanish. The pages My work, Repositories, Automations and Settings can now also be opened on phones from the top bar. Why: the design boards (#169) define one shell for every size.

### README redesign (#178)
- The README opens with the animated logo, wordmark, tagline and badges, a state legend and the new Run, "Why adrar?", Documentation and Thanks sections, in GitHub's light and dark themes. Images are local SVGs under `brand/readme/` (no external badge service). Why: the README is the first thing people see and must match the repository boards.

## 0.12.0 - 2026-12-10

### Rules rework: Markdown only, live preview and the CLIs' own rule files (#160)
- Rules are Markdown at three levels (global, project, chat; chat > project > global, with the precedence line). The structured fields (stop at, deploy, when finished) are gone from the UI and the Work tab's Delivery line is removed. Layers in `rules.json` that still have policy values are converted on load into Markdown lines at the top of the layer's text (same wording as before) and the policy is dropped on the next save; `POST /api/rules` still accepts `policy` (deprecated) and converts it the same way. `GET /api/rules` no longer returns `overrides`, `globalOverriddenIn` or a per-layer `policy`, and adds `agyIntro` and `precedence`. Launch injection is unchanged.
- **Settings → Rules** is one page: level switcher with project picker, a Markdown editor, a live "What the agent receives" preview per agent with its delivery method (rendered in the browser with the server's format and checked against it), and plain collapsed notes of the other levels.
- **Files the agents already load**: per agent, the native rule files of the selected project with existence, size and content (Claude: `~/.claude/CLAUDE.md`, `CLAUDE.md`, `CLAUDE.local.md`; Codex: `$CODEX_HOME/AGENTS.md`, `AGENTS.md`, `AGENTS.override.md`; agy: `~/.gemini/GEMINI.md`, `~/.gemini/AGENTS.md`, `GEMINI.md`, `AGENTS.md`, from agy's own bundled documentation). User-level files and repo files git ignores are editable with a line diff and an explicit confirmation; tracked repo files are read-only. New `GET /api/rules/files` and `POST /api/rules/file`: fixed file ids (no paths), realpath containment and symlink refusal, 409 on a stale sha256, 64 KB cap, atomic write keeping the mode (0644 for new files), same token, Origin and JSON checks. Why: the structured fields had no equivalent in other tools, and the CLIs' own rule files were invisible from adrar.

## 0.11.0 - 2026-12-09

### Settings as its own page, shortcuts in a floating window (#155)
- The "Settings & shortcuts" sheet is replaced by a **Settings page** (`pgOpen("settings")`): the gear at the bottom of the sidebar, `Ctrl/Cmd+,` and Ctrl+K open it. A category list on the left (a selector on narrow windows) and a search box that filters settings by name. Categories: General (language, version, about), Agents (installed CLIs with command and installed state, and how rules reach each agent), Rules (the global and project editors, now inline instead of nested sheets; the chat's own editor is unchanged), Automations & runners, GitHub and Server & security (read-only: environment options are not switchable from the page and the token and cookie are never shown) and Shortcuts.
- The shortcut list moves to a small floating window (`role="dialog"`, focus moves into it and returns on close): `?` outside a text field, `Ctrl/Cmd+/`, the Settings page and Ctrl+K open it; Esc closes it. New shortcuts `Ctrl/Cmd+,` and `?` are listed. Ctrl+K gains "Settings" and "Keyboard shortcuts".
- New `GET /api/settings` (same authentication as the other GET endpoints): version, GitHub flags, host, port, allowed hosts, trust proxy and the config, state and extensions directories. No secrets.
- New optional extension hook `Adrar.registerSettingsSection({id, title, icon?, render(container)})`; existing hooks and options are unchanged. `window.rulesSettingsSection` still returns both rule editors, inline.
- New `ui/settings.js` and `ui/settings.css`; the Settings strings are in `ui/i18n.js` (English and Spanish). Agent versions are not shown: detecting them would mean running each CLI. Why: settings had grown past what one sheet can hold, and the shortcut list should not hide behind it.

## 0.10.1 - 2026-12-09

### Browser checks no longer fail at random (#121)
- Chromium picks its own DevTools port and every check waits up to 30 s for it (`tests/lib/devtools.mjs`); they used the server's port + 1, which another process could hold. `nav_check` no longer depends on two terminals being created in the same second, `rules_check` calls the API from Node instead of from the headless page (Chromium now and then cancelled those requests), and two waits are longer. Why: a check that fails without a related change says nothing about the change under test.
- The UI no longer tries to vibrate before any user activation: the browser blocks the call anyway and logs a warning in the console.

## 0.10.0 - 2026-12-09

### Rules in three levels: global and project in Settings, local per chat, with override warnings (#145)
- Rules now have three levels, chat (local) > project > global. The policy fields merge per field over the three levels (unset inherits); free rules are rendered in priority order with a precedence line for the agent. Global and project rules move to **Settings → Rules for agents** (project picker from the known projects); the Work tab's "Edit rules" sheet is gone and the tab keeps the effective delivery line, saying when it comes from the chat or project rules. The new **Rules for this chat** action in the chat's more menu edits a chat's own rules, stored in `rules.json` under a separate `locals` key by agent and conversation id (not the tmux name), capped at 500 and pruned after 30 days without use; existing files load unchanged. Saving them for a live chat posts a visible message in it (or a short one on removal) unless the agent is working, waiting for an approval or gone; restores and resumes (including `--resume` from the UI) launch with all three levels (agy, which only takes a first message, is skipped on resume as before). Each editor shows exact override notices and the other levels' free rules, collapsed; `GET /api/rules` returns the `local` layer and the `overrides` list, and `POST /api/rules` accepts `scope: "local"` with `term` or `session`. New `ui/rules.js` and `ui/rules.css`. Why: rules that apply to every project do not belong in a chat's panel, and a chat needs its own level.

## 0.9.0 - 2026-12-09

### Attach files and photos from Home (#140)
- The desktop Home composer gets a "+" button, paste and drag and drop for files and photos, with the same thumbnail tray as a chat. The files are uploaded when you send, into the `.adrar/uploads` folder of the folder chosen at that moment (large photos shrunk as in a chat), and listed in the first message. `POST /api/upload` accepts `cwd` (an existing absolute folder, `~` allowed) instead of `name`, since the session does not exist yet. Why: you could only attach after a chat was open, so starting a chat from a screenshot or a photo took two steps.

## 0.8.0 - 2026-12-09

### Global and per-project rules for agents (#135)
- New delivery policy (`stop_at`, `deploy`, `notify`) and free Markdown rules, global and per project, edited from the Work tab ("Edit rules", with the effective target shown there) and stored in `rules.json` in the config directory (mode 600, atomic writes; nothing is written into repositories). Projects are keyed by the normalized git origin URL (falling back to the repository path), so clones and worktrees share them. adrar hands the merged rules to the agents it launches (new chats, restored sessions, automation runs) through a new `inject_rules` adapter capability: `--append-system-prompt` for Claude, `-c developer_instructions=` for Codex (checked with `codex debug prompt-input`: it reaches the model as developer instructions), and a first message for agy, which has no system prompt. Nothing is injected when no rules are set, a user's own flag for the same purpose is kept, and the bypass refusals are unchanged. The text is read at launch from a 0600 file under the state directory, since tmux refuses commands over about 16 KB. New `GET`/`POST /api/rules`; the agent catalog gains `rulesDelivery`. Why: rules lived separately in each agent's config and a per-project preference such as "stop at release" had nowhere to go that is not the repository.

## 0.7.0 - 2026-12-09

### Automations without AI: commands, scripts and built-in tools (#128)
- An automation can now be a shell command or one of four built-in tools (`git-hygiene`, `gh-review`, `deps-outdated`, `run-tests`, in the new `tools/` folder, Python standard library only) instead of an AI agent. They run in a tmux session through the login shell, get `ADRAR_*` environment variables, finish as done (exit 0) or failed (`exit code N`) and keep the last 200 lines of output in the history. Read-only tools run in Propose mode; commands and `run-tests` are Act mode, with the same confirmation and trusted-author rules as agents. New API fields `kind`, `command`, `tool`, and `kinds`/`tools` in the listing and `/api/info`; existing automations are unchanged. Why: recurring work such as running tests, a git hygiene report or a dependency check needs no model, and a script is cheaper, faster and predictable.

### Automations: hand a failed command's output to an agent (#129)
- A command or built-in tool automation can have an optional follow-up (`on_failure`: agent, model, effort, Propose or Act mode, prompt). When a run ends with a non-zero exit code, a separate agent run starts with the prompt, the GitHub event if any and the command output as untrusted text between `COMMAND OUTPUT` markers (control characters removed, runs of `<` and `>` collapsed so the markers cannot be forged). It is linked to the failed run both ways, does not count against the daily limit, respects the global concurrency limit and is not started after a timeout or a closed session. An Act follow-up with a GitHub trigger needs confirmation to save, and for a read-only tool the author is checked again. The editor has a collapsible "If it fails" section, cards show an "AI on failure" badge, the history links both runs, and the "Nightly tests" template includes a Propose follow-up. Why: a failing nightly job is only useful if someone reads the output; this lets an agent explain the cause without giving it any extra permissions.

## 0.6.0 - 2026-12-09

### Automations: expand a card to see its last runs (#118)
- Clicking an automation card (or its chevron) expands it and shows its three most recent runs underneath as smaller, indented child cards: status, trigger, time and duration, a link to the session, and the error of a failed run. A link under them opens the full history page. One card is open at a time; the buttons inside the card keep their behaviour. No server change. Why: the run history was only reachable through "..." > History; a quick look at the last runs is now one click away without leaving the list.

## 0.5.1 - 2026-12-09

### Option card: send button for "Next" menus and a field for "Type something" (#117)
- In a multi-select that is one of several questions, the confirm line reads "Next" instead of "Submit"; it was taken as the last option's description, so the card had no send button and only Cancel worked. It now shows a Next button beside Cancel. Tapping the free-text option ("Type something", "Type something else") opens a text field in the card: sending moves the cursor to that option and types the answer, pressing Enter only in single-choice menus. The menu footer "Enter to select" also marks a pending question, so the card stays when the cursor is not on option 1. Why: the option card got stuck and free-text answers had nowhere to be written.

## 0.5.0 - 2026-12-09

### Login cookie lasts 30 days and rolls (#105)
- The cookie set by `/?token=` now lasts 30 days instead of one year and is renewed whenever an authenticated browser loads the main page, so active users stay logged in and a stolen idle cookie expires. The token redirect sends `Cache-Control: no-store` and `Referrer-Policy: no-referrer`. `rotate-token` still logs out every device. Why: a long-lived cookie and a token in a URL widen the window for a leak.

### Automations: the triggering item is passed as untrusted data (#102)
- The title and URL of the pull request, issue or run that triggers an automation are cleaned (control and bidi characters removed, 200 characters at most, only github.com item URLs) and placed between `EVENT DATA` markers with a notice not to follow them as instructions. Why: anyone who can open an issue on a public repository could inject instructions into the agent's prompt.

### Act mode with a GitHub trigger needs confirmation and trusted authors (#103)
- Saving an Act automation with a GitHub trigger needs an explicit confirmation (`confirm_act`), and such a run only starts for events whose author has write, maintain or admin access to the repository; other events are recorded as skipped. Run history shows a Propose or Act badge. Why: Act starts the agent unattended with its default permissions, so anyone able to open an issue or pull request could steer it.

### Runner URLs are checked by resolved address (#104)
- A runner name is resolved when saved and again on every connection, and the request connects to the address that was checked (no DNS rebinding). Link-local (cloud metadata), unspecified, multicast and reserved addresses are never allowed; `http://` also needs loopback, private, tailnet or ULA addresses. The UI warns when a non-loopback runner uses `http://`. Why: the token could be sent to a name that resolved to an internal or public host.

## 0.4.2 - 2026-12-09

### Narrow desktop windows keep the desktop shell (#50)
- With a mouse, the desktop shell is used from 480 px wide (it was 1024 px for the shell and 700 px for the device kind, so a tiled half-screen window got the phone layout). Below 1100 px the sidebar and the session panel float over the page and a button opens the sidebar; choosing an item or pressing Esc closes it. Touch devices keep the phone layout. Why: a desktop window next to a terminal looked and behaved like a phone app.

## 0.4.1 - 2026-12-08

### Flow: release branches rise into main; released work is not shown as pending (#94)
- A branch with a pull request into main/master, or named `release/…` or `hotfix/…`, is a release lane, as in gitflow. Its lane runs branch → PR → checks → main, ends in a tag node and rises into `main` at the release node, drawn with a purple dashed line. It also uses its PR into main, not the back-merge PR into develop.
- "In main" now means that every non-merge commit of the merge is in main. Why: after the 0.4.0 release the release branch still showed "waiting for the release to main", because its back-merge PR's merge commit is not in main even though all of its content is.

## 0.4.0 - 2026-12-08

### Flow: live branch tree with one lane per task (#89)
- The Flow at the top of the Work panel is now a branch tree instead of a flat track. The trunk is develop, drawn under a main line, with a release node (tag icon) between them. Each task in flight has a lane that forks down, carries its commits and its pull request, checks and merge nodes, then rises back into the trunk. Every node has an icon.
- The lines are alive: dashes move along the active segment, a dot travels toward the current node, the node pulses, running checks spin, and a node pops when its state changes. `prefers-reduced-motion` stops all of it.
- The tasks in flight are the session's branch (first, highlighted), the repository's other worktrees, open pull requests, and pull requests merged into develop but not yet in main. Up to six are drawn and the rest are counted. A list under the tree says how each other task is doing.
- `flow` in `GET /api/gh/work` gains `lanes`, `more`, `trunk`, `pending` and `release`. The other tasks' pull requests come from one cached `gh pr list` per repository (30 s). On main/master the Flow now appears when some task is in flight.
- Why: the flat track did not show what was happening at each moment, or how several tasks in flight related to each other.

## 0.3.1 - 2026-12-08

### Flow: merge commits are not counted as pending (#84)
- The Flow counts only non-merge commits for "commits waiting for the release to main" and a branch's commits. Why: right after a release, the back-merge left one merge commit on develop with no new content, and a session on develop showed "1 commit waiting for the release to main".

## 0.3.0 - 2026-12-08

### The animated flow lives in each chat's Work panel (#79)
- The Work tab of the session panel opens with the Flow of the session's own branch: track branch → PR → checks → develop → main, current stage animated, fill growing when the change moves on, and a status line. A session on `develop` shows develop → main with the commits not yet released. `GET /api/gh/work` carries a `flow` field (the PR data now includes its merge commit).
- The Flow block of the left sidebar and `GET /api/flow` (0.2.0) are removed. Why: the flow was meant for each chat, to see clearly what is happening to its change and where it is; a separate list in the sidebar was a misunderstanding.

## 0.2.0 - 2026-12-08

### Starting a run terminal right after closing the last one no longer fails (#74)
- `POST /api/run` tries once more when tmux answers "server exited unexpectedly". Why: closing the last tmux session shuts the tmux server down, and a run started in that moment reached the dying server and failed; this was also the intermittent failure of `test_run_command_lists_as_shell_and_kill`, which runs right after a test that closes the only session.
- That test also waits up to 15 s (instead of 3-5 s) for the terminal to appear, end and be killed; the loops return as soon as the condition holds.

### Sidebar: animated flow of the changes in progress (#71)
- A "Flow" block at the top of the sidebar shows each local branch in progress on a track branch → PR → checks → develop → main, with the current stage animated (running, waiting, failed) and the track filling up when a change moves on. New `GET /api/flow`; the cached `gh pr list` now also reads title, checks and merge commit (`/api/prmap` is unchanged). Why: the sidebar showed a PR icon per worktree but not where each change was in the flow.

## 0.1.0 - 2026-12-08

### No right-hand panel on Home (#67)
- The details panel and its toggle only exist inside a chat, a terminal or a repository item; Home and the other pages use the full width. Why: it only showed "Open a chat or a session to see its details".

### Browser checks retry removing their temp directory (#64)
- The checks remove their temporary directory with retries. Why: Chromium could still be writing its profile, the removal failed with ENOTEMPTY after all assertions passed and the cleanup stopped half way.

### Issue, branch and PR are linked; merging closes the issue and deletes the branch (#62)
- New `pr-flow` workflow: a pull request into `develop` must come from `feature|fix|chore/N-…` and say `Closes #N`; when it merges, issue N is closed and the branch deleted. Why: GitHub only closes issues on merges into the default branch, so about thirty issues stayed open after their work was in `develop`, and merged branches piled up.

### Menus without numbers are no longer taken for the input box (#60)
- A selected option followed by a menu footer ("Enter to confirm · Esc to cancel") is a menu option, not a prompt. Why: the folder trust prompt looked like an idle input box, so its option card flickered or vanished (clicks were lost) and a message sent from the composer pressed Enter on "No, exit", which closed the agent.

### Instructions for coding agents (#58)
- `AGENTS.md` describes the workflow (issue, branch from `develop`, worktree, gated merge, release), implementation rules and required checks. Why: agent sessions can start in this repository with the rules written down.

### First message reliably submitted; runs that never started are not "done" (#56)
- The first message of a new session (Home or automation) is typed, the app waits until it shows in the input box, presses Enter and presses it again if the text is still there. Why: on a slower machine the Enter arrived while the agent was still taking the text and was lost.
- An automation run whose agent never started working fails after the grace period with a clear error instead of being reported as done with an empty report.

### Terminal copy follow-up (#54)
- Links also joins an address that a full-screen program folded itself at the right edge (no wrapped mark), so long sign-in addresses come back whole.
- Ctrl+C copies when there is a selection (it still interrupts otherwise); Ctrl+Insert and Meta+C copy, Shift+Insert pastes. Why: desktops with a universal copy key send Ctrl+Insert, and Ctrl+C is the habit.

### Terminal: copy on select and a Links button (#51, first part)
- Selecting text in a terminal copies it at once (with a "Copied" notice); right click copies the selection or pastes; Ctrl+Shift+C still copies. Inside programs that take the mouse (tmux, editors), Shift+drag selects.
- Clipboard writes fall back to the classic copy command where the async clipboard is not available (plain http on a private address).
- A "Links" button lists the web addresses on the terminal's screen and recent history, read by the server with folded lines joined (`GET /api/term/links`), so a long sign-in address comes back whole; one click copies it.
- Why: signing in to CLIs from the panel terminal needs to copy long addresses and codes, which was impractical.

### Changed
- The session panel's Terminal tab is now a separate shell in the session's folder (created on first open, reused afterwards, linked to the session) instead of attaching to the agent's own terminal, which the header button already offers. It is not repeated as a Shell tab; "+" still adds more (#43).

### Fixed
- Search palette (Ctrl/Cmd+K) focus and repository-page panel refresh (#49). Why: the palette gave focus to its field only from a 60 ms timer, which the browser can delay by hundreds of milliseconds, so the field was sometimes not focused when expected (the intermittent `nav_check` failure; the Terminal-tab shell mounting did not steal focus). The field is now focused immediately (the timer stays as a fallback) and the check waits for the condition instead of a fixed sleep. The detail panel opened from a repository page now refreshes live like the Work view (every 10 s while the page is visible, and on return to it).

### Added
- Work view shows the repository's state when the session's branch has no linked issue or PR (#44): the folder's changes, a few open PRs and open issues (newest first) and the latest runs on the current branch; rows open in the item detail. Branches with an issue or PR are unchanged.
- Automations, phase 2 (#41): remote runners. Why: automations should also run on an always-on server while the default
  stays this computer. A runner is another adrar instance (URL + its token) stored in `runners.json` (0600, at most
  10); the token is only sent to it in `X-Adrar-Token` (the header the server already accepts), never returned, logged or
  followed through redirects, and TLS is always verified (`ADRAR_RUNNER_CA` for a private CA). URLs must be https, or http
  only for loopback, RFC 1918, tailnet, `*.ts.net` and `*.local`. Automations gain a `runner` (default local): the list merges
  local and remote ones (remote lists cached 15 s, errors per runner, 8 s / 2 MB limits) and create, edit, toggle, run,
  history and preview are proxied to the runner, which owns the scheduler, sessions and history. New endpoints: `GET /api/info`,
  `/api/runners*`. UI: Settings > Runners (add, test, remove), runner chip, filter and offline banner on the Automations
  page, a runner menu in the editor. Guide: "Run automations on a server" (README, site en/es).
- Navigation follow-ups (#42). Sessions in the same folder with the same title collapse into one "×N" row in the session
  tree (click to expand into nested one-line rows; the icon is the most urgent state: waiting, working, open PR, branch;
  pinned sessions are never grouped; expansion is remembered in localStorage). Closing a chat with Esc (or any other way)
  is recorded in the back/forward history. PR and issue search results on a repository page open their detail in the
  right-hand panel (opened if closed), reusing the Work tab detail view; "Open on GitHub" stays as a small icon action.
  Why: gaps left after the navigation rework.
- Automations, phase 1 (#39). A new **Automations** page (left navigation, Alt+A, between My work and Repositories) runs
  agents by themselves on this machine. An automation has a name, folder, agent (model / effort), prompt, trigger, mode and
  limits, and is **off by default**. Triggers: a 5-field cron schedule in local time (`cron_parse` / `cron_next`, DST-safe
  because every candidate goes through `time.mktime`) or GitHub events found by polling your own `gh` read-only
  (`ADRAR_GITHUB=1`): new PR, failed run, new issue, labelled issue, review requested; the first poll only records a baseline
  and each new id fires once. Modes: *Propose* starts the agent read-only (Claude `--permission-mode plan`, Codex `--sandbox
  read-only --ask-for-approval on-request`, Gemini/agy `--mode plan`, each checked against the CLI's `--help`; an agent without
  one cannot propose) and *Act* is a normal session with approvals (waiting ones appear in "Needs your attention" with an
  Automation chip); bypass flags are never used. Limits: `ADRAR_AUTOMATIONS_MAX` concurrent runs (2), no overlap per
  automation, per-day cap, missed policy at start-up (skip / run once), timeout (`ADRAR_AUTOMATIONS_TIMEOUT`, session left
  open). Runs are ordinary tmux sessions marked with `@adrar_automation` / `@adrar_run`, tracked as running, waiting, done,
  failed, skipped or timeout, with the last assistant message as report; the sidebar marks them with a bolt and Home counts
  them. Storage: `automations.json` (config, 0600, validated, max 100), `automation-runs.jsonl` and `automation-state.json`
  (state). API: `/api/automations`, `/delete`, `/toggle`, `/run`, `/runs`, `/templates`, `/preview`. The scheduler thread starts
  with `serve` (`ADRAR_AUTOMATIONS=0` turns it off; `_POLL`, `_MAX`, `_TIMEOUT`, `_TICK` documented). Why: recurring agent
  work (PR digests, nightly reviews, CI fixes, issue triage) should happen on its own, visibly and safely. `GET /api/sessions`
  terminals gain `automation` / `auto_run`. Tests: `tests/test_automations.py` (cron, store, scheduler with a fake clock and fake
  gh, lifecycle against a throwaway tmux server with a fake agent, API) and `tests/automations_check.mjs`; `nav_check.mjs`
  follows the new navigation item. Docs: README and a new site page (en / es).
- Session panel: Summary + live Work view (#36). The Changes, PR and GitHub tabs became one **Work** tab (label `#<PR>`,
  else `#<issue>`, else "Work", with `+a -d`) beside Summary, Terminal and the "+" tabs. One scrolling column: the linked
  issue (collapsible description), the branch's PR (24 px title, state pill, description card), Check Status together
  with the branch's workflow runs (in-progress runs show step progress, a failed run shows the failing step's log inline),
  the changes with inline diff and commits ahead, and a compact "Related" list (open PRs, issues and latest runs in one
  list by update time, with All / PRs / Issues / Runs chips; a row opens its detail in the panel; "Open repository" goes
  to the Repositories page via `window.Adrar.openRepository(repo)` when present, else GitHub). With no issue and no PR the
  changes come first, then "New issue" / "New pull request" (same confirmations as before). The issue is, in order, the
  one you linked ("Link issue" menu: searchable list of open issues, stored per session in `sidebar.json` under `links`,
  validated, `POST /api/gh/link`), the one the PR closes, or the number in the branch name (`feature/29-x`, `fix/30-y`,
  `29-z`, `issue-31`; `branch_issue()`). New: `GET /api/gh/work`, `GET /api/gh/related`, `ui/work.js`, `ui/work.css`.
  Tabs are plain text with a small icon (no pill background, a thin accent line under the active one). The repository-wide
  PR / issue / Actions lists, their filters and the Repo view are no longer rendered in the panel (the functions and
  endpoints remain for the Repositories page). Tests: `tests/test_work.py`, `tests/work_check.mjs`; `workbench_check.mjs`
  and `github_check.mjs` follow the new layout (the removed list-filter and repository-view steps are covered by
  `test_github_workspace.py`).
- Live GitHub data in the panel (#36): while the Work tab is visible the session's PR / runs / issue are polled every 10 s,
  in-progress runs every 3 s and the related list every 30 s, with a refresh button and an "Updated Xs ago" label;
  everything pauses when the page is hidden.
- Left navigation and pages (#35). The desktop sidebar is rebuilt after agent-IDE sidebars: a header with the app name,
  back / forward history arrows and the collapse button; a navigation list (Home Alt+H, My work Alt+M, Repositories
  Alt+R, Search Ctrl/Cmd+K); and a "Sessions" tree with a filter menu (agent, group by project or date, show automated /
  temporary / hidden) and a "+" for a new chat. The tree has "Quick chats" and project folders with git worktrees nested
  under their repository; one-line 34 px rows with no borders or pills, an icon per state (spinner working, amber dot
  waiting, green / purple pull-request icon for open / merged PRs, branch icon, dashed circle), time that becomes a "..."
  menu on hover, live agents marked in the tree (no separate Agents section) and an amber dot on a collapsed folder with a
  waiting agent. New pages in the main area: My work (moved out of Home; segmented PRs / reviews / issues with a
  repository filter), Repositories (all local repositories with branch, worktrees, GitHub address and open PRs) and a
  full-width repository page (the panel's repository summary, now a shared `ghRepoCards`, plus local worktrees and a PR /
  issue search). Search is a palette over pages, sessions, projects and GitHub work. Server: sessions and terminals carry
  `repo_root`; `GET /api/projects?all=1` lists every repository (worktrees nested, no per-folder GitHub calls) and now
  backs the repository allow-list for `gh`; `GET /api/prmap` maps branch to PR state per repository with one lazy
  `gh pr list` per repository cached for 60 s (a failure retries after 10 s). Mobile lists are unchanged.
  Why: the old sidebar mixed filters, segmented controls and a flat list, and My work and the repository view competed with
  the session panel; global places belong in navigation and the sessions in a compact tree.
- Design pass on Home and shared components (#33). New shared components in `ui/ui.js` / `ui.css`, exposed on `AdrarUI`:
  `menu` (button trigger with the current value, anchored popover that flips to stay on screen, items with icon,
  description, check mark and section headers, type-to-filter above 8 items, arrows / Home / End / Enter / Esc, closes on
  outside click, `listbox` / `option` roles), `popover` (the same list anchored to any element), `chip`, and the button
  variants `.btn-primary`, `.btn-secondary`, `.btn-ghost`, `.btn-icon` (sizes `.btn-sm`, `.btn-md`). Spacing (4 to 40 px),
  type (12 to 28 px), radius and elevation tokens live in `ui/app.css`. Every native `<select>` of the desktop UI is
  replaced by the menu (Home composer, model and effort in the new-chat dialog, GitHub state filter, settings language);
  touch devices keep the list and segmented control in the new-chat sheet. Home: one composer card whose control row
  never wraps (agent segmented control with marks, folder menu with recent projects and other folders plus "Browse",
  model and effort menus, round Send button; labels collapse to icons when narrow); 28 px greeting; 32 px rhythm between
  sections with 13 px headers and counts; equal-height project cards (primary text repo name, then path, branch and
  status, CI / PR badge) that open the last session, with "New chat here" as a ghost button revealed on hover or focus
  (always visible on touch) and a "..." menu; "My work" is one section with a segmented control (My PRs / Review
  requests / Assigned issues, with counts) and dense rows showing the full title (two-line clamp), `owner/name` chip,
  number and age, with "Work on this" as a hover icon action; attention, running and recent lists use the same row.
  `/api/projects` now groups git worktrees under their main repository (`git rev-parse --git-common-dir`; each project
  has a `worktrees` list shown as an "N worktrees" chip and menu) and leaves out folders that are not git repositories.
  Why: the native dropdowns looked out of place, the control row wrapped, every card shouted with the same orange button,
  worktrees and the parent folder showed up as projects and "My work" titles were truncated by their buttons.
- GitHub workspace (#29), all through the user's own `gh` login. Read (`ADRAR_GITHUB=1`): PR / issue detail inside the
  panel (description, comments, coloured labels, assignees, milestone, linked items, reviews, files, commits, checks,
  timeline; `GET /api/gh/item`), live Actions (jobs and steps with duration, progress polled every 5 s, "View log" of the
  failed steps capped at 300 KB with ANSI stripped; `GET /api/gh/run`, `/api/gh/runlog`), a "Repo" segment (description,
  branches with their PR, releases, milestones with progress, recent commits; one GraphQL query) and search plus filters
  (state, label, author, assignee) for the PR and issue lists (`GET /api/gh/list`, values validated and passed as single
  arguments). Write, behind the new separate flag `ADRAR_GITHUB_WRITE=1` (default off, needs `ADRAR_GITHUB=1`,
  `POST /api/gh/action`): comment, create issue, create PR from the session branch (never pushes; asks to push first),
  labels, approve / request changes / review comment, merge (disabled unless mergeable, failing checks need a second
  confirmation) and re-run failed jobs. Every action shows a confirmation dialog with the repository, number and exact
  text; the server re-checks flag, token, Host/Origin, strict validation, size caps (65 KB text, 256 title) and that the
  repository is the session's or a recent project's, and sends text through a private temporary `--body-file`. Why: the
  GitHub tab was a thin list; the owner wants to work with GitHub from the workbench without leaving the app, while
  keeping writes opt-in and explicit.
- Live card rebuilt from the agent's screen (#26). `parse_screen` now returns a `live` object (`mode` menu / input /
  working, `question`, `options`, `suggestion`, `footer` with mode, branch, background agents and notices, `working`
  with label and elapsed). Options appear only for a real numbered menu (consecutive from 1, above any input box);
  when the input box is on screen nothing below or inside it is ever an option. The ghost-text suggestion is read from
  the dim/gray/inverse styling of the input line (a second colour capture), never invented. The UI shows a one-line
  working card, a "Suggestion: ..." chip above the composer (click or Tab fills it, never sends), a small status bar
  (mode, branch, background agents with a popover list, dismissible update notice), a compact background-process
  card (collapsed when more than one, tokens when known, finished ones fade and drop after 10 minutes) and composer
  chips aligned with the composer. Why: the card showed the suggestion and footer lines as numbered options and leaked
  text of the previous message, so a tap could send wrong keys.
- Workbench "+" tabs: "Shell here" and "Run command..." open a plain shell or one command (e.g. a dev server) in a new
  tmux terminal (`POST /api/run`, same guard and power as `/api/launch`, command up to 500 characters, output kept after
  exit) shown as its own closable tab with the live xterm view and a running / exited N status; they are listed apart
  from agents (`shells` in `/api/sessions`, `agent: "shell"`, never matched as agents, not restored) and tied to their
  session by the tmux user option `@adrar_parent`, so the tabs persist across reloads. With `ADRAR_GITHUB=1`, 20 px
  GitHub avatars (initial as fallback, no avatars or external images otherwise) for the PR author, reviewers and the PR /
  issue lists. The agent actions now also show in the read-only session view when a live terminal is linked: they open
  that terminal and prefill its message box. Why: completes the workbench (run a dev server or a quick shell next to the
  agent, see who is behind a PR, act from the transcript view).
- Home on the desktop (main area when nothing is open; "Home" at the top of the sidebar; Alt+H): greeting and status
  line, a large composer (agent, folder, model/effort, Enter sends) that launches a session and types the first
  message once the agent is ready, "Needs your attention", "Running now", "Projects" (six recent folders with branch,
  changes, last session, PR/CI badge with `ADRAR_GITHUB=1`, "New chat here", "Open last"), "My work" from GitHub (my
  PRs, review requests, assigned issues; read-only `gh`, "Work on this" fills the composer) and "Recent sessions". New
  `GET /api/projects` (10 s cache) and `GET /api/mywork` (120 s cache, background refresh); `POST /api/launch` takes
  an optional `text`. On a phone the Agents list gains a "Needs your attention" block. Why: the start page was an
  almost empty screen while the useful overview was scattered.
- Sessions in temporary folders (system temp dir, `/tmp`, `/var/tmp`, `tmp.XXXX`) get kind `temporary`: excluded from
  Projects and grouped under one collapsed "Temporary" sidebar group, shown only with "Show". Why: throwaway runs
  flooded the history as if they were projects.
- Workbench panel on the desktop (replaces the context panel; Ctrl/Cmd+. still toggles it): tabs Overview, Changes
  (+a -d), #N (pull request, only when one exists), GitHub and Terminal; drag-resizable (320 px to 70 %, remembered),
  expand to full screen (Esc returns), active tab remembered per session. Overview keeps Session and Usage and reduces
  Activity to a one-line summary, the last 3 actions and "Show all". Changes lists the session folder's work tree
  against HEAD and the commits ahead of the base branch, marks files the session touched and opens a coloured unified
  diff inline. The PR tab shows description (markdown, sanitised like the chat), checks grouped failed / pending /
  successful, review, mergeability and counts; the GitHub tab lists open PRs, issues and workflow runs. Buttons such
  as "Fix failing checks", "Work on #N" or "Investigate this failure" only prefill the message box of a live agent,
  never send. The Terminal tab reuses the xterm view and disconnects when you leave it. Chips "Changes +a -d" and
  "#N" above the composer open those tabs; on a phone the details sheet gains Changes, PR and GitHub sections. New
  `GET /api/changes` and `GET /api/diff` (local read-only git, 5 s cache, path must be in the changes list, 200 KB cap);
  with `ADRAR_GITHUB=1` the GitHub data gains the PR body, author, every check and open PR / issue / run lists (more
  read-only `gh` calls, same 60 s cache). Why: the old panel was one long list, the activity timeline overwhelmed it,
  files showed only what the agent touched and GitHub was a thin summary.
- Real terminal on the desktop layout: the terminal view now uses xterm.js (vendored under `ui/vendor/xterm/`, MIT,
  xterm 6.0.0 + fit addon 0.11.0, no CDN, loaded only when that view opens) and fills the whole main area with
  direct typing, copy/paste, colours and 5000 lines of scrollback. The server streams each viewer's tmux client over
  SSE (`GET /api/term/stream`) with `POST /api/term/input` and `POST /api/term/resize`; at most 8 streams, cleaned up
  on disconnect. The floating key bar and the message box are gone in that view; phones keep the previous terminal
  view. Why: the polled screen capture used a fixed tmux size, wasted most of the window, lagged and could not take
  direct typing. The window follows the most recent viewer's size (tmux default `window-size latest`). Third-party
  notice: xterm.js is (c) The xterm.js authors, MIT.
- Opt-in GitHub section in the session details (desktop panel and mobile sheet), enabled with `ADRAR_GITHUB=1` (off by
  default; then no `gh` call is ever made): repository link, pull request of the current branch (state, review decision,
  checks summary, issues it closes), the last workflow runs for the branch and open PR/issue counts. It is the only
  network access, done by your own authenticated `gh` CLI with read-only commands (arguments validated, 8 s timeout),
  cached 60 s per repository and branch with one background refresh at a time; a missing `gh`, a non-GitHub folder or
  an error shows a muted line and never blocks the panel. `/api/context` gains a `github` object. Why: the PR and CI
  of the repository an agent works in are part of its context and needed a separate browser tab.
- Desktop sidebar rework: History grouped by project (collapsible, most recent first) or by date, agent filter
  (only agents present), pinned section, two-line rows (title and last-message preview or project), a distinct mark per
  agent (Gemini no longer shares Claude's), amber dot and tint for agents waiting for you, pulsing dot for running ones,
  accent dot for activity since you last looked, "..." button and right-click menu (open, terminal, rename, pin, hide),
  resizable width (200-480 px, double-click resets). Automated sessions (no user turns, `claude -p`/SDK runs, `codex
  exec`) are hidden behind a "N automated sessions hidden" footer and exact duplicate titles in a project collapse
  into one row with a count. Why: with real data every row looked alike, titles truncated early, History was flooded by
  repeated automated runs and nothing showed the project.
- `GET /api/sessions` items gain `project`, `user_turns` and `kind` (`interactive` or `automated`); `preview` is now a
  single line of at most 120 characters. The response also carries `sidebar` (names, pinned, hidden) and the new
  authenticated `POST /api/sidebar` stores them in `$XDG_CONFIG_HOME/<dir>/sidebar.json` (validated, size-capped,
  atomic write) so they follow you across devices.
- `ADRAR_CLI_NAME` (default `adrar`; the launcher sets it from its own file name): command name printed in the
  start-up hint, which now also uses `ADRAR_APP_NAME`.
- Deployment options (defaults unchanged): `ADRAR_TMUX_PREFIX`, `ADRAR_COOKIE`, `ADRAR_DIR_NAME`,
  `ADRAR_UPLOADS_DIRNAME`, `ADRAR_APP_NAME`, validated at start-up. Why: a deployment that already has sessions,
  a token and a cookie under other names must be able to keep them without patching the core.
- `ADRAR_TLS_RELAY=1`: accept an `https://` Origin for the same Host when a loopback TLS relay that sends no
  `X-Forwarded-Proto` fronts the server (otherwise every POST through it is refused).
- `Adrar.current()` and `Adrar.showHome()`, and `label`, `working`, `attention` in the `agents` event, so an extension
  can tell which view is on screen and react to a finished run.
- Embedding hooks in the UI layer, also on `window.Adrar`: `registerBarHost` (the host receives the plain app bar
  state and sends taps back, can reserve bottom space and unregister at any time), `setVisibility`, `setPerf`,
  `getBarState`, plus optional host callbacks `minimize(v)` and `modal(open)`. Without a registered host nothing changes. Why: lets an embedding host shell own the bar and
  visibility of the page it frames. Documented in the README ("Embedding"); a headless-browser check lives in
  `tests/embed_check.mjs`.
- Static documentation site in `site/` (English and Spanish): home with screenshots, install, configuration,
  security, extensions and FAQ. Screenshots are generated from synthetic data. A manual-only Pages workflow
  (`.github/workflows/pages.yml`) is included but not enabled. Why: people evaluating the project need
  a readable overview without cloning the repository; publication waits until the project is public.
- Context panel (desktop) and "Details" sheet (phone): per-session transparency from `GET /api/context`
  (`?term=` or `?session=`): agent, model, effort, folder, local git branch and changed-file count, start,
  duration, turns, token usage and estimated context use, tool-call counts and a timeline of the last 30, files
  read / edited / written, background work and pending approval. Transcripts are scanned incrementally and cached
  by size and mtime; git is queried at most every 10 s per folder; the UI only polls while the panel is open and
  the page visible. Fields an agent does not record (Gemini usage and files, Claude effort) are reported as
  unavailable instead of guessed; the context percentage is labelled as an estimate. Why: it was hard to know what
  an agent is doing or has done without reading the whole transcript.
- Desktop workspace for windows >= 1024 px with a mouse: collapsible sidebar (new chat, search, live agents with
  working/waiting/idle dot, history grouped by date, settings and shortcuts), 48 px header with agent/model badge
  and working directory, optional right context panel (placeholder), neutral dark and light palette, centred
  dialogs. Shortcuts: Alt+N, Ctrl/Cmd+K, Ctrl/Cmd+B, Ctrl/Cmd+., Esc. Why: the "pc" mode was the phone UI stretched
  (stacked navigation, large titles, bottom tab bar). Narrower windows and touch devices are unchanged.
- Initial import of the standalone core: web UI, session/transcript reader for Claude Code, Codex
  and Gemini (agy), tmux control, uploads, token authentication, `adrar` and
  `adrar-run` launchers, systemd user unit and tests.
- HTTP tests (ephemeral port, temporary HOME/XDG).

- Extension point: `*.js` files in `$XDG_CONFIG_HOME/adrar/extensions/` (or `ADRAR_EXTENSIONS_DIR`) are
  served at `/ext/<name>` to authenticated clients only and injected into the page; `window.Adrar` offers
  `on`/`off` for the `agents` and `visibility` events, `openTerminal` and `version`. Lets a private deployment add
  integrations without patching the core. Documented in the README, with tests.

- Desktop conversation (html.dsk only): the chat is a centred document column (820 px) with the user's turns as a
  subtle right-aligned block and assistant turns without a bubble; markdown with heading sizes, tables and code
  blocks with a header (language + copy); tool calls, background processes, compaction notices, denied-action
  notices and approvals as compact cards, pending approvals highlighted in amber; a bottom-docked composer with one
  field that grows to 40 % of the window, attach / skills and commands / model picker inside it, Enter to send and
  Shift+Enter for a new line; desktop-style buttons, segmented controls, menus and dialogs (8 px radius, 32 px);
  an empty new-chat state with suggestion cards. Why: after the desktop shell the conversation still looked like a
  phone messaging app. Mobile keeps its look.
- UI languages: English (default) and Spanish through `ui/i18n.js` (`t(key, vars)`). The language comes from
  `localStorage["adrar.lang"]`, else from the browser language; Settings & shortcuts has an Auto / English /
  Espanol selector (it reloads the page). `<html lang>` follows it. Why: the UI was Spanish only, which blocked
  use by others.

### Changed
- GitHub cache TTLs (#36): the session's PR and branch runs are cached 10 s (was 60), the repository lists 30 s, item
  details 10 s (was 30), runs 3 s. The two parts are cached and refreshed separately. A failed refresh now keeps the last
  good data and reports `refresh_error` instead of replacing it with an error. `/api/context` `github` gained `fetched`.
- All user-visible strings of `ui/app.js` and `ui/ui.js` moved to the dictionaries.
- Language-neutral server labels: model, command, skill-source and built-in command descriptions, "(untitled)",
  denial reasons, notices and list previews are sent in English (ids stay stable) and the UI translates them by
  text. The texts the UI itself sends to the agent (blocked-action replies, attachment marker) are English; the
  Spanish versions written by earlier releases are still recognised in existing histories.
- Compaction hand-off: the first message of a continued session now starts with the marker line `[adrar:handoff]`,
  which the UI detects and strips, so the rest of the text can be in any language. Text without the marker that
  starts with the old Spanish opening is still recognised for histories written before this change.
- The page's inline CSS and JS moved to `ui/app.css` and `ui/app.js` (served like `ui.css`/`ui.js`) so the UI can
  be worked on in parts; no behaviour change.

### Fixed
- Stale GitHub lists in the panel (#36): the same two issues, "PR 0" and Actions that never moved. Root cause, found with a
  fake `gh` whose answers change over time: the server cache itself was correct (an expired entry is served once, flagged
  `refreshing`, while one background `gh` run refreshes it), but the client ignored that flag and re-asked only on its
  next poll, and that poll existed only while the session was live at the moment the panel opened. A history session,
  a session that ended, or the single request made right after the TTL expired therefore kept showing the pre-refresh
  data until something else reloaded the panel; item and run details were fetched once; and every part was cached for 60 s
  from the end of the previous fetch, so a change took up to a minute plus a poll to appear. Fix: the Work view polls
  while visible whatever the session state (10 s / 3 s / 30 s), asks again after 1.5 s when the answer says
  `refreshing` or `loading`, repaints only when the data changed, shows the age of the data, and the TTLs match the poll
  intervals (see Changed). Regression tests: `tests/test_work.py` (stale value, then new value, `fetched` advances) and
  the live step of `tests/work_check.mjs` (fixtures change while a non-live session's panel is open).
- `ui/ui.js` referenced an undefined `$wide` while the tab bar minimised on scroll (a console error on desktop).

### Security
Defaults are now safe for a tool whose token controls the whole user account, and for a codebase
meant to be public:
- Binds to `127.0.0.1` by default and warns on non-loopback addresses (previously all interfaces).
- Host header allowlist on every request (DNS-rebinding defence); extra names via `ADRAR_ALLOWED_HOSTS`.
- Origin must be same-origin on every POST and on any request that sends one; cookie-only POSTs
  without Origin are refused.
- JSON POST endpoints require `Content-Type: application/json`, so cross-site simple requests cannot
  reach them.
- Cookie is `Secure` over HTTPS (TLS, or `X-Forwarded-Proto` when `ADRAR_TRUST_PROXY=1`).

### Changed
- The vendored UI layer is now adrar's own: `ui/ui.css`, `ui/ui.js`, global `window.AdrarUI`, local storage
  prefix `adrar.`. The embedding-host integration is gone from the core (parent-frame message bridge, status
  indicator in the tab bar, host-sent performance level); the app bar is always drawn by the page. What the
  indicator displayed is now exposed as the `agents` event for extensions.
- Names: `ADRAR_*` env vars, `adrar` config/state directories, `adrar` cookie,
  `adrar-*` tmux sessions, `X-Adrar-Token` header, `.adrar/uploads`.

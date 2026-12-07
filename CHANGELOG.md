# Changelog

## 0.1.0 (unreleased)

### Added
- Desktop workspace for windows >= 1024 px with a mouse: collapsible sidebar (new chat, search, live agents with
  working/waiting/idle dot, history grouped by date, settings and shortcuts), 48 px header with agent/model badge
  and working directory, optional right context panel (placeholder), neutral dark and light palette, centred
  dialogs. Shortcuts: Alt+N, Ctrl/Cmd+K, Ctrl/Cmd+B, Ctrl/Cmd+., Esc. Why: the "pc" mode was the phone UI stretched
  (stacked navigation, large titles, bottom tab bar). Narrower windows and touch devices are unchanged.
- Initial import of the standalone core: web UI, session/transcript reader for Claude Code, Codex
  and Gemini (agy), tmux control, uploads, token authentication, `atlas-command` and
  `atlas-command-run` launchers, systemd user unit and tests. Server messages are in English;
  the web UI is still Spanish and will be translated separately.
- HTTP tests (ephemeral port, temporary HOME/XDG).

- Extension point: `*.js` files in `$XDG_CONFIG_HOME/atlas-command/extensions/` (or `ATLAS_EXTENSIONS_DIR`) are
  served at `/ext/<name>` to authenticated clients only and injected into the page; `window.Atlas` offers
  `on`/`off` for the `agents` and `visibility` events, `openTerminal` and `version`. Lets a private deployment add
  integrations without patching the core. Documented in the README, with tests.

### Changed
- The page's inline CSS and JS moved to `ui/app.css` and `ui/app.js` (served like `ui.css`/`ui.js`) so the UI can
  be worked on in parts; no behaviour change.

### Security
Defaults are now safe for a tool whose token controls the whole user account, and for a codebase
meant to be public:
- Binds to `127.0.0.1` by default and warns on non-loopback addresses (previously all interfaces).
- Host header allowlist on every request (DNS-rebinding defence); extra names via `ATLAS_ALLOWED_HOSTS`.
- Origin must be same-origin on every POST and on any request that sends one; cookie-only POSTs
  without Origin are refused.
- JSON POST endpoints require `Content-Type: application/json`, so cross-site simple requests cannot
  reach them.
- Cookie is `Secure` over HTTPS (TLS, or `X-Forwarded-Proto` when `ATLAS_TRUST_PROXY=1`).

### Changed
- The vendored UI layer is now Atlas's own: `ui/ui.css`, `ui/ui.js`, global `window.AtlasUI`, local storage
  prefix `atlas.`. The embedding-host integration is gone from the core (parent-frame message bridge, status
  indicator in the tab bar, host-sent performance level); the app bar is always drawn by the page. What the
  indicator displayed is now exposed as the `agents` event for extensions.
- Names: `ATLAS_*` env vars, `atlas-command` config/state directories, `atlas_command` cookie,
  `atlas-*` tmux sessions, `X-Atlas-Token` header, `.atlas-command/uploads`.

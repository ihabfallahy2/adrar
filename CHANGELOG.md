# Changelog

## 0.1.0 (unreleased)

### Added
- Initial import of the standalone core: web UI, session/transcript reader for Claude Code, Codex
  and Gemini (agy), tmux control, uploads, token authentication, `atlas-command` and
  `atlas-command-run` launchers, systemd user unit and tests. Server messages are in English;
  the web UI is still Spanish and will be translated separately.
- HTTP tests (ephemeral port, temporary HOME/XDG).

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
- Names: `ATLAS_*` env vars, `atlas-command` config/state directories, `atlas_command` cookie,
  `atlas-*` tmux sessions, `X-Atlas-Token` header, `.atlas-command/uploads`.

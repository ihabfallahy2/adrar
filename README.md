# Atlas Command

A local web workspace to run and watch your coding-agent CLIs (Claude Code, Codex, Gemini/agy)
side by side from a browser, using the subscriptions you already have. Agents run in `tmux`
sessions named `atlas-*`; Atlas Command reads their transcripts and lets you send text and keys,
launch new sessions, attach files and close sessions.

Python standard library only; no dependencies to install.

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
| `ATLAS_DEBUG` | unset | Log every request |
| `XDG_CONFIG_HOME`, `XDG_STATE_HOME` | `~/.config`, `~/.local/state` | Token in `$XDG_CONFIG_HOME/atlas-command/`, state in `$XDG_STATE_HOME/atlas-command/` |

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

# Contributing to adrar

Thanks for helping. adrar is small on purpose: a Python standard-library server and a plain JavaScript and CSS
interface that run and watch coding-agent CLIs on your own machine.

## Before you start

- **Questions and ideas** go to [Discussions](../../discussions). An idea becomes an issue once it is clear what to build.
- **Bugs** go to an issue, with the steps to reproduce them.
- **Security problems** never go to a public issue: see [SECURITY.md](SECURITY.md).
- **License:** adrar is under the [Apache License 2.0](LICENSE). By contributing you agree that your contribution
  is licensed under it too (section 5 of the license); no separate agreement is needed.

## Workflow

1. Every change starts with **one focused issue**.
2. Create the branch **from the issue** ("Create a branch" in the issue, or
   `gh issue develop N --base develop --name feature/N-short-name`), so GitHub links them. Branch names are
   `feature/N-…`, `fix/N-…` or `chore/N-…`, where `N` is the issue number.
3. Open the pull request into **`develop`** with `Closes #N` in its body. A check verifies the branch name and that
   line; when the pull request merges, the issue is closed and the branch deleted.
4. `main` only receives releases from `develop`.

## Project rules

- The server uses **only the Python standard library**; the interface is **plain JavaScript and CSS**. Third-party
  code under `ui/vendor/` is added only after agreement in an issue.
- **No telemetry**, no new network access and no background behaviour unless the issue asks for it.
- **Never weaken a security check** (token and cookie, Host and Origin, JSON content type, loopback default,
  confirmation for write actions) to make something pass.
- Every new interface string goes into `ui/i18n.js` in **English and Spanish**.
- Keep the extension API (`window.Adrar`) backward compatible: new hooks are optional.
- Visual changes follow `brand/BRAND.md` and the boards in `brand/reference/`; attach screenshots at 1440, 834
  and 390 px, light and dark.
- No personal data, machine-specific paths, hostnames or tokens anywhere: code, tests, docs or commit messages.

## Checks

Every pull request runs them on GitHub (the `Tests` workflow), and a pull request merges only when they pass there;
a failed browser check keeps its screenshots and log as a workflow artifact. Running them locally first is
recommended (it needs Chromium at `/usr/bin/chromium`, tmux and Node 22 or newer):

```sh
python3 -m unittest discover -s tests     # twice: a test that passes once and fails once is flaky
for f in tests/*.mjs; do node "$f"; done  # browser checks, one at a time
```

Tests use temporary HOME and XDG directories and a private tmux socket, and never start a real agent; some are
skipped if `tmux` is missing. The browser checks start their own isolated instance; never point them at a running
installation.

## Code of conduct

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).

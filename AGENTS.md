# Instructions for coding agents

## Scope

Work only on what was asked. Keep each change small and focused, preserve existing behavior unless the change is
meant to alter it, and do not infer requirements from names or comments. If a required behavior, compatibility
constraint or destructive step is unclear, stop and ask.

## Workflow

1. Every change starts with a focused GitHub issue and a branch from `develop` named
   `feature/N-…`, `fix/N-…` or `chore/N-…`, where `N` is the issue number. Create the branch from the issue
   (`gh issue develop N --base develop --name feature/N-…`, or "Create a branch" in the issue) so GitHub links
   the branch and its pull request to the issue from the start; pull requests into `develop` are not linked
   otherwise, because it is not the default branch.
2. Work in a separate worktree (`../adrar-wt-N`) on that branch (`git fetch` first, then
   `git worktree add ../adrar-wt-N <branch>`). The main checkout stays on an up-to-date `develop` and
   is only read, never edited: sessions that coordinate work run there.
3. Open the pull request into `develop` with `Closes #N` in its body. Merge it only after every required check
   has been run and its result observed (see below). Never chain a merge after a check without gating on the
   result: once the local checks have passed and the diff is reviewed, merge with `gh pr merge --auto --merge`, so
   GitHub merges only when the required CI checks pass. Rulesets on `main` and `develop` enforce this: changes only
   through pull requests, required status checks, no force push and no deletion. Every issue has exactly one branch
   and one pull request (ISSUE -> BRANCH -> PR); the `pr-flow` workflow checks the branch name and the `Closes #N`
   line, and when the pull request merges it closes the issue and deletes the branch.
4. `main` is release-ready. Promote `develop` to `main` through a release pull request with a Semantic
   Versioning increment of `VERSION`, a `CHANGELOG.md` update and the website's Releases page regenerated
   from it (`python3 tools/site_releases.py`); the website deploys by itself once it merges. The release pull
   request has no issue of its own to close; the issues of its changes were already closed when their pull
   requests merged into `develop`.
5. Never force-push shared branches or bypass checks. Record why a change was made in the issue, the pull
   request and `CHANGELOG.md`.

Large, well-specified tasks may be delegated to subagents, each in its own worktree and branch, with a precise
brief. The lead session designs, reviews the diff and gates the merge. Parallel tasks must not share a worktree;
before starting one, check that no other session is already working on that issue.

## Implementation rules

- The server uses only the Python standard library. The UI is plain JavaScript and CSS. Vendored third-party
  code (`ui/vendor/`) is added only with explicit approval.
- No new network access, telemetry or background behavior unless requested. GitHub access stays opt-in
  (`ADRAR_GITHUB`, `ADRAR_GITHUB_WRITE`) and goes through `gh`: with the user's own login, or with adrar's own token
  when the user presses "Connect GitHub" (device flow, the only direct requests to github.com, never before that).
- Do not weaken security checks (token and cookie, Host/Origin checks, JSON content type, loopback default,
  confirmation for write actions) to make something pass.
- Keep the extension API (`window.Adrar`) and environment options backward compatible: new hooks are optional,
  existing ones keep their meaning. Embedding products depend on them.
- Every new UI string goes into `ui/i18n.js` in English and Spanish.
- The repository is meant to become public. It must not contain references to downstream or private
  integrations, machine-specific paths, hostnames, IP addresses, tokens or personal names: not in code, test
  fixtures, documentation, commit messages or pull request text. Use generic examples
  (`https://runner.example.ts.net`, `octo-dev`).
- Update `README.md` and `site/` when setup, configuration or user-visible behavior changes.

## Required checks

The `Tests` workflow runs them on every pull request (`unit`, and one `browser (…)` job per browser check) and the
rulesets require them, so auto-merge only merges what passed there. Run them in the branch's worktree as well before
pushing for review, so failures show up early:

```sh
python3 -m unittest discover -s tests     # twice: a test that passes once and fails once is flaky, fix it
for f in tests/*.mjs; do node "$f"; done  # one at a time: running browser checks in parallel causes false failures
```

Browser checks start their own instance with its own `XDG_CONFIG_HOME`, `XDG_STATE_HOME` and port; never point
them at a running installation. Review the final diff for unrelated changes, secrets and personal data. If a
check cannot run, say so and do not claim it passed.

#!/usr/bin/env python3
"""Review digest of the GitHub repository of the current folder, read-only through gh.
Exit 0: nothing to report. 1: findings. 2: could not run (GitHub access off, gh missing, not a repository)."""
import json
import os
import subprocess
import sys


def gh(*args):
    try:
        r = subprocess.run(["gh", *args], capture_output=True, text=True, timeout=60)
    except FileNotFoundError:
        print("gh is not installed.")
        sys.exit(2)
    except (OSError, subprocess.TimeoutExpired) as exc:
        print(f"gh failed: {exc}")
        sys.exit(2)
    if r.returncode != 0:
        print("gh failed: " + (r.stderr.strip().splitlines() or ["unknown error"])[0][:200])
        sys.exit(2)
    try:
        return json.loads(r.stdout or "null")
    except ValueError:
        print("gh returned something unexpected.")
        sys.exit(2)


def failing(pr):
    for c in pr.get("statusCheckRollup") or []:
        if not isinstance(c, dict):
            continue
        if c.get("conclusion") in ("FAILURE", "TIMED_OUT", "CANCELLED", "STARTUP_FAILURE", "ACTION_REQUIRED") or c.get("state") in ("FAILURE", "ERROR"):
            return True
    return False


def analyze(prs, issues):
    """(prs without a review, prs with failing checks, issues without labels) as readable lines."""
    unreviewed = [f"#{p['number']} {p.get('title', '')}" for p in prs
                  if not p.get("isDraft") and not p.get("reviewDecision")]
    broken = [f"#{p['number']} {p.get('title', '')}" for p in prs if failing(p)]
    unlabeled = [f"#{i['number']} {i.get('title', '')}" for i in issues if not i.get("labels")]
    return unreviewed, broken, unlabeled


def main():
    if os.environ.get("ATLAS_GITHUB_ENABLED") == "0":
        print("GitHub access is off on this server (start it with ATLAS_GITHUB=1); the review digest cannot run.")
        return 2
    repo = gh("repo", "view", "--json", "nameWithOwner")
    name = repo.get("nameWithOwner") if isinstance(repo, dict) else None
    if not name:
        print("Could not tell which GitHub repository this folder belongs to.")
        return 2
    prs = gh("pr", "list", "--state", "open", "--limit", "50", "--json", "number,title,reviewDecision,statusCheckRollup,isDraft") or []
    issues = gh("issue", "list", "--state", "open", "--limit", "100", "--json", "number,title,labels") or []
    unreviewed, broken, unlabeled = analyze(prs, issues)
    print(f"GitHub review digest for {name}")
    print()
    sections = (("Open pull requests without a review", unreviewed), ("Open pull requests with failing checks", broken),
                ("Open issues without labels", unlabeled))
    found = False
    for title, items in sections:
        if items:
            found = True
            print(f"{title} ({len(items)})")
            for i in items[:50]:
                print(f"  {i}")
            print()
    if not found:
        print("Nothing to report.")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())

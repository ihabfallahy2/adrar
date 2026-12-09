#!/usr/bin/env python3
"""Git hygiene report for the repository in the current folder.
Exit 0: nothing to report. 1: findings. 2: could not run (not a git repository, git missing)."""
import subprocess
import sys


def git(*args):
    try:
        r = subprocess.run(["git", *args], capture_output=True, text=True, timeout=60)
    except (OSError, subprocess.TimeoutExpired) as exc:
        print(f"git failed: {exc}")
        sys.exit(2)
    return r


def lines(*args):
    r = git(*args)
    return [l for l in r.stdout.splitlines() if l.strip()] if r.returncode == 0 else []


def default_branch():
    r = git("symbolic-ref", "--short", "refs/remotes/origin/HEAD")
    if r.returncode == 0 and r.stdout.strip():
        return r.stdout.strip().split("/", 1)[-1]
    for name in ("main", "master", "develop"):
        if git("rev-parse", "--verify", "--quiet", f"refs/heads/{name}").returncode == 0:
            return name
    return ""


def worktrees():
    out, cur = [], {}
    for l in git("worktree", "list", "--porcelain").stdout.splitlines() + [""]:
        if not l.strip():
            if cur:
                out.append(cur)
            cur = {}
        else:
            k, _, v = l.partition(" ")
            cur[k] = v
    return out


def main():
    if git("rev-parse", "--is-inside-work-tree").returncode != 0:
        print("Not a git repository.")
        return 2
    findings = []
    status = lines("status", "--porcelain")
    if status:
        findings.append(("Uncommitted or untracked changes", status))
    base = default_branch()
    ahead = []
    for l in lines("for-each-ref", "--format=%(refname:short)\t%(upstream:short)\t%(upstream:track)", "refs/heads"):
        name, up, track = (l.split("\t") + ["", ""])[:3]
        if not up:
            ahead.append(f"{name}: no upstream branch")
        elif "ahead" in track:
            ahead.append(f"{name}: {track.strip('[]')} of {up}")
    if ahead:
        findings.append(("Branches not pushed", ahead))
    if base:
        merged = [b.strip().lstrip("*+ ").strip() for b in lines("branch", "--merged", base)]
        merged = [b for b in merged if b and b != base and not b.startswith("(")]
        if merged:
            findings.append((f"Local branches already merged into {base}", merged))
    gone = [f"{w.get('worktree', '?')}" for w in worktrees() if "prunable" in w]
    if gone:
        findings.append(("Worktrees whose folder is missing (git worktree prune)", gone))
    if not findings:
        print("Git hygiene: nothing to report.")
        return 0
    for title, items in findings:
        print(f"{title} ({len(items)})")
        for i in items[:50]:
            print(f"  {i}")
        if len(items) > 50:
            print(f"  ... and {len(items) - 50} more")
        print()
    return 1


if __name__ == "__main__":
    sys.exit(main())

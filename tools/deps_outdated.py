#!/usr/bin/env python3
"""Outdated dependencies of the project in the current folder (npm, a project virtualenv, Go, Cargo).
Exit 0: everything is current. 1: outdated packages. 2: could not run (no supported project found)."""
import json
import os
import shutil
import subprocess
import sys


def run(args, timeout=180):
    try:
        return subprocess.run(args, capture_output=True, text=True, timeout=timeout)
    except (OSError, subprocess.TimeoutExpired) as exc:
        print(f"{args[0]} failed: {exc}")
        return None


def npm():
    r = run(["npm", "outdated", "--json"])
    if r is None:
        return None
    try:
        d = json.loads(r.stdout or "{}")
    except ValueError:
        print("npm outdated returned something unexpected.")
        return None
    return [f"{n}: {v.get('current', '?')} -> {v.get('latest', '?')} (wanted {v.get('wanted', '?')})"
            for n, v in sorted(d.items()) if isinstance(v, dict)]


def python(py):
    # -I keeps the project folder (the current directory) off the import path, so a pip.py or pip/ there is not run
    # instead of pip (#166). The interpreter itself is the project's: adrar runs this tool in Act mode for that reason.
    r = run([py, "-I", "-m", "pip", "list", "--outdated", "--format", "json"])
    if r is None:
        return None
    if r.returncode and not r.stdout.strip():
        print(f"pip failed: {(r.stderr.strip().splitlines() or ['no output'])[-1]}")   # not "up to date": nothing was checked
        return None
    try:
        d = json.loads(r.stdout or "[]")
    except ValueError:
        print("pip returned something unexpected.")
        return None
    return [f"{p['name']}: {p['version']} -> {p['latest_version']}" for p in d if isinstance(p, dict) and "latest_version" in p]


def decode_stream(text):
    dec, out, i = json.JSONDecoder(), [], 0
    text = text.strip()
    while i < len(text):
        obj, j = dec.raw_decode(text, i)
        out.append(obj)
        i = j
        while i < len(text) and text[i].isspace():
            i += 1
    return out


def go():
    r = run(["go", "list", "-u", "-m", "-json", "all"], 300)
    if r is None:
        return None
    try:
        mods = decode_stream(r.stdout)
    except ValueError:
        print("go list returned something unexpected.")
        return None
    return [f"{m['Path']}: {m.get('Version', '?')} -> {m['Update'].get('Version', '?')}" for m in mods
            if isinstance(m, dict) and isinstance(m.get("Update"), dict)]


def cargo():
    r = run(["cargo", "outdated", "--root-deps-only"], 300)
    if r is None:
        return None
    rows = [l for l in r.stdout.splitlines() if l.strip()]
    return rows[2:] if len(rows) > 2 and rows[0].startswith("Name") else (rows if r.stdout.strip() and "All dependencies are up to date" not in r.stdout else [])


def main():
    found = []      # (manager, list of lines)
    if os.path.isfile("package.json") and shutil.which("npm"):
        found.append(("npm", npm()))
    py = next((p for p in (".venv/bin/python", "venv/bin/python") if os.access(p, os.X_OK)), None)
    if py:
        found.append(("Python (project virtualenv)", python(os.path.abspath(py))))
    if os.path.isfile("go.mod") and shutil.which("go"):
        found.append(("Go", go()))
    if os.path.isfile("Cargo.toml") and shutil.which("cargo"):
        probe = run(["cargo", "outdated", "--version"], 30)
        if probe is not None and probe.returncode == 0:
            found.append(("Cargo", cargo()))
    if not found:
        print("No supported project found (package.json, a .venv or venv folder, go.mod or Cargo.toml, with its tool installed).")
        return 2
    outdated, ok = 0, 0
    for name, rows in found:
        if rows is None:
            print(f"{name}: could not check\n")
            continue
        ok += 1
        if rows:
            outdated += len(rows)
            print(f"{name}: {len(rows)} outdated")
            for l in rows[:100]:
                print(f"  {l}")
            print()
        else:
            print(f"{name}: up to date\n")
    if not ok:
        return 2
    return 1 if outdated else 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Detect and run the test suite of the project in the current folder.
Exit 0: tests passed. 1: tests failed. 2: could not run (no test suite detected)."""
import json
import os
import re
import shutil
import subprocess
import sys


def has_pytest():
    try:
        return subprocess.run(["python3", "-c", "import pytest"], capture_output=True, timeout=30).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False


def detect():
    if os.path.isfile("package.json"):
        try:
            with open("package.json", encoding="utf-8") as fh:
                scripts = (json.load(fh) or {}).get("scripts") or {}
        except (OSError, ValueError, AttributeError):
            scripts = {}
        if isinstance(scripts, dict) and scripts.get("test") and shutil.which("npm"):
            return ["npm", "test"]
    pytest_cfg = os.path.isfile("pytest.ini") or os.path.isfile("conftest.py")
    if os.path.isfile("pyproject.toml"):
        with open("pyproject.toml", encoding="utf-8", errors="replace") as fh:
            pytest_cfg = pytest_cfg or "[tool.pytest" in fh.read()
    if pytest_cfg and has_pytest():
        return ["python3", "-m", "pytest", "-q"]
    if os.path.isdir("tests"):
        if has_pytest():
            return ["python3", "-m", "pytest", "-q"]
        return ["python3", "-m", "unittest", "discover", "-s", "tests"]
    if os.path.isfile("Cargo.toml") and shutil.which("cargo"):
        return ["cargo", "test"]
    if os.path.isfile("go.mod") and shutil.which("go"):
        return ["go", "test", "./..."]
    if os.path.isfile("Makefile"):
        with open("Makefile", encoding="utf-8", errors="replace") as fh:
            if re.search(r"^test\s*:", fh.read(), re.M) and shutil.which("make"):
                return ["make", "test"]
    return None


def main():
    cmd = detect()
    if not cmd:
        print("No test suite detected (package.json with a test script, tests folder, Cargo.toml, go.mod, Makefile with a test target).")
        return 2
    print("Running: " + " ".join(cmd), flush=True)
    try:
        return 0 if subprocess.run(cmd, timeout=6 * 3600).returncode == 0 else 1
    except (OSError, subprocess.TimeoutExpired) as exc:
        print(f"Could not run the tests: {exc}")
        return 2


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Fake `claude` for the store tests: records its argv and answers `plugin ...` with canned JSON. Never touches the network.
Behaviour comes from files in $HOME: needs_accept (a command to demand before installing), fail (make every call fail)."""
import json, os, sys
from pathlib import Path

home = Path(os.environ["HOME"])
args = sys.argv[1:]
with open(home / "claude_calls.jsonl", "a") as fh:
    fh.write(json.dumps(args) + "\n")
if (home / "fail").exists():
    print("boom: something went wrong", file=sys.stderr)
    sys.exit(1)
inst_f = home / ".claude" / "plugins" / "installed_plugins.json"
set_f = home / ".claude" / "settings.json"
def rd(f):
    try:
        return json.loads(f.read_text())
    except Exception:
        return {}
if args[:2] == ["plugin", "install"]:
    pid = args[-1]
    need = home / "needs_accept"
    if need.exists() and "--accept-command" not in args:
        print(json.dumps({"success": False, "shownCommand": {"command": need.read_text().strip(), "sha256": "a" * 64}}))
        sys.exit(1)
    d = rd(inst_f)
    d.setdefault("plugins", {})[pid] = [{"installPath": str(home / "inst" / pid), "version": "1.0.0"}]
    inst_f.write_text(json.dumps(d))
    print(json.dumps({"success": True, "plugin": pid}))
elif args[:2] == ["plugin", "uninstall"]:
    d = rd(inst_f)
    d.get("plugins", {}).pop(args[-1], None)
    inst_f.write_text(json.dumps(d))
    print(json.dumps({"success": True}))
elif args[:2] in (["plugin", "enable"], ["plugin", "disable"]):
    d = rd(set_f)
    d.setdefault("enabledPlugins", {})[args[-1]] = args[1] == "enable"
    set_f.write_text(json.dumps(d))
    print("ok")
else:
    print(json.dumps({"success": True}))

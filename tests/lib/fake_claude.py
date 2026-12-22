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
    print("boom: " + (" ".join(args) if (home / "echo_secret").exists() else "something went wrong"), file=sys.stderr)
    sys.exit(1)
inst_f = home / ".claude" / "plugins" / "installed_plugins.json"
set_f = home / ".claude" / "settings.json"
def rd(f):
    try:
        return json.loads(f.read_text())
    except Exception:
        return {}
mcp_f = home / ".claude.json"
if args[:2] == ["mcp", "add"] or args[:2] == ["mcp", "remove"]:
    if (home / "echo_secret").exists():
        print("boom: " + " ".join(args), file=sys.stderr)
        sys.exit(1)
    d = rd(mcp_f)
    srv = d.setdefault("mcpServers", {})
    if args[1] == "remove":
        srv.pop(args[-1], None)
    else:
        rest = args[2:]
        ent = {}
        if "--" in rest:
            i = rest.index("--")
            ent["type"], ent["command"], ent["args"] = "stdio", rest[i + 1], rest[i + 2:]
            rest = rest[:i]
        pos, j = [], 0
        while j < len(rest):
            if rest[j] in ("-s", "-t", "-e", "-H"):
                if rest[j] == "-e":
                    ent.setdefault("env", {})[rest[j + 1].split("=", 1)[0]] = rest[j + 1].split("=", 1)[1]
                elif rest[j] == "-H":
                    ent.setdefault("headers", {})[rest[j + 1].split(": ", 1)[0]] = rest[j + 1].split(": ", 1)[1]
                elif rest[j] == "-t":
                    ent["type"] = rest[j + 1]
                j += 2
            else:
                pos.append(rest[j])
                j += 1
        if "command" not in ent and len(pos) > 1:
            ent["url"] = pos[1]
        srv[pos[0]] = ent
    mcp_f.write_text(json.dumps(d))
    print("ok")
elif args[:2] == ["plugin", "install"]:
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

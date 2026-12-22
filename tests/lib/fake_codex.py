#!/usr/bin/env python3
"""Fake `codex` for the store tests: records its argv and keeps its MCP servers in $HOME/.codex/config.toml, like the real one.
Behaviour from files in $HOME: fail (every call fails), echo_secret (the error repeats its arguments, as a careless CLI might)."""
import json, os, sys
from pathlib import Path

home = Path(os.environ["HOME"])
args = sys.argv[1:]
with open(home / "codex_calls.jsonl", "a") as fh:
    fh.write(json.dumps(args) + "\n")
if (home / "fail").exists():
    print("boom: " + (" ".join(args) if (home / "echo_secret").exists() else "something went wrong"), file=sys.stderr)
    sys.exit(1)
state_f = home / ".codex" / "mcp_state.json"
cfg = home / ".codex" / "config.toml"
state_f.parent.mkdir(parents=True, exist_ok=True)
try:
    st = json.loads(state_f.read_text())
except Exception:
    st = {}
if args[:2] == ["mcp", "add"]:
    name, rest = args[2], args[3:]
    ent = {}
    if "--" in rest:
        i = rest.index("--")
        ent["command"], ent["args"] = rest[i + 1], rest[i + 2:]
        rest = rest[:i]
    for j, a in enumerate(rest):
        if a == "--url":
            ent["url"] = rest[j + 1]
        elif a == "--env":
            ent.setdefault("env", {})[rest[j + 1].split("=", 1)[0]] = rest[j + 1].split("=", 1)[1]
        elif a == "--bearer-token-env-var":
            ent["bearer_token_env_var"] = rest[j + 1]
    st[name] = ent
elif args[:2] == ["mcp", "remove"]:
    st.pop(args[2], None)
state_f.write_text(json.dumps(st))
lines = []
for n, e in st.items():
    lines.append(f"[mcp_servers.{n}]")
    for k, v in e.items():
        if k != "env":
            lines.append(f"{k} = {json.dumps(v)}")
    if e.get("env"):
        lines.append(f"[mcp_servers.{n}.env]")
        lines += [f"{k} = {json.dumps(v)}" for k, v in e["env"].items()]
cfg.write_text("\n".join(lines) + "\n")
print("ok")

#!/usr/bin/env python3
"""Test launcher: runs adrar.py with the MCP registry address pointed at a local fake (argv[1]). Not a user-facing option on purpose."""
import importlib.util
import sys
from pathlib import Path

url = sys.argv[1]
spec = importlib.util.spec_from_file_location("adrar", Path(__file__).resolve().parents[2] / "adrar.py")
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
m.MCP_REGISTRY_URL = url
sys.argv = ["adrar.py", *sys.argv[2:]]
m.main()

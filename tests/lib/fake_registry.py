#!/usr/bin/env python3
"""A local stand-in for the MCP Registry, for the tests only: serves GET /v0/servers from a fixed catalog and counts the hits.
Run as a script (`fake_registry.py PORT`) for the browser check; import `serve()` from the unit tests. Never touches the network."""
import json
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

OFFICIAL = "io.modelcontextprotocol.registry/official"


def entry(server, status="active", latest=True):
    return {"server": server, "_meta": {OFFICIAL: {"status": status, "isLatest": latest}}}


NOTES = {"name": "io.github.octo-dev/notes", "title": "Octo Notes", "description": "Notes for agents, stored locally.", "version": "0.3.0",
         "websiteUrl": "https://notes.example.com", "repository": {"url": "https://github.com/octo-dev/notes", "source": "github"},
         "icons": [{"src": "https://icons.example.com/notes.png"}],
         "packages": [{"registryType": "npm", "identifier": "@octo-dev/notes-mcp", "version": "0.3.0", "runtimeHint": "npx",
                       "transport": {"type": "stdio"}, "packageArguments": [{"type": "positional", "value": "mcp"}],
                       "environmentVariables": [{"name": "NOTES_API_KEY", "description": "Your Notes key", "isSecret": True, "placeholder": "nk-...", "isRequired": True},
                                                {"name": "NOTES_REGION", "description": "Region", "default": "eu"}]}]}
SEARCH = {"name": "com.example/search", "title": "Example Search", "description": "Web search for agents.", "version": "1.2.0",
          "packages": [{"registryType": "pypi", "identifier": "example-search", "version": "1.2.0", "runtimeHint": "uvx", "transport": {"type": "stdio"},
                        "packageArguments": [{"type": "named", "name": "--safe", "value": "on"}]}],
          "remotes": [{"type": "streamable-http", "url": "https://search.example.com/mcp",
                       "headers": [{"name": "Authorization", "description": "Bearer token", "isSecret": True, "placeholder": "Bearer ..."}]}]}
BOX = {"name": "io.github.octo-dev/box", "title": "Octo Box", "description": "Sandboxed tools in a container.", "version": "2.0.0",
       "packages": [{"registryType": "oci", "identifier": "ghcr.io/octo-dev/box-mcp", "version": "2.0.0", "transport": {"type": "stdio"},
                     "environmentVariables": [{"name": "BOX_TOKEN", "isSecret": True, "isRequired": True}]}]}
STREAM = {"name": "com.example/stream", "title": "Example Stream", "description": "A live feed over SSE.", "version": "0.1.0",
          "remotes": [{"type": "sse", "url": "https://stream.example.com/sse"}]}
KEYED = {"name": "com.example/keyed", "title": "Example Keyed", "description": "A remote service with an API key header.", "version": "1.0.0",
         "remotes": [{"type": "streamable-http", "url": "https://keyed.example.com/mcp",
                      "headers": [{"name": "X-Api-Key", "isSecret": True, "isRequired": True}]}]}
ODD = {"name": "com.example/odd", "title": "Example Odd", "description": "Ships a package kind adrar does not run.", "version": "1.0.0",
       "packages": [{"registryType": "nuget", "identifier": "Example.Odd", "version": "1.0.0", "transport": {"type": "stdio"}}]}
GONE = {"name": "com.example/gone", "title": "Example Gone", "description": "Deleted entry.", "version": "1.0.0"}
OLD_NOTES = {**NOTES, "version": "0.2.0"}
CATALOG = [entry(OLD_NOTES, latest=False), entry(NOTES), entry(SEARCH), entry(BOX), entry(STREAM), entry(KEYED), entry(ODD), entry(GONE, status="deleted")]
PAGE = 4


class Registry(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, catalog=None, page=PAGE):
        super().__init__(("127.0.0.1", 0), _Handler)
        self.catalog, self.page, self.hits = catalog or CATALOG, page, []

    @property
    def url(self):
        return f"http://127.0.0.1:{self.server_address[1]}/v0/servers"


class _Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        u = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        if u.path == "/__hits":                       # test-only: how many registry requests arrived
            body = json.dumps(self.server.hits).encode()
            self.send_response(200)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        self.server.hits.append({"path": u.path, "query": q, "ua": self.headers.get("User-Agent", "")})
        if u.path != "/v0/servers":
            self.send_response(404)
            self.end_headers()
            return
        items = [e for e in self.server.catalog if not q.get("search") or q["search"].lower() in json.dumps(e["server"]).lower()]
        start = int(q["cursor"][1:]) if q.get("cursor", "").startswith("c") else 0
        size = min(int(q.get("limit") or self.server.page), self.server.page)
        part = items[start:start + size]
        md = {"count": len(part)}
        if start + size < len(items):
            md["nextCursor"] = f"c{start + size}"
        body = json.dumps({"servers": part, "metadata": md}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def serve(**kw):
    r = Registry(**kw)
    threading.Thread(target=r.serve_forever, daemon=True).start()
    return r


if __name__ == "__main__":
    r = Registry()
    print(r.server_address[1], flush=True)
    r.serve_forever()

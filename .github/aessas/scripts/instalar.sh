#!/usr/bin/env bash
# Installs the pinned scanners into one folder, checking each download against its published SHA-256.
# Usage: scripts/instalar.sh [folder [tool...]]   folder: $AESSAS_HOME or ~/.local/share/aessas by default;
#        tools: gitleaks osv-scanner trivy semgrep (all by default).
# Prints the bin folder on the last line, so CI can add it to PATH. Safe to run again: a tool already
# installed at its pinned version is kept.
set -euo pipefail

GITLEAKS_VERSION=8.30.1
GITLEAKS_SHA256=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb
OSV_VERSION=2.8.1
OSV_SHA256=57f5f728d1d2e5fe74c38e9e900d3ce707316b206360cfc3a798eb997d183b1f
TRIVY_VERSION=0.77.0
TRIVY_SHA256=c9504e6ff8184b91e8e7266c84ad8538f76347f1e5488e07cb083855883cd9a6
SEMGREP_VERSION=1.190.0

home="${1:-${AESSAS_HOME:-$HOME/.local/share/aessas}}"
shift || true
wanted=" ${*:-gitleaks osv-scanner trivy semgrep} "
bin="$home/bin"
mkdir -p "$bin"
# Several runners on one machine may share the folder: one install at a time.
exec 9>"$home/.lock"
flock 9
mkdir -p "$home/descargas"

if [ "$(uname -sm)" != "Linux x86_64" ]; then
  echo "aessas: only Linux x86-64 is supported, this is $(uname -sm)" >&2
  exit 1
fi

fetch() { # url sha256 destination
  local tmp="$home/descargas/$(basename "$3").part"
  curl -fsSL --retry 3 -o "$tmp" "$1"
  echo "$2  $tmp" | sha256sum -c --quiet - || { rm -f "$tmp"; echo "aessas: checksum mismatch for $1" >&2; exit 1; }
  mv "$tmp" "$3"
}

# Already installed at the pinned version, or not asked for.
have() { [[ "$wanted" != *" $1 "* ]] || { [ -x "$bin/$1" ] && [ "$(cat "$bin/.$1.version" 2>/dev/null)" = "$2" ]; }; }

if ! have gitleaks "$GITLEAKS_VERSION"; then
  fetch "https://github.com/gitleaks/gitleaks/releases/download/v$GITLEAKS_VERSION/gitleaks_${GITLEAKS_VERSION}_linux_x64.tar.gz" \
    "$GITLEAKS_SHA256" "$home/descargas/gitleaks.tar.gz"
  tar -xzf "$home/descargas/gitleaks.tar.gz" -C "$bin" gitleaks
  echo "$GITLEAKS_VERSION" > "$bin/.gitleaks.version"
fi

if ! have osv-scanner "$OSV_VERSION"; then
  fetch "https://github.com/google/osv-scanner/releases/download/v$OSV_VERSION/osv-scanner_linux_amd64" \
    "$OSV_SHA256" "$bin/osv-scanner"
  chmod +x "$bin/osv-scanner"
  echo "$OSV_VERSION" > "$bin/.osv-scanner.version"
fi

if ! have trivy "$TRIVY_VERSION"; then
  fetch "https://github.com/aquasecurity/trivy/releases/download/v$TRIVY_VERSION/trivy_${TRIVY_VERSION}_Linux-64bit.tar.gz" \
    "$TRIVY_SHA256" "$home/descargas/trivy.tar.gz"
  tar -xzf "$home/descargas/trivy.tar.gz" -C "$bin" trivy
  echo "$TRIVY_VERSION" > "$bin/.trivy.version"
fi

if ! have semgrep "$SEMGREP_VERSION"; then
  rm -rf "$home/semgrep"
  # uv first: the self-hosted runner's CPU is x86-64-v2 and uv's Python builds run there.
  if command -v uv >/dev/null; then
    uv venv -q --seed --python 3.12 "$home/semgrep"
  else
    python3 -m venv "$home/semgrep"
  fi
  "$home/semgrep/bin/python" -m pip install -q --disable-pip-version-check "semgrep==$SEMGREP_VERSION"
  ln -sf "$home/semgrep/bin/semgrep" "$bin/semgrep"
  echo "$SEMGREP_VERSION" > "$bin/.semgrep.version"
fi

rm -rf "$home/descargas"
echo "$bin"

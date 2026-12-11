#!/usr/bin/env bash
# Prints, as base64 on stdout, a Stellar CLI config that holds ONLY the named identity,
# ready to be stored as the CAATINGA_CI_STELLAR_CONFIG_B64 repository secret.
#
# Why this exists: `ctg identity export` archives the whole Stellar CLI config directory,
# which contains every identity on the machine. Exporting that would put all of those keys
# in one secret. This script builds an isolated directory with a single identity first.
#
# Usage: scripts/ops/export-ci-identity.sh <identity> > ci-config.b64     (never print it)
set -euo pipefail

IDENTITY="${1:?usage: export-ci-identity.sh <identity>}"
SRC="${STELLAR_CONFIG_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/stellar}"
FILE="$SRC/identity/$IDENTITY.toml"
[ -f "$FILE" ] || { echo "identity file not found: $FILE" >&2; exit 1; }

DIR="$(mktemp -d)"
trap 'rm -rf "$DIR"' EXIT
mkdir -p "$DIR/identity"
install -m 600 "$FILE" "$DIR/identity/$IDENTITY.toml"

count="$(find "$DIR" -type f | wc -l)"
[ "$count" -eq 1 ] || { echo "refusing: expected exactly 1 file, found $count" >&2; exit 1; }
echo "exporting 1 identity file ($IDENTITY); nothing else" >&2

tar -C "$DIR" -czf - . | base64 -w0

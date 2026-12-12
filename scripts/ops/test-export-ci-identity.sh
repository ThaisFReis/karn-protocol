#!/usr/bin/env bash
# Offline test (no network, no secret): export-ci-identity.sh must archive exactly the
# identity it is asked for, even when the config directory holds others.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$WORK/stellar/identity"
printf 'secret_key = "FAKE-ONE"\n' > "$WORK/stellar/identity/ci-one.toml"
printf 'secret_key = "FAKE-TWO"\n' > "$WORK/stellar/identity/other-two.toml"
printf 'secret_key = "FAKE-THREE"\n' > "$WORK/stellar/identity/other-three.toml"

archive="$(STELLAR_CONFIG_HOME="$WORK/stellar" bash "$HERE/export-ci-identity.sh" ci-one 2>/dev/null)"
entries="$(printf '%s' "$archive" | base64 -d | tar -tzf - | grep -v '/$' | sed 's#^\./##')"

[ "$entries" = "identity/ci-one.toml" ] || { echo "FAIL: archive holds: $entries" >&2; exit 1; }
if printf '%s' "$archive" | base64 -d | tar -xzOf - 2>/dev/null | grep -q 'FAKE-TWO\|FAKE-THREE'; then
  echo "FAIL: another identity leaked into the archive" >&2; exit 1
fi

if STELLAR_CONFIG_HOME="$WORK/stellar" bash "$HERE/export-ci-identity.sh" missing >/dev/null 2>&1; then
  echo "FAIL: exporting a missing identity should fail" >&2; exit 1
fi
echo "ok: the archive holds exactly one identity; a missing identity is refused"

#!/usr/bin/env bash
# Upgrades one contract of the operator instance in place and proves the state survived.
#
#   1. snapshot the state            (reads)
#   2. ctg upgrade --expected-hash   (skipped with --check-only)
#   3. snapshot the state again      -> must be identical
#   4. fetch the WASM that is live   -> its sha256 must equal <expected-hash>
#   5. optional --expect "key: value" lines that must appear after the upgrade
#
# Exit codes: 0 verified; 1 state changed; 2 on-chain hash differs; 3 expectation missing;
# anything else: a command failed. `ctg` itself exits 0 on some failures (see the friction
# log), so every check here is done by comparing values, not by reading its exit code.
#
# Usage: scripts/ops/verify-upgrade.sh <contract> <expected-hash> <identity> [--check-only] [--expect "k: v"]...
set -euo pipefail

CONTRACT="${1:?contract name}"
EXPECTED_HASH="${2:?sha256 of the WASM that must be live afterwards}"
IDENTITY="${3:?identity}"
shift 3

CHECK_ONLY=0
EXPECT=()
while [ $# -gt 0 ]; do
  case "$1" in
    --check-only) CHECK_ONLY=1 ;;
    --expect) shift; EXPECT+=("${1:?--expect needs a value}") ;;
    *) echo "unknown option: $1" >&2; exit 64 ;;
  esac
  shift
done

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OP_DIR="$HERE/../../deploy/operator"
NETWORK=testnet
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

echo "== before"
"$HERE/snapshot-state.sh" "$IDENTITY" "$NETWORK" | tee "$WORK/before.txt"

if [ "$CHECK_ONLY" -eq 0 ]; then
  echo "== upgrade $CONTRACT -> $EXPECTED_HASH"
  (cd "$OP_DIR" && npx ctg upgrade "$CONTRACT" --network "$NETWORK" --source "$IDENTITY" --expected-hash "$EXPECTED_HASH")
else
  echo "== upgrade skipped (--check-only)"
fi

echo "== after"
"$HERE/snapshot-state.sh" "$IDENTITY" "$NETWORK" | tee "$WORK/after.txt"

if ! diff -u "$WORK/before.txt" "$WORK/after.txt"; then
  echo "FAIL: observable state changed across the upgrade" >&2
  exit 1
fi
echo "state identical across the upgrade"

CONTRACT_ID="$(jq -r ".networks.$NETWORK.contracts.\"$CONTRACT\".contractId" "$OP_DIR/caatinga.artifacts.json")"
stellar contract fetch --id "$CONTRACT_ID" --network "$NETWORK" --out-file "$WORK/live.wasm" >/dev/null 2>&1
LIVE_HASH="$(sha256sum "$WORK/live.wasm" | cut -d' ' -f1)"
echo "on-chain wasm sha256: $LIVE_HASH"
if [ "$LIVE_HASH" != "$EXPECTED_HASH" ]; then
  echo "FAIL: the code on the network ($LIVE_HASH) is not the expected build ($EXPECTED_HASH)" >&2
  exit 2
fi

for line in "${EXPECT[@]:-}"; do
  [ -n "$line" ] || continue
  key="${line%%:*}"
  got="$(cd "$OP_DIR" && npx ctg read "$key" --network "$NETWORK" --source "$IDENTITY" --no-resolve-aliases 2>&1 | grep '^ℹ' | grep -v 'Network:\|Contract:\|Method:' | tail -1 | sed 's/^ℹ //' || true)"
  if [ "$key: $got" != "$line" ]; then
    echo "FAIL: expected '$line' but got '$key: $got'" >&2
    exit 3
  fi
  echo "expected: $line"
done
echo "VERIFIED"

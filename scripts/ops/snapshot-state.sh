#!/usr/bin/env bash
# Prints the observable state of the operator instance as stable "key: value" lines.
# Reads only: nothing is signed or submitted.
# Usage: scripts/ops/snapshot-state.sh <identity> [network]
set -euo pipefail

IDENTITY="${1:?usage: snapshot-state.sh <identity> [network]}"
NETWORK="${2:-testnet}"
cd "$(dirname "${BASH_SOURCE[0]}")/../../deploy/operator"

READS=(
  valocracy.name
  valocracy.symbol
  valocracy.total_supply
  valocracy.governor
  valocracy.treasury
  governor.valocracy
  governor.proposal_count
  treasury.valocracy
  treasury.governor
)

for q in "${READS[@]}"; do
  out="$(npx ctg read "$q" --network "$NETWORK" --source "$IDENTITY" --no-resolve-aliases 2>&1)" || {
    echo "snapshot: read failed for $q" >&2
    echo "$out" | tail -5 >&2
    exit 1
  }
  value="$(printf '%s\n' "$out" | grep '^ℹ' | grep -v 'Network:\|Contract:\|Method:' | tail -1 | sed 's/^ℹ //')"
  [ -n "$value" ] || { echo "snapshot: empty result for $q" >&2; exit 1; }
  echo "$q: $value"
done

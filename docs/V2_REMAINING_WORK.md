# Karn Protocol v2 — Remaining Implementation Plan

**Date:** 2026-04-01
**Based on:** `docs/karn-protocol-update-v2.md` + gap analysis `docs/reports/KARN_PROTOCOL_UPDATE_V2_IMPLEMENTATION_GAPS.md`
**Status:** In progress — contract core complete, gaps below remain

---

## Overview

The core Valocracy v2 changes are in place (track_id, secondary_rarity, activity_level,
credit_activity, guardian track scoping, update_primary, v2 Mana formula). This document
covers what still needs to be implemented, in priority order.

Items are separated into **in-repo** (can be done now) and **out-of-repo** (backend or
operational layer, outside this codebase).

---

## Open Design Decisions (must be resolved before implementing)

These are contradictions or ambiguities in the v2 document that affect implementation choices.

### D1 — Founder badge: permanent or decaying?

The document contradicts itself:

- **Section 3.2** lists `ID 1 → Founder (genesis, permanente)` — implies permanent Mana
- **Section 14.2** defines Founder as `Badge ID 10, Rarity 50` with normal decay like any badge

The current contract still has `permanent_level` in `UserStats` and `calculate_mana` falls
back to it after credential expiry. If v2 eliminates the permanent concept, `permanent_level`
should be removed and the genesis badge (ID 1) should behave like all others.

**Decision needed:** Does v2 keep `permanent_level` as a historical exception, or does
every badge — including the genesis Founder badge — decay in 180 days?

### D2 — Mana formula: does CredentialBonus subtract the floor?

Section 6.1 states:
```
CredentialBonus = credential_level × (credential_expiry − now) / 180d
```

Section 8.7 (code snippet) shows:
```rust
let extra = stats.credential_level.saturating_sub(floor);  // subtracts 5
```

The section 6.2 table uses `credential_level = 80 → Mana = 5 + 80 = 85`, which matches
the section 6.1 formula (no subtraction). But the current implementation follows section 8.7
(subtracts floor). These produce different results.

**Decision needed:** Is CredentialBonus `level × ratio` or `(level − 5) × ratio`?

### D3 — Primary identity during onboarding

Section 4.1 says: *"When a participant enters the ecosystem, she declares her primary area.
This choice is formalized on-chain as `primary_track_id`."*

`self_register` today only mints the Member badge (ID 0) — it does not accept or store a
`track_id`. The only path to set `primary_track_id` is `update_primary`, which requires
Governor auth — too much friction for initial onboarding.

**Decision needed:** How does `primary_track_id` get set at registration?

Options:
- **A) Add `track_id` to `self_register`** — simplest, breaking change to the function
  signature; backend signs the payload that already includes the declared track
- **B) New user-callable `declare_primary(track_id)`** — callable once per user, after
  registration, no Governor required; `primary_valor_id` stays `None` until first badge
- **C) Backend sets it via `update_primary` after registration** — requires a Governor
  proposal for every new member; impractical at scale

**Recommended:** Option A. `self_register` is backend-gated anyway (requires a backend
signature); adding `track_id` to the signed payload costs nothing and closes the gap cleanly.

---

## P0 — Contract gaps (in-repo, blocking)

### P0.1 — Guardian self-mint not blocked

**What the doc says (section 14.8):**
> *"Guardian cannot mint badges for herself. The contract verifies `guardian != account`
> and rejects the transaction if they are the same address."*

**Current state:** `guardian_mint` has no such check. It requires auth from both parties —
but if `guardian == account`, the same signature satisfies both `require_auth()` calls.

**What to implement:**

In `contracts/valocracy/src/lib.rs`, inside `guardian_mint`, add before the valor lookup:

```rust
if guardian == account {
    return Err(ValocracyError::NotAuthorized);
}
```

Add a test `test_guardian_mint_self_mint_rejected` that sets up a Guardian authorized for
a track_id and attempts to mint for themselves — must return `NotAuthorized`.

**Files:** `contracts/valocracy/src/lib.rs`, `contracts/valocracy/src/test.rs`

---

### P0.2 — Primary identity not set during onboarding

**Current state:** `self_register` initializes `UserStats` with
`primary_track_id: None, primary_valor_id: None`. The only way to fill them is `update_primary`
(Governor only).

**What to implement (pending D3 resolution — assuming Option A):**

1. Add `track_id: u64` parameter to `self_register`
2. Add it to the signed payload so the backend controls the declared track
3. After `mint_internal`, load the resulting `UserStats` and set `primary_track_id = Some(track_id)`
4. `primary_valor_id` can be set to the minted member token ID or left `None` until a
   domain badge is minted (design call)

Update `sdk/src/clients/ValocracyClient.ts` — `selfRegister()` signature must include `trackId`.

Add test `test_self_register_sets_primary_track_id` verifying the field is non-None after
registration.

**Files:** `contracts/valocracy/src/lib.rs`, `contracts/valocracy/src/test.rs`,
`sdk/src/clients/ValocracyClient.ts`

---

### P0.3 — Mana formula discrepancy (pending D2)

**Current state:** Implementation uses `(credential_level − 5) × ratio` (section 8.7).
The narrative (section 6.1 and 6.2 table) implies `credential_level × ratio`.

**What to implement (after D2 is resolved):**

If the correct formula is `credential_level × ratio` (no floor subtraction):
- Update `calculate_mana` in `contracts/valocracy/src/lib.rs`
- Update `calculateMana` in `sdk/src/utils/decay.ts`
- Recalculate all expected values in `sdk/src/__tests__/utils/decay.test.ts`
- Run `cargo test -p valocracy --lib` and `npm test` to confirm no regressions

If the current `(level − 5)` formula is intentional, document the reasoning and update
section 6.1 of the v2 doc to be consistent with section 8.7.

**Files:** `contracts/valocracy/src/lib.rs`, `sdk/src/utils/decay.ts`,
`sdk/src/__tests__/utils/decay.test.ts`

---

### P0.4 — Permanent level removal (pending D1)

**Current state:** `UserStats.permanent_level` exists and `calculate_mana` has a fallback
path that returns `permanent_level` as `credentialBonus` after credential expiry.

**What to implement (if D1 resolves to "no permanent level"):**

1. Remove `permanent_level` from `UserStats` in `contracts/valocracy/src/types.rs`
2. Remove the `else if permanent_level > 0` branch from `calculate_mana`
3. Remove `permanentLevel` from `calculateMana` in `sdk/src/utils/decay.ts`
4. Update all tests that pass `permanentLevel`
5. The genesis Founder badge (ID 1) becomes a normal badge with rarity decay

**If D1 resolves to "keep permanent level":** no action needed in contract; update only
the documentation to clarify the exception.

---

## P0 — SDK (in-repo, blocking)

### P0.5 — Regenerate TypeScript bindings from v2 WASM

**Current state:** `sdk/src/generated/valocracy/src/index.ts` describes the v1 contract
(`Valor` with only `rarity`+`metadata`, `UserStats` with `level`+`expiry`). Every v2
method in `ValocracyClient.ts` that uses new types casts with `as any`.

**What to implement:**

1. Build the v2 WASM:
   ```bash
   cd contracts
   cargo build --target wasm32-unknown-unknown --release -p valocracy
   ```

2. Regenerate bindings:
   ```bash
   stellar contract bindings typescript \
     --wasm target/wasm32-unknown-unknown/release/valocracy.wasm \
     --output ../sdk/src/generated/valocracy \
     --overwrite
   ```

3. Remove all `as any` casts from `sdk/src/clients/ValocracyClient.ts` — replace with
   the correct generated types.

4. Verify `npm run build` in `sdk/` compiles cleanly.

**Files:** `sdk/src/generated/valocracy/src/index.ts` (regenerated),
`sdk/src/clients/ValocracyClient.ts`

**Prerequisite:** wasm32-unknown-unknown target must be installed
(`rustup target add wasm32-unknown-unknown`).

---

## P1 — SDK completeness (in-repo)

### P1.1 — React hook missing v2 fields

**Current state:** `sdk/src/react/hooks/useValocracy.ts` returns `level` and `mana` but
does not expose `activityLevel`, `primaryTrackId`, or `primaryValorId`.

**What to implement:**

Add to the hook's return shape:
- `activityLevel: number`
- `primaryTrackId: bigint | null`
- `primaryValorId: bigint | null`

Source them from the new client methods: `getActivityLevel()`, `getPrimaryTrackId()`,
`getPrimaryValorId()`. These can be fetched in the same `Promise.all` as the existing calls.

**Files:** `sdk/src/react/hooks/useValocracy.ts`

---

### P1.2 — SDK README has broken imports and wrong API examples

**Current state (from gap report):**
- `sdk/README.md` imports `calculateManaAtTimestamp`, which does not exist (actual export
  is `calculateMana`)
- Example usage of `useValocracy` shows old property names

**What to implement:**

Fix the import name on line ~36 of `sdk/README.md`. Update the hook usage example to
match the actual return shape. Add a minimal example using `activityLevel` and
`primaryTrackId` (after P1.1 is done).

**Files:** `sdk/README.md`

---

## P1 — Infrastructure (in-repo)

### P1.3 — Initialize script uses v1 API

**Current state:** `scripts/initialize-contracts.sh` passes old parameters like
`--founder`, `--founder_valor_id`, and does not configure `secondary_rarity`, `track_id`,
Guardian tracks, or credit authorities.

**What to implement:**

Rewrite the script in three logical phases:

**Phase 1 — Bootstrap:** Deploy contracts, call `initialize`. No v1-specific params.

**Phase 2 — Badge taxonomy:** For each badge 20–59 (per the taxonomy in section 3.3),
call `set_valor` with `valor_id`, `rarity`, `secondary_rarity`, `track_id`, `metadata`.
The values from the doc:

| ID | Badge | Rarity | Sec. Rarity | Track |
|----|-------|--------|-------------|-------|
| 20 | Rust Developer | 25 | 8 | 1 |
| 21 | Soroban Smart Contracts | 30 | 10 | 1 |
| 22 | Frontend Web3 | 20 | 7 | 1 |
| 23 | Backend & APIs | 20 | 7 | 1 |
| 24 | DeFi Development | 25 | 8 | 1 |
| 30 | UX/UI Design | 22 | 7 | 2 |
| 31 | Brand Identity | 20 | 7 | 2 |
| 32 | Web3 Product Design | 25 | 8 | 2 |
| 40 | Growth Marketing | 20 | 7 | 3 |
| 41 | Content Strategy | 18 | 6 | 3 |
| 42 | Community Building | 20 | 7 | 3 |
| 50 | Web3 Legal Foundations | 22 | 7 | 4 |
| 51 | Smart Contract Law | 28 | 9 | 4 |
| 52 | Compliance & Regulatório | 25 | 8 | 4 |
| 55 | DeFi Finance | 22 | 7 | 5 |
| 56 | Tokenomics | 25 | 8 | 5 |
| 57 | Financial Modeling Web3 | 22 | 7 | 5 |

Leadership badges (IDs 10–19) and community badges (60+) per section 14.

**Phase 3 — Roles:** Register initial Guardians per track and credit authorities.
Use placeholder addresses that can be substituted at deploy time via env vars.

**Files:** `scripts/initialize-contracts.sh`

---

### P1.4 — `contracts/tests` is broken and outside workspace

**Current state:** `contracts/tests/` contains integration and fuzz tests but is not
in the `contracts/Cargo.toml` workspace. It uses old v1 API signatures.

**Decision:** Either archive it or bring it into the workspace with updated API calls.

**What to implement (if keeping):**

1. Add `"tests"` to the `members` array in `contracts/Cargo.toml`
2. Port `contracts/tests/integration_tests.rs` to the v2 API:
   - `initialize` new signature
   - `self_register` new signature (if D3/P0.2 adds `track_id`)
   - `guardian_mint` new signature
3. Run `cargo test --workspace` to confirm everything passes together

**If archiving:** move to `contracts/tests/_archived/` and document why in a README note.

**Files:** `contracts/Cargo.toml`, `contracts/tests/integration_tests.rs`

---

### P1.5 — CONTRACT_REFERENCE.md is outdated with merge conflict

**Current state:** `docs/contracts/CONTRACT_REFERENCE.md` documents the v1 Valocracy API
and contains a visible merge conflict marker.

**What to implement:**

1. Remove the merge conflict markers
2. Update the `initialize` signature section
3. Update `set_valor`, `guardian_mint`, `credit_activity`, `update_primary` — all new or
   changed signatures
4. Add sections for: `set_guardian_tracks`, `remove_guardian`, `set_credit_authority`,
   `revoke_credit_authority`, `pause_credit`, `resume_credit`
5. Update the error codes table to include new errors from `errors.rs`
6. Update the events table for the new struct-based events
7. Remove all references to permanent Founder (pending D1 resolution)

**Files:** `docs/contracts/CONTRACT_REFERENCE.md`

---

## P2 — Out-of-repo (backend / operational layer)

These items are described in the v2 proposal but belong to a backend service or operational
runbook, not this smart contract repository. They are listed here for completeness.

### P2.1 — Activity catalog backend

Section 12 defines activities as entities with `peso`, `frequencia_max`, `validacao`,
`evidencia`, `checkpoints`. This catalog lives in the backend — the contract only receives
the final numeric credit. A backend service needs to implement:

- Activity CRUD (Admin/Guardian creates activities)
- Participant enrollment
- Checkpoint tracking and validation
- Mentora closes activity → calls `credit_activity` on-chain

### P2.2 — Two-step badge validation flow

Section 11.1 describes:
1. Backend validates objective criteria (modules complete, prerequisites met)
2. Guardian reviews and signs → `guardian_mint` is called

The contract already enforces Guardian track authorization. The backend must enforce step 1
and gate the Guardian UI/API behind successful step-1 validation.

### P2.3 — Credit aggregation and batching

Section 5.4 says the backend aggregates individual activity completions and calls
`credit_activity` in batch. The on-chain cap (200 credits / 30 days) applies to the
aggregated call, not per-activity.

### P2.4 — Anomaly monitoring and key rotation

Section 13.5 recommends the backend alert when a credit authority issues above a volume
threshold per hour. A runbook for `revoke_credit_authority` via governance proposal should
be documented.

### P2.5 — Migration runbook for existing members

On upgrade to v2, existing members have `primary_track_id = None`. A migration plan is
needed to backfill these via `update_primary` governance proposals or an admin batch
operation, so existing members' cross-domain rarity calculations work correctly.

---

## Implementation Order

```
1. Resolve D1, D2, D3 (design decisions) — everything else depends on these
2. P0.1 — guardian != account check (small, independent, can go first)
3. P0.2 — self_register primary track (after D3 decision)
4. P0.3 — Mana formula fix (after D2 decision)
5. P0.4 — permanent_level removal (after D1 decision, if removing)
6. P0.5 — regenerate SDK bindings (after contract changes stabilize)
7. P1.1 — React hook v2 fields (after P0.5)
8. P1.2 — SDK README fixes (fast, any time)
9. P1.3 — initialize script rewrite (after P0.2 and P0.5)
10. P1.4 — contracts/tests workspace fix (independent)
11. P1.5 — CONTRACT_REFERENCE.md update (after all contract changes are final)
12. P2.x — backend layer (separate planning cycle)
```

---

## Files to Modify

| File | Changes |
|------|---------|
| `contracts/valocracy/src/lib.rs` | P0.1, P0.2, P0.3, P0.4 |
| `contracts/valocracy/src/types.rs` | P0.4 (if removing permanent_level) |
| `contracts/valocracy/src/test.rs` | P0.1, P0.2, P0.3, P0.4 |
| `contracts/Cargo.toml` | P1.4 |
| `contracts/tests/integration_tests.rs` | P1.4 |
| `sdk/src/generated/valocracy/src/index.ts` | P0.5 (regenerated) |
| `sdk/src/clients/ValocracyClient.ts` | P0.2, P0.5 |
| `sdk/src/utils/decay.ts` | P0.3 (if formula changes) |
| `sdk/src/__tests__/utils/decay.test.ts` | P0.3 (if formula changes) |
| `sdk/src/react/hooks/useValocracy.ts` | P1.1 |
| `sdk/README.md` | P1.2 |
| `scripts/initialize-contracts.sh` | P1.3 |
| `docs/contracts/CONTRACT_REFERENCE.md` | P1.5 |

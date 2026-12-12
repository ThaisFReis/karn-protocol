# Operations runbook: Karn contracts managed with Caatinga

Scope: the **operator instance** in `deploy/operator/` (valocracy, governor, treasury) on Stellar testnet. In this instance the upgrade authority stored in `valocracy` and `treasury` is the operator account, so `ctg upgrade` can sign it. Production wiring, where the Governor contract is the authority, is a different procedure (see "Not covered").

Every step is marked:

- **measured**: run on testnet on 2026-12-11; the output is in `docs/evidence/`.
- **read from code**: derived from the contract source or the Caatinga documentation, **not** run yet.

All commands run from `deploy/operator/`. `<identity>` is a Stellar CLI identity (here `karn-ops`); it is never an address and never a secret key.

## 0. Before anything else

**Tool versions decide the WASM hash.** The same commit built with Stellar CLI 28.1.0 gives `0c464390…` and with 30.0.1 gives `77f58bfc…` (measured, friction log F-27). `--expected-hash`, a rollback by rebuilding and the CI check only work if the build uses the same Stellar CLI, rustc, soroban-sdk and `Cargo.lock` as the build being compared. The contracts in the source tree now use soroban-sdk 30.0.0, which needs Stellar CLI 30.0.0 or newer to build. The code deployed on the operator instance was built with soroban-sdk 25.3.0 and Stellar CLI 28.1.0; to rebuild or roll back to those builds, keep a Stellar CLI 28.1.0 around. `ctg` runs the `stellar` found in `~/.cargo/bin` before any other in `PATH` (F-28).

| Check | Command | Why |
| --- | --- | --- |
| Tools | `npx ctg doctor --network testnet --source <identity>` | Must say `Status: ready`. |
| Deployed state | `npx ctg status --network testnet --strict` | Exit 0 only when everything configured is deployed. |
| Account funded | `stellar keys address <identity>` and look it up | An unfunded account fails with `Account not found` (F-13). |
| What is live | `stellar contract fetch --id <contract-id> --network testnet --out-file live.wasm && sha256sum live.wasm` | `ctg inspect` does **not** read the on-chain hash (F-22); this does. |

Never read "success" from the exit code alone: `ctg deploy` exits 0 even when its post-deploy verification fails (F-19). Read the output, and run `npx ctg smoke --network testnet --source <identity>` afterwards. `smoke` sets a non-zero exit code when a check fails (read from `smoke.command.ts`; it has been seen passing, not failing).

## 1. Deploy from scratch (measured)

```bash
export KARN_ASSET_TOKEN=$(stellar contract id asset --asset native --network testnet)
npx ctg deploy --network testnet --source <identity>
npx ctg smoke  --network testnet --source <identity>
npx ctg status --network testnet --strict
```

Measured: 1 minute 3 seconds for the three contracts and the three `initialize` hooks; about 10.6 XLM of testnet fees for the three uploads (simulated), plus creation. `KARN_ASSET_TOKEN` is read by the config; if it is unset, `ctg doctor` flags it before anything is sent. `KARN_SIGNER_HEX` is optional (default: 32 zero bytes, so signature-gated functions are disabled).

Do **not** re-run `ctg wire` to "fix" a failed check: it re-runs the `initialize` hooks that already succeeded (F-19). Use `ctg smoke` to repeat reads only.

## 2. Upgrade a contract in place (measured)

1. Build and note the hash of what you are about to ship:
   ```bash
   npx ctg build
   sha256sum ../../contracts/target/wasm32v1-none/release/valocracy.wasm
   ```
2. Record the state you will compare against (all reads, free):
   ```bash
   for q in valocracy.name valocracy.total_supply valocracy.governor valocracy.treasury governor.valocracy treasury.valocracy; do
     npx ctg read $q --network testnet --source <identity> --no-resolve-aliases; done
   ```
3. Upgrade, pinning the hash so a different build cannot slip in:
   ```bash
   npx ctg upgrade valocracy --network testnet --source <identity> --expected-hash <sha256 from step 1>
   ```
4. Verify: repeat the reads from step 2 (they must be identical), call the new function if there is one, fetch the live WASM and compare its sha256 (section 0).

Measured on 2026-12-11: `valocracy` 2.0 to 2.1.0 (adds `version()`), 11 seconds, upload fee 4.42 XLM (the simulation said 5.09 XLM, so it is an upper bound), `upgrade` call 4,447 stroops. The contract ID, `total_supply`, `governor` and `treasury` did not change.

## 3. Roll back a bad upgrade (measured)

`ctg` has no rollback command for an in-place upgrade (F-02). A rollback is a second upgrade to the previous WASM, which you must rebuild.

1. Find the hash to go back to: `jq '.networks.testnet.contracts.valocracy.history' caatinga.artifacts.json` (the entry before the bad one; its `gitCommit` says where it was built).
2. Rebuild that commit **in another directory**, so the working tree is untouched, with the Stellar CLI version that built it (28.1.0 for the builds recorded on 2026-12-11; the artifacts history does not store it):
   ```bash
   git archive <gitCommit> | tar -x -C /tmp/old && (cd /tmp/old/contracts && stellar contract build)
   sha256sum /tmp/old/contracts/target/wasm32v1-none/release/valocracy.wasm   # must equal the recorded hash
   ```
   If the hash differs, stop: do not upgrade to an unverified build. (Measured: it matched, across directories, because the toolchain and `Cargo.lock` are committed.)
3. Put that WASM where the config expects it and upgrade without rebuilding:
   ```bash
   cp /tmp/old/contracts/target/wasm32v1-none/release/valocracy.wasm ../../contracts/target/wasm32v1-none/release/valocracy.wasm
   npx ctg upgrade valocracy --network testnet --source <identity> --no-build --expected-hash <recorded hash>
   ```
   Without `--no-build`, `ctg upgrade` rebuilds the current source and re-applies the new code.
4. Verify as in section 2, step 4. After a rollback the function added by the bad version must be gone.

Measured: 9 seconds and one transaction (4,447 stroops). No upload was needed because that code was still stored on the network. Anything stored by the bad version in contract storage is **not** undone by a code rollback; only code is.

## 4. A deploy stopped halfway (read from code, not exercised)

`ctg deploy` writes each contract to `caatinga.artifacts.json` as it finishes, and skips contracts already recorded unless `--force` is given. Re-run the same command:

```bash
npx ctg deploy --network testnet --source <identity>
npx ctg status --network testnet --strict
```

Check afterwards that the `initialize` hooks ran for every contract (the reads in section 2, step 2). If one contract was deployed but not initialized, call its `initialize` once by hand with `ctg invoke`; do not re-run `ctg wire` for the others (they would fail with `AlreadyInitialized`; this is expected from the contract source, not exercised).

## 5. Replace the operator account (read from code, not exercised)

The operator account is the upgrade authority of `valocracy` and `treasury` in this instance. Both contracts expose `update_governor(new_governor)`, authorised by the current authority. To rotate the key:

1. Create the new identity: `stellar keys generate <new-identity>` and fund it.
2. From the **current** operator: `npx ctg invoke valocracy.update_governor --network testnet --source <identity> -- --new_governor <new account address>`, and the same for `treasury.update_governor`.
3. Check: `valocracy.governor` and `treasury.governor` return the new account (reads).
4. From then on use `--source <new-identity>`. Retire the old identity only after one upgrade signed by the new one has worked.

If the old key is **lost** before step 2, the instance can no longer be upgraded or reconfigured. There is no recovery path in the contracts: that is why production uses the Governor contract as authority (proposal and vote) instead of one account.

## 6. Keys and CI

- Keys live in the Stellar CLI store, referenced by identity name (`--source`). No secret is written to the repository, to `caatinga.config.ts`, or to a command line. `gitleaks protect --staged` and `scripts/scan-sensitive.sh` run before commits and in CI.
- CI that signs needs the identity as a secret, and **`ctg identity export` is not safe for that**: it archives the whole Stellar CLI config directory, so every identity on the machine would go into the secret (friction log F-25). Use `scripts/ops/export-ci-identity.sh <identity>`, which builds a directory with that single identity first (checked by `scripts/ops/test-export-ci-identity.sh`, which runs in CI). Store the output as `CAATINGA_CI_STELLAR_CONFIG_B64` in the `testnet-operator` environment and add required reviewers to that environment. Rotate it by exporting again after a key change (section 5).
- Never print an identity's secret to a log. Use addresses in evidence only after redaction (the files in `docs/evidence/` have them replaced).

## 7. Upgrade from CI (check-only run on GitHub; no upgrade sent from CI)

`.github/workflows/ops-upgrade.yml` is manual (`workflow_dispatch`) and never runs on push or pull request. Inputs: the contract, the sha256 the live code must have afterwards, `check_only` (default true) and an optional expectation such as `valocracy.version: "2.1.0"`. It runs `scripts/ops/verify-upgrade.sh`, which:

1. snapshots the observable state (9 reads);
2. runs `ctg upgrade --expected-hash` (skipped with `check_only`);
3. snapshots again and fails (exit 1) if anything differs;
4. fetches the WASM that is live and fails (exit 2) if its sha256 is not the expected one;
5. fails (exit 3) if the optional expectation does not hold.

It does not trust the exit code of `ctg` for success (F-19). Measured locally against the live instance on 2026-12-11, read-only: it passed with the live hash, failed with exit 2 for a different hash, and failed with exit 3 for a wrong expectation (`docs/evidence/ci-scripts-20261211-1.txt`). `ctg upgrade` with an `--expected-hash` that is not the local build is refused with `CAATINGA_INVALID_CONFIG` and sends nothing (`docs/evidence/failure-handling-20261211-1.txt`).

Run on GitHub on 2026-12-12 with `check_only` on `valocracy`: state identical and the live hash `0c464390…` as expected ([run](https://github.com/ThaisFReis/karn-protocol/actions/runs/49033427426)). It read only and sent no transaction.

What has **not** been run: an upgrade sent from the workflow (`check_only` false), and a CI-built WASM matching a locally built hash across machines.

## 8. Governed upgrade (the Governor contract is the authority)

Run from `deploy/governed`. The Governor there is the `short-voting` build (60 s delay, 10 minutes of voting), for demonstration only; the release build takes 1 day and 7 days.

1. Read and save the state, and `ctg read valocracy.version`.
2. Upload the new WASM and keep its hash: `stellar contract upload --wasm <file> --source <identity> --network testnet`.
3. Propose: `ctg invoke governor.propose -- --proposer <G...> --description "..." --actions '[{"contract_id":"<valocracy>","function":"upgrade","args":[{"bytes":"<hash>"}]}]'`.
4. After the delay, vote: `ctg invoke governor.cast_vote --no-resolve-aliases -- --voter <G...> --proposal_id <n> --support true`. Without `--no-resolve-aliases` the boolean is read as an identity alias (F-30).
5. After the voting period, when `get_proposal_state` is `2` (Succeeded): `ctg invoke governor.execute -- --proposal_id <n>`.
6. Verify: same state, new `version()`, and the on-chain WASM hash (`stellar contract fetch`) equals the uploaded one.

Executed on 2026-12-12: Valocracy went from `f7fee7df…` to `7c8b47c2…`, `version()` from 2.1.0 to 2.2.0, state identical; executing before the period ended was refused (`#9`). Evidence: `docs/evidence/governed-upgrade-20261212-1.txt`. `caatinga.artifacts.json` does not record this upgrade (F-31).

## Known issues in Karn found while doing this

Both block governance on a new deployment with the documented badge rarities. They are not fixed here.

- **A founder cannot propose.** Mana is `5 + (level - 5) * remaining / 180 days`, rounded down, so level 100 is worth 100 only in the ledger of registration and 99 right after. `proposal_threshold` is 100.
- **No badge can be minted.** `mint` deposits `rarity` shares in the Treasury, and the first deposit must be at least 1000 (`MIN_INITIAL_DEPOSIT`). Genesis does not go through the Treasury, so it starts with no shares.

The governed instance sets the Founder badge rarity to 1000 so the founder can propose. That is a demonstration setting, not a fix. Evidence: `docs/evidence/instance-A-governance-deadlock-20261212-1.txt`.

## Not covered

- Moving the deployed instance to the soroban-sdk 30 build. The local build now differs from what is recorded (`ctg doctor` shows it per contract); upgrading to it is a change of SDK major version and has not been rehearsed on testnet.
- A governed upgrade with the release voting windows (1 day and 7 days), and a governed rollback.
- Mainnet. Nothing here was run on mainnet.
- Data migration between contract versions with a changed storage layout.

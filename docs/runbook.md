# Operations runbook: Karn contracts managed with Caatinga

Scope: the **operator instance** in `deploy/operator/` (valocracy, governor, treasury) on Stellar testnet. In this instance the upgrade authority stored in `valocracy` and `treasury` is the operator account, so `ctg upgrade` can sign it. Production wiring, where the Governor contract is the authority, is a different procedure (see "Not covered").

Every step is marked:

- **measured**: run on testnet on 2026-12-11; the output is in `docs/evidence/`.
- **read from code**: derived from the contract source or the Caatinga documentation, **not** run yet.

All commands run from `deploy/operator/`. `<identity>` is a Stellar CLI identity (here `karn-ops`); it is never an address and never a secret key.

## 0. Before anything else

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
2. Rebuild that commit **in another directory**, so the working tree is untouched:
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
- CI that deploys needs the identity as a repository secret: `ctg identity export > stellar-config.b64`, stored as a secret and imported by the job (`ctg identity import`). Rotate it by exporting again after a key change (section 5). The workflows in this repository build and test without any secret; deploy and upgrade are manual jobs.
- Never print an identity's secret to a log. Use addresses in evidence only after redaction (the files in `docs/evidence/` have them replaced).

## Not covered

- The **governed** upgrade (Governor contract as authority) needs a proposal, a vote and `execute`. The deployed Governor fixes a 1-day voting delay and a 7-day voting period, so it cannot be demonstrated on testnet within a short window without a code change.
- Mainnet. Nothing here was run on mainnet.
- Data migration between contract versions with a changed storage layout.

# Caatinga friction log: Karn Protocol

Project: `karn-protocol` (three Soroban contracts: `valocracy`, `governor`, `treasury`), moved from hand-written shell scripts to Caatinga.
Track: Production-Grade Soroban. Caatinga CLI under test: 3.14.1 (clone at `74b2578`). Stellar CLI 28.1.0, rustc 1.97.1.

How to read this log:

- **Status** `confirmed` means it happened while running the tool, with the command and output kept in `docs/evidence/`. `from-docs` means it was found by reading the documentation or source and has not been run yet; it stays here only until it is confirmed or dropped.
- Entries are never rewritten after the fact. A wrong entry gets a follow-up line.
- No number appears here unless it came from a recorded run.

Severity: **blocker** (cannot proceed without a workaround), **major** (workaround costs real time), **minor** (confusing or rough, no workaround needed), **praise** (worked better than expected).

---

## Entries

### F-01 · from-docs · major · Upgrade of contracts governed by another contract

- **Context:** In Karn, `valocracy.upgrade` and `treasury.upgrade` require auth from the stored `governor` address, and `governor.upgrade` requires the governor contract's own auth (only reachable through an executed proposal).
- **What the docs say:** `ctg upgrade` uploads the WASM and invokes `upgrade(new_wasm_hash)` signed by the identity in `--source`, "admin-gated" (`docs/tutorials/contract-upgrade.md`, `docs/deploy-upgrade-spec.md`; the entrypoint name is fixed).
- **Gap:** An identity cannot sign for a contract address, so the in-place command cannot upgrade a contract whose upgrade authority is another contract. The docs do not describe a governed-upgrade path.
- **Plan:** test both paths. A: upgrade by governance proposal (`Action { valocracy, "upgrade", [hash] }`, vote, `execute`). B: a deployment where the authority is an account, using `ctg upgrade` directly.
- **Suggestion (tentative):** document the governed pattern, or add a mode that uploads the WASM, records it in artifacts, and prints the hash for another flow to execute.

### F-02 · confirmed · major · No in-place rollback command; it works as a second upgrade, with a manual step

- **What the docs say:** `ctg rollback` restores a historical `contractId` after a redeploy; for in-place upgrades "rebuild from git and run `ctg upgrade` again".
- **Impact on Karn:** the recovery runbook for a bad upgrade cannot use `ctg rollback`. It has to be a second upgrade to the previous WASM hash, which for Karn is again a governed upgrade (F-01).
- **Confirmed on testnet (`docs/evidence/rollback-20261211-1.txt`, `post-rollback-20261211-1.txt`):** rolling `valocracy` back from `f0cd29fa…` (2.1.0) to `0c464390…` worked as `ctg upgrade valocracy --no-build --expected-hash 0c464390…`: 9 seconds, exit 0, one transaction (`02f48da1…`, fee 4,447 stroops, no upload because that code was already stored on the network). State was identical afterwards, `version()` was gone, and the on-chain hash matched.
- **The manual step:** the artifacts `history` records the previous `wasmHash`, but `ctg upgrade` can only upload the WASM at the configured path. To go back I had to rebuild the old commit elsewhere (`git archive`, `stellar contract build`), check that its hash was the recorded one, and copy it over the configured path. Without `--no-build`, `ctg upgrade` would have rebuilt the current source and re-applied the new code.
- **Suggestion:** `ctg upgrade <contract> --to <wasmHash>` (or `ctg rollback --in-place`), reading the history; the code is usually still on the network and can be fetched by hash.

### F-03 · from-docs · to-check · Rust workspace vs the `pnpm test` step

- **What the docs say:** `ctg regression` runs `pnpm test` "even in npm projects".
- **Why it matters here:** `karn-protocol` tests are `cargo test` in `contracts/`. The step may fail or test the wrong thing in a Rust-first repository.
- **To confirm:** run `ctg regression --skip-test` and the default; record what each does.

### F-04 · partly confirmed · to-check · Wasm target and build command

- **What the docs say:** the recovery table names `rustup target add wasm32v1-none`.
- **Karn today:** `rust-toolchain.toml` pins `wasm32-unknown-unknown`, and the old scripts call `stellar contract build`.
- **Confirmed so far:** `stellar contract build` 28.1.0 writes to `target/wasm32v1-none/release/` and `doctor` expects the `wasm32v1-none` target (F-10). The repository's pinned toolchain listed only `wasm32-unknown-unknown`, which is why the CI needed a fix (PR #3).
- **Still to confirm:** which target `ctg build` actually uses with Stellar CLI 28.1.0, whether it respects the repository's pinned toolchain, and whether the resulting WASM hash is reproducible between local and CI.

### F-05 · confirmed · praise · Circular wiring between contracts

- **Confirmed on testnet (`docs/evidence/deploy-operator-20261211-1.txt`, `post-deploy-reads-20261211-1.txt`):** deploying the three contracts with no `dependsOn` and wiring them with `postDeploy` hooks worked. After the deploy, `valocracy.treasury`, `governor.valocracy` and `treasury.valocracy` point to the right contracts. The full graph deploy took 1 minute 3 seconds.
- **Update (from the contract source):** no constructor takes an address; all three `initialize` calls happen after deployment. The three contracts can therefore be deployed with no `dependsOn`, and the cycle is resolved by `postDeploy` hooks.

- **Context:** `valocracy.initialize` takes the governor and treasury addresses; `governor.initialize` takes the valocracy address. Dependencies point both ways.
- **To confirm:** how `dependsOn` and `${contracts.<name>.contractId}` behave with this cycle, and whether `postDeploy` hooks are the intended place for `initialize`.

### F-06 · confirmed · not a Caatinga issue · Identifier scan vs deployment artifacts

- **Context:** the repository's own guard (`scripts/scan-sensitive.sh`, CI job `sensitive-scan`) rejects Stellar identifiers (`C…`, `G…`, `S…`). `caatinga.artifacts.json` is a versioned file made of contract IDs by design.
- **Correction (2026-12-11):** the scan described here never matched anything. Its pattern was written as `'\\b[CGS]...\\b'` in single quotes, which `grep -E` reads as a literal backslash, so it reported OK with real contract IDs in the tree. It is fixed in `45bc661` and now skips `caatinga.artifacts.json` only. This is a defect in the Karn repository, not in Caatinga; the entry stays because the convention question (what is safe to commit) remains.
- **Why it belongs here:** any project with a leak guard will meet this. Not a Caatinga bug, but a good place for a documented convention (what is safe to commit).

---

### F-07 · confirmed · major · The project root must be a Node project, even for a Rust-first repository

- **Command:** `ctg doctor --network testnet` in `karn-protocol` (no `package.json` at the root; the SDK lives in `sdk/`).
- **Expected:** a check of Rust, Stellar CLI and the contracts, since the project is Soroban contracts.
- **Actual:** `✗ Project dependencies not installed`, with the fix "Run npm install (or pnpm install) in the project root". Status: `blocked`, exit code 1. There is nothing to install: the root has no `package.json`. Evidence: `docs/evidence/doctor-20261211-1.txt`.
- **Impact:** the repository needs a root `package.json` with `@caatinga/cli` as a dev dependency before `doctor` can pass, which is a Node file in a repository whose root is not Node.
- **Workaround (confirmed, `docs/evidence/doctor-20261211-2.txt`):** a root `package.json` with `@caatinga/cli` 3.14.2 and `@caatinga/core` 3.14.2 as dev dependencies; after `npm install` the check passes.
- **Suggestion:** let `doctor` skip the dependencies check when the config has no frontend or ZK section, or say that a root `package.json` is required.

### F-08 · confirmed · minor · Missing artifacts: the suggested fix scaffolds a template

- **Command:** same `ctg doctor` run.
- **Actual:** `✗ caatinga.artifacts.json not found or invalid`; fix: "Run npx ctg init, or restore a valid caatinga.artifacts.json".
- **Impact:** `ctg init <projectName>` creates a new directory from a template; its help has no option to initialise an existing project, and `ctg status` fails with `CAATINGA_ARTIFACT_NOT_FOUND`. The workaround was to write the empty file by hand from the example in `docs/config.md` (`version: 2`, `networks.testnet.contracts: {}`, `dependencyGraph: {}`); after that `doctor` exits 0 with status `ready` (`docs/evidence/doctor-status-20261211-3.txt`). Still to confirm: whether `ctg deploy` creates the file on its own.
- **Suggestion:** point the fix at the command that creates only the empty file, if there is one, or have `deploy` create it.

### F-09 · confirmed · minor · "Untested version" warnings on current tool versions

- **Actual:** `STELLAR_CLI_UNTESTED_VERSION` (Stellar CLI 28.1.0 is newer than the last-tested 28.0.0) and `STELLAR_SDK_UNTESTED_VERSION` (@stellar/stellar-sdk 17.5.0 newer than last-tested 16.0.1). Also: running 3.14.1 while the `latest` npm tag is 3.14.2.
- **Impact:** none functional so far. The warnings say "proceeding without compatibility guarantees", which is honest but noisy for anyone on the current Stellar CLI. Karn's own SDK pins `@stellar/stellar-sdk ^14.5.0`; it is not clear which SDK version `doctor` is reporting (17.5.0 is not the project's).
- **Suggestion:** say which `package.json` the SDK version was read from.

### F-10 · confirmed · praise · The config loads and the wasm target is recognised

- A `caatinga.config.ts` for three contracts in one Cargo workspace (`buildRoot: ./contracts`) loaded without errors, and `doctor` reported `✓ wasm32v1-none target installed`, matching what `stellar contract build` 28.1.0 compiles for (see F-04).

---

### F-11 · confirmed · minor · soroban-sdk version not read from a Cargo workspace

- **Command:** `ctg doctor`, version matrix section.
- **Actual:** `soroban-sdk (from contract Cargo.toml): valocracy: (not found in contracts/valocracy/Cargo.toml)`, and the same for governor and treasury.
- **Cause (read from the repository):** the SDK version is declared once in the workspace (`[workspace.dependencies] soroban-sdk = "=25.3.0"`), and each crate uses `soroban-sdk.workspace = true`.
- **Impact:** cosmetic, but it reads like a problem. Cargo workspaces are the usual layout for a multi-contract project.
- **Suggestion:** resolve `workspace = true` against the workspace `Cargo.toml`.

### F-12 · confirmed · minor · Bindings need a `frontend` section, even without a frontend

- **Command:** `ctg status --network testnet`.
- **Actual:** `Bindings skipped (no frontend configured)`; the hint says to add `frontend.bindingsOutput`. `frontend.bindingsOutput` is the only place that decides where bindings go.
- **Why it matters for Karn:** the TypeScript client bindings live in `sdk/src/generated/<contract>` (see PR #3, where stale bindings broke the SDK build). A contracts-and-SDK repository has no frontend, but it does need generated bindings.
- **To test:** set `frontend.bindingsOutput` to `./sdk/src/generated` and check that `ctg generate` writes the layout the SDK expects (one subdirectory per contract, with its own `package.json` named after the contract).
- **Suggestion:** a top-level `bindingsOutput` that does not imply a frontend.

---

### F-13 · confirmed · minor · `estimate deploy` needs a funded account, though it only simulates

- **Command:** `ctg estimate deploy valocracy --network testnet --source karn-ops`, with a freshly generated identity that has no funds (`docs/evidence/estimate-unfunded-20261211-1.txt`).
- **Expected:** a fee estimate; the docs call it "advisory ... simulated against the network".
- **Actual:** `CAATINGA_ESTIMATE_FAILED`, hint `error: Account not found`. The command printed the WASM hash it would deploy (useful), then failed.
- **Impact:** a cost estimate cannot be made before the account is funded. Funding on testnet is an action in itself (friendbot), so "estimate first, then decide to spend" is not possible on a clean machine.
- **Follow-up:** funding the account was not enough to get an estimate; see F-14.
- **Suggestion:** say in the help text that `--source` must be a funded account, or simulate with a placeholder source.
- **Note:** `ctg build` itself worked on the first try for the three-contract workspace (exit 0, `Workspace built`), reusing a single `stellar contract build` through `buildRoot`.

---

### F-14 · confirmed · major · `estimate deploy` gives no estimate for a WASM that is not on the network yet, and hides why

- **Command:** `ctg estimate deploy <contract> --network testnet --source karn-ops` for valocracy, governor and treasury, with the account funded by friendbot (`docs/evidence/estimate-funded-20261211-1.txt`).
- **Expected:** a fee estimate before deploying.
- **Actual:** for all three, `Fee estimate unavailable — simulation did not produce a parseable transaction fee`, with **exit code 0**. The message only shows the `stellar tx simulate ...` command line.
- **Real cause (found by running that command by hand):** `error: transaction simulation failed: HostError: Error(Storage, MissingValue)`. The estimate simulates `createContract` for the WASM hash, but the WASM has not been uploaded, so the host cannot find the code. The deploy command itself uploads first, so a first deploy always has this problem.
- **Impact:** `estimate deploy` cannot give a cost for the first deploy of a new WASM, which is the case where you most want one. A script that checks the exit code reads this as success.
- **Workaround used:** simulate the upload step alone (`stellar contract upload --build-only`, then `stellar tx simulate`) and read the fee from the envelope. Simulated upload fees, 2026-12-11 (stroops; 1 XLM = 10,000,000): valocracy 50,716,299 (5.07 XLM), governor 25,244,829 (2.52 XLM), treasury 29,656,315 (2.97 XLM). Total for the three uploads ≈ 10.56 XLM. These exclude `createContract` and `initialize` (`docs/evidence/upload-fees-20261211-1.txt`).
- **Suggestion:** estimate upload and create as two steps, show the stderr of the failed simulation, and exit non-zero when no estimate was produced.

---

### F-15 · confirmed · major · One config per directory; hooks and wiring cannot differ per network

- **Source:** `postDeploy` and `postDeployRead` are root-level fields in `caatinga.config.ts`; the CLI has no `--config` option (the file is always `caatinga.config.ts` in the working directory), and `docs/config.md` says multiple environments on the same network are not supported.
- **Impact:** two instances of the same contracts on testnet with different wiring (here: governed upgrade authority vs an operator account) need two project directories, each with its own config and its own `caatinga.artifacts.json`.
- **Confirmed (`docs/evidence/doctor-operator-20261211-1.txt` and `-2.txt`):** a second project directory, `deploy/operator/`, loads its own config, but `doctor` then fails with `Project dependencies not installed` because it looks for `node_modules` in that directory only, not in a parent. The directory needs its own `package.json` and its own `npm install`. After that, `doctor` exits 0 and `ctg build` works from there (`buildRoot: ../../contracts`).
- **Workaround used:** a second project directory for the operator instance, with its own `package.json`, `caatinga.config.ts` and `caatinga.artifacts.json`.
- **Suggestion:** per-network hooks, or `--config <file>`.

### F-16 · from-source · minor · `buildFeatures` is ignored when `buildRoot` is used

- **Source:** `build-workspace.ts` warns that `buildFeatures` "is ignored in workspace builds (buildRoot)"; `build-contract.ts` passes the values as raw arguments after `stellar contract build`.
- **Impact:** a Cargo feature that changes one contract (for example a testnet-only governance timing) cannot be combined with the single-workspace build; it forces per-contract builds.
- **To confirm:** run `ctg build governor` with a feature and check the raw-argument form (`--features x`).

### F-17 · confirmed · praise · Hook arguments are primitives; lists as JSON text work

- **Source:** hook `args` accept only string, number or boolean. Each value is passed as `--key String(value)`, and values starting with `-` are refused.
- **Consequence for Karn:** `initialize` takes `Vec<Address>`, `Vec<u64>` and `Vec<String>`, so they have to be written as JSON strings (`"[0, 1, 10]"`). Confirmed on testnet: `valocracy.initialize` accepted `genesis_members` as `["${source.address}"]` (the placeholder was replaced inside the JSON string), and the id, rarity and metadata lists. Afterwards `valocracy.total_supply` is 1 (the founder badge) and `valocracy.governor` is the operator account.

---

### F-18 · confirmed · praise + minor · `doctor` checks hook arguments before deploy, but the hint assumes an account

- **Command:** `ctg doctor --network testnet` in `deploy/operator`, where the config reads `asset_token` from an environment variable that was not set.
- **Actual:** `Post-deploy args (advisory): ✗ treasury.initialize arg "asset_token" = "UNSET_KARN_ASSET_TOKEN"`, with the hint `Use ${source.address} or a resolved G... address`.
- **Good:** an unresolved value is caught before any transaction is sent. This is what the placeholder in the config is for.
- **Minor:** `asset_token` is a token *contract* (a `C...` address), not an account, so the hint points the wrong way. It would help to name the other accepted form, `${contracts.<name>.contractId}`, or a literal contract id.

---

### F-19 · confirmed · major · A failed post-deploy step exits 0, and the suggested recovery would repeat `initialize`

- **Command:** `ctg deploy --network testnet --source karn-ops` in `deploy/operator`.
- **Actual:** the three contracts deployed and the three `initialize` hooks ran, but the read check `valocracy.name` with `expect: "Valocracy"` failed: `Expected "Valocracy" but got ""Valocracy""`. The command printed `Deploy succeeded, but post-deploy wiring failed` and **exited 0**.
- **Impact 1:** a pipeline that checks the exit code does not see a failed verification.
- **Impact 2:** the string a read returns is JSON-quoted, so the natural `expect: "<text>"` never matches a string result. The message is clear, but the docs example should say so; I changed the check to `{ matcher: "contains", value: "Valocracy" }` and `ctg smoke` then passed (3 reads).
- **Impact 3 (from the hint, not run):** the hint is `npx ctg wire`, which re-runs every `postDeploy` hook. Here that includes the three `initialize` calls that had already succeeded, so a re-run is expected to fail with `AlreadyInitialized`. The hint cannot tell which hooks already ran.
- **Suggestion:** exit non-zero when wiring or verification fails; run reads (`postDeployRead`) separately from writes so a failed check can be repeated alone (`ctg smoke` does this); record which hooks completed.

### F-20 · confirmed · minor · Deploy prints contract IDs but no transaction hashes

- **Command:** the same `ctg deploy`.
- **Actual:** the output lists the contract IDs and `Artifacts updated`; no upload or create transaction hash, and nothing for the `initialize` invokes.
- **Impact:** evidence of a deployment or an upgrade (the bounty asks for execution logs) has to be rebuilt afterwards from Horizon. Same for `ctg invoke`.
- **Suggestion:** print the transaction hash (and ledger) of every submitted transaction, or write them to the artifacts history.

---

### F-21 · confirmed · minor · Reading a method that does not exist prints the Stellar CLI usage text

- **Command:** `ctg read valocracy.version --network testnet --source karn-ops` against the deployed contract, before the upgrade that adds `version()` (`docs/evidence/pre-upgrade-20261211-1.txt`).
- **Actual:** the raw `stellar contract invoke` usage text, with `tip: a similar subcommand exists: 'governor'`. No Caatinga error code.
- **Why it matters:** "does this method exist yet" is exactly the check that proves an upgrade took effect, and it is the first thing a CI script would run. A clear "method not found in the deployed contract" with a code would be easy to assert on.
- **Suggestion:** map this failure to a Caatinga error code.

---

### F-22 · confirmed · major · `ctg inspect` does not compare the on-chain code with the artifact

- **Command:** `ctg inspect valocracy --network testnet` right after the upgrade (`docs/evidence/post-upgrade-20261211-1.txt`).
- **Docs say:** "Compare deployed on-chain state with local artifacts".
- **Actual:** it printed the artifact's WASM hash, `On-chain: reachable — Contract interface reachable on network.`, and `Local WASM: matches artifact`. The comparison is local build against artifact; it never reads the hash of the code that is on the network.
- **Why it matters:** after an upgrade, "is the new code live" is the question. A failed or partial upgrade would still print `reachable` and `matches artifact`.
- **Independent check used:** `stellar contract fetch --id <valocracy>` and `sha256sum`: the on-chain WASM was `f0cd29fa…`, equal to the local build (`docs/evidence/onchain-and-horizon-20261211-1.txt`).
- **Suggestion:** have `inspect` fetch the on-chain WASM hash and report a mismatch.

### F-23 · confirmed · praise · `ctg upgrade` with `--expected-hash` worked in one command, in about 11 seconds

- **Command:** `ctg upgrade valocracy --network testnet --source karn-ops --expected-hash f0cd29fa…` (`docs/evidence/upgrade-20261211-1.txt`).
- **Actual:** `Upgrade complete`, exit 0, 11 seconds. The contract ID did not change, `total_supply`, `governor` and `treasury` kept their values, and the new `version()` returned `"2.1.0"`.
- **Good:** the artifacts file gained a `history` entry with the previous WASM hash, `upgradeType: "in-place"`, the git commit, the rustc and Caatinga versions, and a checksum. `ctg status --strict` exited 0 with the new hash.
- **Cost, from Horizon:** the upload transaction was charged 44,228,014 stroops (about 4.42 XLM) against the simulated 50,860,142, so the simulation was an upper bound (about 15% high). The `upgrade` call itself was charged 4,447 stroops.
- **Still missing:** the transaction hashes are not printed (F-20); these came from Horizon.

---

### F-24 · confirmed · praise · The build is reproducible across directories

- **Command:** `stellar contract build` on the old commit extracted to a different directory (`git archive 452d0da`), with the pinned toolchain and `Cargo.lock`.
- **Actual:** the `valocracy.wasm` hash was `0c464390…`, equal to the one deployed from the original checkout an hour earlier. This is what makes `--expected-hash` and a rollback by rebuilding trustworthy.
- **Note:** it depends on `rust-toolchain.toml` and the committed `Cargo.lock` (see PR #3 and the toolchain pin). It took 1 minute on a warm machine.

---

### F-25 · confirmed from docs and source · major · `ctg identity export` archives every identity on the machine

- **Docs:** "Exports the Stellar CLI config directory as a base64 tarball", and the cheatsheet and `production-readiness.md` present `ctg identity export` as the way to produce `CAATINGA_CI_STELLAR_CONFIG_B64`.
- **Consequence:** following that advice on a developer machine puts every identity in `~/.config/stellar/identity/` into one CI secret. On the machine used here that is dozens of keys from unrelated projects. I caught it while writing the runbook, before running it.
- **Workaround used:** `scripts/ops/export-ci-identity.sh <identity>`, which copies one identity file into a temporary directory and archives that; `scripts/ops/test-export-ci-identity.sh` checks it offline.
- **Not run:** `ctg identity export` itself (to avoid creating an archive of every key).
- **Suggestion:** `ctg identity export --identity <name>`, and a warning in the docs about the whole-directory behaviour.

### F-26 · confirmed · praise + minor · `ctg upgrade --expected-hash` refuses a wrong hash before sending anything

- **Command:** `ctg upgrade valocracy --no-build --expected-hash 1111…1111` (`docs/evidence/failure-handling-20261211-1.txt`).
- **Actual:** `Local WASM hash "0c464390…" does not match --expected-hash "1111…"`, hint `Rebuild the contract or pass the correct --expected-hash value`, exit 1. The operator's latest transaction on Horizon was the same before and after: nothing was sent.
- **Minor:** the error code is `CAATINGA_INVALID_CONFIG`, though it is a guard failing, not a configuration error. A dedicated code would be easier to assert on.

---

### F-27 · confirmed · major · The Stellar CLI version is part of the WASM hash, and the artifacts history does not record it

- **Measured (2026-12-11):** the same commit of the contracts (`452d0da`, soroban-sdk 25.3.0, same `Cargo.lock`, same rustc 1.97.1) built with Stellar CLI 28.1.0 gives `0c464390…`, the hash that was deployed. Built with Stellar CLI 30.0.1 it gives `77f58bfc…`. The CLI hands its version to the SDK build script (`STELLAR_CLI_VERSION`), which embeds it.
- **Impact:** `--expected-hash`, a rollback by rebuilding (F-02) and any CI comparison are only meaningful if the build uses the same Stellar CLI version as the original. The `history[].metadata` of `caatinga.artifacts.json` records `rustcVersion` and `caatingaVersion` but not the Stellar CLI version, so the information needed to reproduce a recorded hash is missing.
- **Suggestion:** record the Stellar CLI version in the history metadata, and have `ctg upgrade --expected-hash` or `ctg inspect` say which version produced the recorded hash.

### F-28 · confirmed · major · `ctg` puts `~/.cargo/bin` ahead of the `stellar` you chose in `PATH`

- **Source:** `resolve-subprocess-env.ts` prepends `~/.cargo/bin` (and `$CARGO_HOME/bin`) to the `PATH` of every subprocess, then the other `PATH` entries.
- **Observed:** with Stellar CLI 30.0.1 first in `PATH` and 28.1.0 in `~/.cargo/bin`, `ctg doctor` reported 28.1.0 and `ctg build` failed with `soroban-sdk requires stellar-cli v30.0.0+ to build a contract`. The shell said 30.0.1, `ctg` used 28.1.0.
- **Workaround used:** an isolated `HOME` and `CARGO_HOME` whose `~/.cargo/bin` has the other `stellar` and symlinks to the rest of the toolchain. In that environment `ctg doctor`, `ctg build` and `ctg smoke` worked (F-29).
- **Suggestion:** honour an explicit choice (`CAATINGA_STELLAR_BIN`, or keep the user's `PATH` order), and print the path of the `stellar` binary in use in `doctor`.

### F-29 · confirmed · praise · Caatinga 3.14.2 works with Stellar CLI 30.0.1 despite the "untested" warning

- **Evidence:** `docs/evidence/ctg-with-stellar-cli-30-20261211-1.txt` (isolated environment from F-28): `ctg doctor` reports `Stellar CLI 30.0.1`, status `ready`; `ctg build` builds the three contracts; `ctg smoke` passes 3 reads against the contracts deployed with CLI 28.1.0.
- **Good:** `doctor` also flags `✗ valocracy — local f7fee7df vs artifact 0c464390` for each contract: the local build no longer matches what was recorded, which is true after the SDK bump. It still ends `Status: ready`, so the ✗ is easy to miss.
- **Not run:** `ctg deploy` or `ctg upgrade` with CLI 30.0.1.

---

### F-30 · confirmed · major · `ctg invoke` treats the boolean `true` as an identity alias

- **Command:** `ctg invoke governor.cast_vote --network testnet --source karn-ops -- --voter G... --proposal_id 1 --support true`
- **Actual:** refused before sending, `CAATINGA_ADDRESS_ALIAS_UNRESOLVED`: `expected Address (G...), got identity alias "true"`. `--support` is a `bool` in the contract.
- **Cause (from source):** `resolve-method-args.ts` treats every string of 3+ characters in `[A-Za-z0-9_-]` as an identity alias, without looking at the parameter type.
- **Impact:** the call failed in the middle of a governed upgrade, inside a time-limited voting window.
- **Workaround:** `--no-resolve-aliases` (the hint names it, which helped).
- **Not affected:** `--proposal_id 100` went through in both `ctg read` and `ctg invoke`.
- **Suggestion:** resolve aliases only for parameters whose type in the contract spec is `Address`; at least never for `true`/`false`.

### F-31 · confirmed · major · No Caatinga path for a governed upgrade

- **Context:** the upgrade authority is a Governor contract, as in production, so the change goes propose, vote, execute.
- **Actual:** `ctg upgrade` signs with `--source`, which cannot authorize for a contract. There is also no command that only uploads a WASM and returns its hash, which the proposal needs. Used `stellar contract upload`, then `ctg invoke` for `propose`, `cast_vote`, `execute`.
- **Consequence:** `caatinga.artifacts.json` does not record the upgrade: it still shows the WASM hash from the deployment, and `ctg status`/`--expected-hash` have no record of the new one.
- **Suggestion:** `ctg upload` (prints the hash), and a way to record an upgrade done outside `ctg upgrade`.

### F-32 · confirmed · minor · Deploy and post-deploy reads pass on an instance whose governance is deadlocked

- **Observed:** the first governed instance deployed and wired with all checks green, while no proposal could ever be created (a Karn defect, see the runbook). Read-only checks cannot see that.
- **Suggestion:** allow a post-deploy check that simulates a write and expects success.

---

## Template for new entries

```
### F-NN · confirmed · <severity> · <short title>

- **Command:** `ctg ...`
- **Expected:**
- **Actual:** (paste the relevant output; evidence file: docs/evidence/<file>)
- **Impact:** (time lost, workaround used)
- **Suggestion:**
```

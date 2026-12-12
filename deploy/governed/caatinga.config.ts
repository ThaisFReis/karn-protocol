import { defineConfig } from "@caatinga/core";

// Instance A ("governed"): the upgrade authority stored in Valocracy and Treasury is the
// Governor contract, as in production. `ctg upgrade` cannot sign for a contract, so an
// upgrade here is a proposal: propose -> vote -> execute (see docs/runbook.md, section 8).
//
// The Governor of this instance is built with the `short-voting` feature (60 s delay,
// 10 minutes of voting) so the whole cycle fits in a demonstration. That WASM is built
// separately and is NOT the release build:
//
//   cd contracts && stellar contract build --package governor --features short-voting \
//     --out-dir target/governed
//
// Valocracy and Treasury are the normal release builds. Run from this directory:
//   npx ctg deploy --network testnet --source <identity>

// Contract addresses are never written in the repository (scripts/scan-sensitive.sh).
// Unset values fail loudly: the placeholder is read as an unresolvable identity alias.
const assetToken = process.env.KARN_ASSET_TOKEN ?? "UNSET_KARN_ASSET_TOKEN";
// 32-byte ed25519 public key (hex) that signs self-registration. The default is all
// zeros: everything works except functions that verify a backend signature.
const signerHex = process.env.KARN_SIGNER_HEX ?? "0".repeat(64);

const VALOR_IDS = "[0, 1, 10, 11, 20, 21, 22, 60, 61, 70]";
// The Founder badge (valor 1) is 1000 here, not 100, only for this demonstration.
// With 100, mana is below the proposal threshold (100) one second after registration, and no
// badge can be minted while the Treasury has no shares (first deposit minimum 1000), so
// nothing could ever be proposed. Genesis does not go through the Treasury.
const VALOR_RARITIES = "[5, 1000, 50, 50, 20, 30, 40, 10, 15, 75]";
const VALOR_METADATAS =
  '["Member", "Founder", "Lideranca", "Guardian Mentor", "Learning Path", "Advanced Learning", "Expert Learning", "Community", "Active Community", "Governance"]';

export default defineConfig({
  project: "karn-protocol-governed",
  defaultNetwork: "testnet",
  buildRoot: "../../contracts",
  contracts: {
    // No constructor takes an address, so there is no dependsOn: the cycle between
    // valocracy, governor and treasury is resolved by the postDeploy hooks below.
    valocracy: {
      path: "../../contracts/valocracy",
      wasm: "../../contracts/target/wasm32v1-none/release/valocracy.wasm",
    },
    governor: {
      path: "../../contracts/governor",
      wasm: "../../contracts/target/governed/governor.wasm",
    },
    treasury: {
      path: "../../contracts/treasury",
      wasm: "../../contracts/target/wasm32v1-none/release/treasury.wasm",
    },
  },
  networks: {
    testnet: {
      rpcUrl: "https://soroban-testnet.stellar.org",
      networkPassphrase: "Test SDF Network ; September 2015",
    },
  },
  postDeploy: [
    {
      contract: "valocracy",
      method: "initialize",
      args: {
        genesis_members: '["${source.address}"]',
        governor: "${contracts.governor.contractId}",
        treasury: "${contracts.treasury.contractId}",
        member_valor_id: 0,
        valor_ids: VALOR_IDS,
        valor_rarities: VALOR_RARITIES,
        valor_metadatas: VALOR_METADATAS,
        leadership_valor_id: 1,
        signer: signerHex,
      },
    },
    {
      contract: "governor",
      method: "initialize",
      args: { valocracy: "${contracts.valocracy.contractId}" },
    },
    {
      contract: "treasury",
      method: "initialize",
      args: {
        valocracy: "${contracts.valocracy.contractId}",
        governor: "${contracts.governor.contractId}",
        asset_token: assetToken,
      },
    },
  ],
  postDeployRead: [
    { contract: "valocracy", method: "name", kind: "read", args: {}, expect: { matcher: "contains", value: "Valocracy" } },
    { contract: "valocracy", method: "total_supply", kind: "read", args: {}, expect: { matcher: "reachable" } },
    { contract: "governor", method: "valocracy", kind: "read", args: {}, expect: { matcher: "reachable" } },
  ],
});

import { defineConfig } from "@caatinga/core";

// Karn Protocol: three Soroban contracts managed by Caatinga.
// Wiring (initialize calls) is added in a later commit once the doctor is clean.
export default defineConfig({
  project: "karn-protocol",
  defaultNetwork: "testnet",
  buildRoot: "./contracts",
  contracts: {
    valocracy: {
      path: "./contracts/valocracy",
      wasm: "./contracts/target/wasm32v1-none/release/valocracy.wasm",
    },
    governor: {
      path: "./contracts/governor",
      wasm: "./contracts/target/wasm32v1-none/release/governor.wasm",
    },
    treasury: {
      path: "./contracts/treasury",
      wasm: "./contracts/target/wasm32v1-none/release/treasury.wasm",
    },
  },
  networks: {
    testnet: {
      rpcUrl: "https://soroban-testnet.stellar.org",
      networkPassphrase: "Test SDF Network ; September 2015",
    },
  },
});

import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}




















export interface Valor {
  /**
 * Badge name / description
 */
metadata: string;
  /**
 * Full rarity weight (used when badge matches participant's primary domain)
 */
rarity: u64;
  /**
 * Reduced rarity weight for cross-domain badges
 */
secondary_rarity: u64;
  /**
 * Domain identifier (0=none, 1=Tech, 2=Design, 3=Marketing, 4=Legal, 5=Finance)
 */
track_id: u64;
}


export interface UserStats {
  /**
 * Expiry timestamp for activity decay (90 days)
 */
activity_expiry: u64;
  /**
 * Activity-based reputation from recurring contributions
 */
activity_level: u64;
  /**
 * Expiry timestamp for credential decay (180 days, renamed from `expiry`)
 */
credential_expiry: u64;
  /**
 * Credential voting power from formal badges (renamed from `level`)
 */
credential_level: u64;
  /**
 * Non-decaying power (currently unused — set to 0)
 */
permanent_level: u64;
  /**
 * Primary professional domain (track_id: 1=Tech, 2=Design, 3=Marketing, 4=Legal, 5=Finance)
 */
primary_track_id: Option<u64>;
  /**
 * Primary badge ID for on-chain curriculum
 */
primary_valor_id: Option<u64>;
  /**
 * KYC/identity verification flag
 */
verified: boolean;
}


/**
 * Tracks activity credits issued to a participant within a rolling 30-day window.
 */
export interface CreditWindow {
  /**
 * Total credits issued within the current window
 */
credits: u64;
  /**
 * Ledger timestamp when the current window started
 */
period_start: u64;
}

export const ValocracyError = {
  1: {message:"AlreadyInitialized"},
  2: {message:"NotInitialized"},
  3: {message:"NotAuthorized"},
  4: {message:"NonExistentValor"},
  5: {message:"NonExistentToken"},
  6: {message:"NonExistentAccount"},
  7: {message:"TokenSoulbound"},
  8: {message:"AlreadyRegistered"},
  9: {message:"InvalidSignature"},
  10: {message:"NonceUsed"},
  11: {message:"SignatureExpired"},
  12: {message:"InvalidValorId"},
  13: {message:"MintNotAuthorized"},
  14: {message:"BadgeNotMintable"},
  15: {message:"ReentrancyDetected"},
  /**
   * Guardian is not authorized to mint badges in the requested domain (track_id)
   */
  16: {message:"GuardianTrackUnauthorized"},
  /**
   * Activity crediting is globally paused by the circuit breaker
   */
  17: {message:"ActivityCreditPaused"},
  /**
   * Caller is not a registered credit authority for the requested track
   */
  18: {message:"CreditAuthorityUnauthorized"}
}

/**
 * Storage keys for the contract
 */
export type DataKey = {tag: "Initialized", values: void} | {tag: "Governor", values: void} | {tag: "Treasury", values: void} | {tag: "TotalSupply", values: void} | {tag: "MemberValorId", values: void} | {tag: "TokenValorId", values: readonly [u64]} | {tag: "ValorData", values: readonly [u64]} | {tag: "UserStats", values: readonly [string]} | {tag: "TokenOwner", values: readonly [u64]} | {tag: "Signer", values: void} | {tag: "UsedNonce", values: readonly [string, u64]} | {tag: "GuardianTracks", values: readonly [string]} | {tag: "CreditAuthority", values: readonly [string]} | {tag: "CreditWindow", values: readonly [string]} | {tag: "CreditPaused", values: void};

export interface Client {
  /**
   * Construct and simulate a mint transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Mint a new soulbound NFT (RBAC-based).
   */
  mint: ({minter, recipient, valor_id}: {minter: string, recipient: string, valor_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u64>>>

  /**
   * Construct and simulate a name transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  name: (options?: MethodOptions) => Promise<AssembledTransaction<string>>

  /**
   * Construct and simulate a revoke transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Revoke a badge (Governor only).
   */
  revoke: ({token_id}: {token_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a symbol transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  symbol: (options?: MethodOptions) => Promise<AssembledTransaction<string>>

  /**
   * Construct and simulate a upgrade transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Upgrade the contract WASM hash (Governor only).
   */
  upgrade: ({new_wasm_hash}: {new_wasm_hash: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a governor transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  governor: (options?: MethodOptions) => Promise<AssembledTransaction<Option<string>>>

  /**
   * Construct and simulate a level_of transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  level_of: ({account}: {account: string}, options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a owner_of transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  owner_of: ({token_id}: {token_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Option<string>>>

  /**
   * Construct and simulate a treasury transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  treasury: (options?: MethodOptions) => Promise<AssembledTransaction<Option<string>>>

  /**
   * Construct and simulate a expiry_of transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  expiry_of: ({account}: {account: string}, options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a get_votes transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Current voting power (Mana) with decay.
   */
  get_votes: ({account}: {account: string}, options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a rarity_of transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  rarity_of: ({valor_id}: {valor_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a set_valor transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Create or update a Valor type (Governor only).
   */
  set_valor: ({valor_id, rarity, secondary_rarity, track_id, metadata}: {valor_id: u64, rarity: u64, secondary_rarity: u64, track_id: u64, metadata: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a initialize transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Initialize the Valocracy contract.
   */
  initialize: ({genesis_members, governor, treasury, member_valor_id, valor_ids, valor_rarities, valor_metadatas, leadership_valor_id, signer}: {genesis_members: Array<string>, governor: string, treasury: string, member_valor_id: u64, valor_ids: Array<u64>, valor_rarities: Array<u64>, valor_metadatas: Array<string>, leadership_valor_id: u64, signer: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a total_mana transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  total_mana: (options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a is_verified transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  is_verified: ({account}: {account: string}, options?: MethodOptions) => Promise<AssembledTransaction<boolean>>

  /**
   * Construct and simulate a metadata_of transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  metadata_of: ({valor_id}: {valor_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<string>>

  /**
   * Construct and simulate a valor_id_of transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  valor_id_of: ({token_id}: {token_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Option<u64>>>

  /**
   * Construct and simulate a get_votes_at transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Voting power at a specific timestamp (KRN-02 snapshot).
   */
  get_votes_at: ({account, timestamp}: {account: string, timestamp: u64}, options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a pause_credit transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Pause all activity crediting globally (Governor only).
   */
  pause_credit: (options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a set_verified transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Set KYC verification status (Governor only).
   */
  set_verified: ({member, verified}: {member: string, verified: boolean}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a total_supply transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  total_supply: (options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a credit_paused transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  credit_paused: (options?: MethodOptions) => Promise<AssembledTransaction<boolean>>

  /**
   * Construct and simulate a guardian_mint transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Mint a badge via a domain Guardian (replaces signature-based guardian_mint).
   * 
   * The Guardian must be registered on-chain for the badge's track_id via
   * `set_guardian_tracks`. Both parties must authorize (KRN-05).
   */
  guardian_mint: ({guardian, account, valor_id}: {guardian: string, account: string, valor_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u64>>>

  /**
   * Construct and simulate a resume_credit transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Resume activity crediting (Governor only).
   */
  resume_credit: (options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a self_register transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Self-register as a member via backend signature.
   */
  self_register: ({caller, signature, nonce, expiry}: {caller: string, signature: Buffer, nonce: u64, expiry: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u64>>>

  /**
   * Construct and simulate a calculate_mana transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Calculate Mana with three components:
   * Mana = MemberFloor(5)
   * + CredentialBonus  (credential_level decays over 180 days)
   * + ActivityBonus    (activity_level decays over 90 days)
   */
  calculate_mana: ({credential_level, permanent_level, credential_expiry, activity_level, activity_expiry, current_time}: {credential_level: u64, permanent_level: u64, credential_expiry: u64, activity_level: u64, activity_expiry: u64, current_time: u64}, options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a update_primary transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Update a participant's primary domain (Governor only).
   */
  update_primary: ({account, new_track_id, new_valor_id}: {account: string, new_track_id: u64, new_valor_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a vacancy_period transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  vacancy_period: (options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a activity_period transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  activity_period: (options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a credit_activity transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Credit activity reputation to a participant (Mentora / credit authority).
   * 
   * Three protection layers:
   * 1. Authority check: caller must be registered for `track_id`
   * 2. 30-day rolling cap: max 200 credits per participant per window
   * 3. Circuit breaker: `pause_credit` blocks all crediting globally
   */
  credit_activity: ({authority, account, track_id, amount}: {authority: string, account: string, track_id: u64, amount: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a guardian_tracks transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  guardian_tracks: ({guardian}: {guardian: string}, options?: MethodOptions) => Promise<AssembledTransaction<Option<Array<u64>>>>

  /**
   * Construct and simulate a remove_guardian transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Remove all Guardian track authorizations (Governor only).
   */
  remove_guardian: ({guardian}: {guardian: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a update_governor transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Update the governor contract address (Governor only).
   */
  update_governor: ({new_governor}: {new_governor: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a update_treasury transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Update the treasury contract address (Governor only).
   */
  update_treasury: ({new_treasury}: {new_treasury: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a has_voting_power transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  has_voting_power: ({account}: {account: string}, options?: MethodOptions) => Promise<AssembledTransaction<boolean>>

  /**
   * Construct and simulate a activity_level_of transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  activity_level_of: ({account}: {account: string}, options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a track_id_of_valor transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  track_id_of_valor: ({valor_id}: {valor_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a activity_expiry_of transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  activity_expiry_of: ({account}: {account: string}, options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a permanent_level_of transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  permanent_level_of: ({account}: {account: string}, options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a primary_track_id_of transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  primary_track_id_of: ({account}: {account: string}, options?: MethodOptions) => Promise<AssembledTransaction<Option<u64>>>

  /**
   * Construct and simulate a primary_valor_id_of transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  primary_valor_id_of: ({account}: {account: string}, options?: MethodOptions) => Promise<AssembledTransaction<Option<u64>>>

  /**
   * Construct and simulate a secondary_rarity_of transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  secondary_rarity_of: ({valor_id}: {valor_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a set_guardian_tracks transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Register (or replace) the set of domains a Guardian may mint in (Governor only).
   */
  set_guardian_tracks: ({guardian, track_ids}: {guardian: string, track_ids: Array<u64>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a set_credit_authority transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Register (or replace) the domains a credit authority may credit (Governor only).
   */
  set_credit_authority: ({authority, track_ids}: {authority: string, track_ids: Array<u64>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a credit_authority_tracks transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  credit_authority_tracks: ({authority}: {authority: string}, options?: MethodOptions) => Promise<AssembledTransaction<Option<Array<u64>>>>

  /**
   * Construct and simulate a revoke_credit_authority transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Revoke all credit authority for an address (Governor only).
   */
  revoke_credit_authority: ({authority}: {authority: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(null, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAABQAAAAAAAAAAAAAACU1pbnRFdmVudAAAAAAAAAEAAAAKbWludF9ldmVudAAAAAAABAAAAAAAAAACdG8AAAAAABMAAAABAAAAAAAAAAh0b2tlbl9pZAAAAAYAAAABAAAAAAAAAAh2YWxvcl9pZAAAAAYAAAABAAAAAAAAAAVsZXZlbAAAAAAAAAYAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAC1Jldm9rZUV2ZW50AAAAAAEAAAAMcmV2b2tlX2V2ZW50AAAABAAAAAAAAAAFb3duZXIAAAAAAAATAAAAAQAAAAAAAAAIdG9rZW5faWQAAAAGAAAAAQAAAAAAAAAIdmFsb3JfaWQAAAAGAAAAAAAAAAAAAAAJbmV3X2xldmVsAAAAAAAABgAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAEEluaXRpYWxpemVkRXZlbnQAAAABAAAAEWluaXRpYWxpemVkX2V2ZW50AAAAAAAAAQAAAAAAAAANZ2VuZXNpc19jb3VudAAAAAAAAAQAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAEFZhbG9yVXBkYXRlRXZlbnQAAAABAAAAEnZhbG9yX3VwZGF0ZV9ldmVudAAAAAAABQAAAAAAAAAIdmFsb3JfaWQAAAAGAAAAAQAAAAAAAAAGcmFyaXR5AAAAAAAGAAAAAAAAAAAAAAAQc2Vjb25kYXJ5X3Jhcml0eQAAAAYAAAAAAAAAAAAAAAh0cmFja19pZAAAAAYAAAAAAAAAAAAAAAhtZXRhZGF0YQAAABAAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAEUNyZWRpdFN0YXR1c0V2ZW50AAAAAAAAAQAAABNjcmVkaXRfc3RhdHVzX2V2ZW50AAAAAAEAAAAAAAAABnBhdXNlZAAAAAAAAQAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAE0dvdmVybm9yVXBkYXRlRXZlbnQAAAAAAQAAABVnb3Zlcm5vcl91cGRhdGVfZXZlbnQAAAAAAAABAAAAAAAAAAxuZXdfZ292ZXJub3IAAAATAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAAE1ByaW1hcnlVcGRhdGVkRXZlbnQAAAAAAQAAABVwcmltYXJ5X3VwZGF0ZWRfZXZlbnQAAAAAAAADAAAAAAAAAAdhY2NvdW50AAAAABMAAAABAAAAAAAAAAxuZXdfdHJhY2tfaWQAAAAGAAAAAAAAAAAAAAAMbmV3X3ZhbG9yX2lkAAAABgAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAE1RyZWFzdXJ5VXBkYXRlRXZlbnQAAAAAAQAAABV0cmVhc3VyeV91cGRhdGVfZXZlbnQAAAAAAAABAAAAAAAAAAxuZXdfdHJlYXN1cnkAAAATAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAAFEd1YXJkaWFuUmVtb3ZlZEV2ZW50AAAAAQAAABZndWFyZGlhbl9yZW1vdmVkX2V2ZW50AAAAAAABAAAAAAAAAAhndWFyZGlhbgAAABMAAAABAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAFUFjdGl2aXR5Q3JlZGl0ZWRFdmVudAAAAAAAAAEAAAAXYWN0aXZpdHlfY3JlZGl0ZWRfZXZlbnQAAAAABAAAAAAAAAAHYWNjb3VudAAAAAATAAAAAQAAAAAAAAAIdHJhY2tfaWQAAAAGAAAAAQAAAAAAAAAGYW1vdW50AAAAAAAGAAAAAAAAAAAAAAAQZWZmZWN0aXZlX2Ftb3VudAAAAAYAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAFUNvbnRyYWN0VXBncmFkZWRFdmVudAAAAAAAAAEAAAAXY29udHJhY3RfdXBncmFkZWRfZXZlbnQAAAAAAQAAAAAAAAANbmV3X3dhc21faGFzaAAAAAAAA+4AAAAgAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAAFkd1YXJkaWFuVHJhY2tzU2V0RXZlbnQAAAAAAAEAAAAZZ3VhcmRpYW5fdHJhY2tzX3NldF9ldmVudAAAAAAAAAIAAAAAAAAACGd1YXJkaWFuAAAAEwAAAAEAAAAAAAAADXRyYWNrX2lkc19sZW4AAAAAAAAEAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAAF0NyZWRpdEF1dGhvcml0eVNldEV2ZW50AAAAAAEAAAAaY3JlZGl0X2F1dGhvcml0eV9zZXRfZXZlbnQAAAAAAAIAAAAAAAAACWF1dGhvcml0eQAAAAAAABMAAAABAAAAAAAAAA10cmFja19pZHNfbGVuAAAAAAAABAAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAGFZlcmlmaWNhdGlvbkNoYW5nZWRFdmVudAAAAAEAAAAadmVyaWZpY2F0aW9uX2NoYW5nZWRfZXZlbnQAAAAAAAIAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAEAAAAAAAAACHZlcmlmaWVkAAAAAQAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAG0NyZWRpdEF1dGhvcml0eVJldm9rZWRFdmVudAAAAAABAAAAHmNyZWRpdF9hdXRob3JpdHlfcmV2b2tlZF9ldmVudAAAAAAAAQAAAAAAAAAJYXV0aG9yaXR5AAAAAAAAEwAAAAEAAAAC",
        "AAAAAAAAACZNaW50IGEgbmV3IHNvdWxib3VuZCBORlQgKFJCQUMtYmFzZWQpLgAAAAAABG1pbnQAAAADAAAAAAAAAAZtaW50ZXIAAAAAABMAAAAAAAAACXJlY2lwaWVudAAAAAAAABMAAAAAAAAACHZhbG9yX2lkAAAABgAAAAEAAAPpAAAABgAAB9AAAAAOVmFsb2NyYWN5RXJyb3IAAA==",
        "AAAAAAAAAAAAAAAEbmFtZQAAAAAAAAABAAAAEA==",
        "AAAAAAAAAB9SZXZva2UgYSBiYWRnZSAoR292ZXJub3Igb25seSkuAAAAAAZyZXZva2UAAAAAAAEAAAAAAAAACHRva2VuX2lkAAAABgAAAAEAAAPpAAAAAgAAB9AAAAAOVmFsb2NyYWN5RXJyb3IAAA==",
        "AAAAAAAAAAAAAAAGc3ltYm9sAAAAAAAAAAAAAQAAABA=",
        "AAAAAAAAAC9VcGdyYWRlIHRoZSBjb250cmFjdCBXQVNNIGhhc2ggKEdvdmVybm9yIG9ubHkpLgAAAAAHdXBncmFkZQAAAAABAAAAAAAAAA1uZXdfd2FzbV9oYXNoAAAAAAAD7gAAACAAAAABAAAD6QAAAAIAAAfQAAAADlZhbG9jcmFjeUVycm9yAAA=",
        "AAAAAAAAAAAAAAAIZ292ZXJub3IAAAAAAAAAAQAAA+gAAAAT",
        "AAAAAAAAAAAAAAAIbGV2ZWxfb2YAAAABAAAAAAAAAAdhY2NvdW50AAAAABMAAAABAAAABg==",
        "AAAAAAAAAAAAAAAIb3duZXJfb2YAAAABAAAAAAAAAAh0b2tlbl9pZAAAAAYAAAABAAAD6AAAABM=",
        "AAAAAAAAAAAAAAAIdHJlYXN1cnkAAAAAAAAAAQAAA+gAAAAT",
        "AAAAAAAAAAAAAAAJZXhwaXJ5X29mAAAAAAAAAQAAAAAAAAAHYWNjb3VudAAAAAATAAAAAQAAAAY=",
        "AAAAAAAAACdDdXJyZW50IHZvdGluZyBwb3dlciAoTWFuYSkgd2l0aCBkZWNheS4AAAAACWdldF92b3RlcwAAAAAAAAEAAAAAAAAAB2FjY291bnQAAAAAEwAAAAEAAAAG",
        "AAAAAAAAAAAAAAAJcmFyaXR5X29mAAAAAAAAAQAAAAAAAAAIdmFsb3JfaWQAAAAGAAAAAQAAAAY=",
        "AAAAAAAAAC5DcmVhdGUgb3IgdXBkYXRlIGEgVmFsb3IgdHlwZSAoR292ZXJub3Igb25seSkuAAAAAAAJc2V0X3ZhbG9yAAAAAAAABQAAAAAAAAAIdmFsb3JfaWQAAAAGAAAAAAAAAAZyYXJpdHkAAAAAAAYAAAAAAAAAEHNlY29uZGFyeV9yYXJpdHkAAAAGAAAAAAAAAAh0cmFja19pZAAAAAYAAAAAAAAACG1ldGFkYXRhAAAAEAAAAAEAAAPpAAAAAgAAB9AAAAAOVmFsb2NyYWN5RXJyb3IAAA==",
        "AAAAAAAAACJJbml0aWFsaXplIHRoZSBWYWxvY3JhY3kgY29udHJhY3QuAAAAAAAKaW5pdGlhbGl6ZQAAAAAACQAAAAAAAAAPZ2VuZXNpc19tZW1iZXJzAAAAA+oAAAATAAAAAAAAAAhnb3Zlcm5vcgAAABMAAAAAAAAACHRyZWFzdXJ5AAAAEwAAAAAAAAAPbWVtYmVyX3ZhbG9yX2lkAAAAAAYAAAAAAAAACXZhbG9yX2lkcwAAAAAAA+oAAAAGAAAAAAAAAA52YWxvcl9yYXJpdGllcwAAAAAD6gAAAAYAAAAAAAAAD3ZhbG9yX21ldGFkYXRhcwAAAAPqAAAAEAAAAAAAAAATbGVhZGVyc2hpcF92YWxvcl9pZAAAAAAGAAAAAAAAAAZzaWduZXIAAAAAA+4AAAAgAAAAAQAAA+kAAAACAAAH0AAAAA5WYWxvY3JhY3lFcnJvcgAA",
        "AAAAAAAAAAAAAAAKdG90YWxfbWFuYQAAAAAAAAAAAAEAAAAG",
        "AAAAAAAAAAAAAAALaXNfdmVyaWZpZWQAAAAAAQAAAAAAAAAHYWNjb3VudAAAAAATAAAAAQAAAAE=",
        "AAAAAAAAAAAAAAALbWV0YWRhdGFfb2YAAAAAAQAAAAAAAAAIdmFsb3JfaWQAAAAGAAAAAQAAABA=",
        "AAAAAAAAAAAAAAALdmFsb3JfaWRfb2YAAAAAAQAAAAAAAAAIdG9rZW5faWQAAAAGAAAAAQAAA+gAAAAG",
        "AAAAAAAAADdWb3RpbmcgcG93ZXIgYXQgYSBzcGVjaWZpYyB0aW1lc3RhbXAgKEtSTi0wMiBzbmFwc2hvdCkuAAAAAAxnZXRfdm90ZXNfYXQAAAACAAAAAAAAAAdhY2NvdW50AAAAABMAAAAAAAAACXRpbWVzdGFtcAAAAAAAAAYAAAABAAAABg==",
        "AAAAAAAAADZQYXVzZSBhbGwgYWN0aXZpdHkgY3JlZGl0aW5nIGdsb2JhbGx5IChHb3Zlcm5vciBvbmx5KS4AAAAAAAxwYXVzZV9jcmVkaXQAAAAAAAAAAQAAA+kAAAACAAAH0AAAAA5WYWxvY3JhY3lFcnJvcgAA",
        "AAAAAAAAACxTZXQgS1lDIHZlcmlmaWNhdGlvbiBzdGF0dXMgKEdvdmVybm9yIG9ubHkpLgAAAAxzZXRfdmVyaWZpZWQAAAACAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAAAAAACHZlcmlmaWVkAAAAAQAAAAEAAAPpAAAAAgAAB9AAAAAOVmFsb2NyYWN5RXJyb3IAAA==",
        "AAAAAAAAAAAAAAAMdG90YWxfc3VwcGx5AAAAAAAAAAEAAAAG",
        "AAAAAAAAAAAAAAANY3JlZGl0X3BhdXNlZAAAAAAAAAAAAAABAAAAAQ==",
        "AAAAAAAAANBNaW50IGEgYmFkZ2UgdmlhIGEgZG9tYWluIEd1YXJkaWFuIChyZXBsYWNlcyBzaWduYXR1cmUtYmFzZWQgZ3VhcmRpYW5fbWludCkuCgpUaGUgR3VhcmRpYW4gbXVzdCBiZSByZWdpc3RlcmVkIG9uLWNoYWluIGZvciB0aGUgYmFkZ2UncyB0cmFja19pZCB2aWEKYHNldF9ndWFyZGlhbl90cmFja3NgLiBCb3RoIHBhcnRpZXMgbXVzdCBhdXRob3JpemUgKEtSTi0wNSkuAAAADWd1YXJkaWFuX21pbnQAAAAAAAADAAAAAAAAAAhndWFyZGlhbgAAABMAAAAAAAAAB2FjY291bnQAAAAAEwAAAAAAAAAIdmFsb3JfaWQAAAAGAAAAAQAAA+kAAAAGAAAH0AAAAA5WYWxvY3JhY3lFcnJvcgAA",
        "AAAAAAAAACpSZXN1bWUgYWN0aXZpdHkgY3JlZGl0aW5nIChHb3Zlcm5vciBvbmx5KS4AAAAAAA1yZXN1bWVfY3JlZGl0AAAAAAAAAAAAAAEAAAPpAAAAAgAAB9AAAAAOVmFsb2NyYWN5RXJyb3IAAA==",
        "AAAAAAAAADBTZWxmLXJlZ2lzdGVyIGFzIGEgbWVtYmVyIHZpYSBiYWNrZW5kIHNpZ25hdHVyZS4AAAANc2VsZl9yZWdpc3RlcgAAAAAAAAQAAAAAAAAABmNhbGxlcgAAAAAAEwAAAAAAAAAJc2lnbmF0dXJlAAAAAAAD7gAAAEAAAAAAAAAABW5vbmNlAAAAAAAABgAAAAAAAAAGZXhwaXJ5AAAAAAAGAAAAAQAAA+kAAAAGAAAH0AAAAA5WYWxvY3JhY3lFcnJvcgAA",
        "AAAAAAAAAK5DYWxjdWxhdGUgTWFuYSB3aXRoIHRocmVlIGNvbXBvbmVudHM6Ck1hbmEgPSBNZW1iZXJGbG9vcig1KQorIENyZWRlbnRpYWxCb251cyAgKGNyZWRlbnRpYWxfbGV2ZWwgZGVjYXlzIG92ZXIgMTgwIGRheXMpCisgQWN0aXZpdHlCb251cyAgICAoYWN0aXZpdHlfbGV2ZWwgZGVjYXlzIG92ZXIgOTAgZGF5cykAAAAAAA5jYWxjdWxhdGVfbWFuYQAAAAAABgAAAAAAAAAQY3JlZGVudGlhbF9sZXZlbAAAAAYAAAAAAAAAD3Blcm1hbmVudF9sZXZlbAAAAAAGAAAAAAAAABFjcmVkZW50aWFsX2V4cGlyeQAAAAAAAAYAAAAAAAAADmFjdGl2aXR5X2xldmVsAAAAAAAGAAAAAAAAAA9hY3Rpdml0eV9leHBpcnkAAAAABgAAAAAAAAAMY3VycmVudF90aW1lAAAABgAAAAEAAAAG",
        "AAAAAAAAADZVcGRhdGUgYSBwYXJ0aWNpcGFudCdzIHByaW1hcnkgZG9tYWluIChHb3Zlcm5vciBvbmx5KS4AAAAAAA51cGRhdGVfcHJpbWFyeQAAAAAAAwAAAAAAAAAHYWNjb3VudAAAAAATAAAAAAAAAAxuZXdfdHJhY2tfaWQAAAAGAAAAAAAAAAxuZXdfdmFsb3JfaWQAAAAGAAAAAQAAA+kAAAACAAAH0AAAAA5WYWxvY3JhY3lFcnJvcgAA",
        "AAAAAAAAAAAAAAAOdmFjYW5jeV9wZXJpb2QAAAAAAAAAAAABAAAABg==",
        "AAAAAAAAAAAAAAAPYWN0aXZpdHlfcGVyaW9kAAAAAAAAAAABAAAABg==",
        "AAAAAAAAASNDcmVkaXQgYWN0aXZpdHkgcmVwdXRhdGlvbiB0byBhIHBhcnRpY2lwYW50IChNZW50b3JhIC8gY3JlZGl0IGF1dGhvcml0eSkuCgpUaHJlZSBwcm90ZWN0aW9uIGxheWVyczoKMS4gQXV0aG9yaXR5IGNoZWNrOiBjYWxsZXIgbXVzdCBiZSByZWdpc3RlcmVkIGZvciBgdHJhY2tfaWRgCjIuIDMwLWRheSByb2xsaW5nIGNhcDogbWF4IDIwMCBjcmVkaXRzIHBlciBwYXJ0aWNpcGFudCBwZXIgd2luZG93CjMuIENpcmN1aXQgYnJlYWtlcjogYHBhdXNlX2NyZWRpdGAgYmxvY2tzIGFsbCBjcmVkaXRpbmcgZ2xvYmFsbHkAAAAAD2NyZWRpdF9hY3Rpdml0eQAAAAAEAAAAAAAAAAlhdXRob3JpdHkAAAAAAAATAAAAAAAAAAdhY2NvdW50AAAAABMAAAAAAAAACHRyYWNrX2lkAAAABgAAAAAAAAAGYW1vdW50AAAAAAAGAAAAAQAAA+kAAAACAAAH0AAAAA5WYWxvY3JhY3lFcnJvcgAA",
        "AAAAAAAAAAAAAAAPZ3VhcmRpYW5fdHJhY2tzAAAAAAEAAAAAAAAACGd1YXJkaWFuAAAAEwAAAAEAAAPoAAAD6gAAAAY=",
        "AAAAAAAAADlSZW1vdmUgYWxsIEd1YXJkaWFuIHRyYWNrIGF1dGhvcml6YXRpb25zIChHb3Zlcm5vciBvbmx5KS4AAAAAAAAPcmVtb3ZlX2d1YXJkaWFuAAAAAAEAAAAAAAAACGd1YXJkaWFuAAAAEwAAAAEAAAPpAAAAAgAAB9AAAAAOVmFsb2NyYWN5RXJyb3IAAA==",
        "AAAAAAAAADVVcGRhdGUgdGhlIGdvdmVybm9yIGNvbnRyYWN0IGFkZHJlc3MgKEdvdmVybm9yIG9ubHkpLgAAAAAAAA91cGRhdGVfZ292ZXJub3IAAAAAAQAAAAAAAAAMbmV3X2dvdmVybm9yAAAAEwAAAAEAAAPpAAAAAgAAB9AAAAAOVmFsb2NyYWN5RXJyb3IAAA==",
        "AAAAAAAAADVVcGRhdGUgdGhlIHRyZWFzdXJ5IGNvbnRyYWN0IGFkZHJlc3MgKEdvdmVybm9yIG9ubHkpLgAAAAAAAA91cGRhdGVfdHJlYXN1cnkAAAAAAQAAAAAAAAAMbmV3X3RyZWFzdXJ5AAAAEwAAAAEAAAPpAAAAAgAAB9AAAAAOVmFsb2NyYWN5RXJyb3IAAA==",
        "AAAAAAAAAAAAAAAQaGFzX3ZvdGluZ19wb3dlcgAAAAEAAAAAAAAAB2FjY291bnQAAAAAEwAAAAEAAAAB",
        "AAAAAAAAAAAAAAARYWN0aXZpdHlfbGV2ZWxfb2YAAAAAAAABAAAAAAAAAAdhY2NvdW50AAAAABMAAAABAAAABg==",
        "AAAAAAAAAAAAAAARdHJhY2tfaWRfb2ZfdmFsb3IAAAAAAAABAAAAAAAAAAh2YWxvcl9pZAAAAAYAAAABAAAABg==",
        "AAAAAAAAAAAAAAASYWN0aXZpdHlfZXhwaXJ5X29mAAAAAAABAAAAAAAAAAdhY2NvdW50AAAAABMAAAABAAAABg==",
        "AAAAAAAAAAAAAAAScGVybWFuZW50X2xldmVsX29mAAAAAAABAAAAAAAAAAdhY2NvdW50AAAAABMAAAABAAAABg==",
        "AAAAAAAAAAAAAAATcHJpbWFyeV90cmFja19pZF9vZgAAAAABAAAAAAAAAAdhY2NvdW50AAAAABMAAAABAAAD6AAAAAY=",
        "AAAAAAAAAAAAAAATcHJpbWFyeV92YWxvcl9pZF9vZgAAAAABAAAAAAAAAAdhY2NvdW50AAAAABMAAAABAAAD6AAAAAY=",
        "AAAAAAAAAAAAAAATc2Vjb25kYXJ5X3Jhcml0eV9vZgAAAAABAAAAAAAAAAh2YWxvcl9pZAAAAAYAAAABAAAABg==",
        "AAAAAAAAAFBSZWdpc3RlciAob3IgcmVwbGFjZSkgdGhlIHNldCBvZiBkb21haW5zIGEgR3VhcmRpYW4gbWF5IG1pbnQgaW4gKEdvdmVybm9yIG9ubHkpLgAAABNzZXRfZ3VhcmRpYW5fdHJhY2tzAAAAAAIAAAAAAAAACGd1YXJkaWFuAAAAEwAAAAAAAAAJdHJhY2tfaWRzAAAAAAAD6gAAAAYAAAABAAAD6QAAAAIAAAfQAAAADlZhbG9jcmFjeUVycm9yAAA=",
        "AAAAAAAAAFBSZWdpc3RlciAob3IgcmVwbGFjZSkgdGhlIGRvbWFpbnMgYSBjcmVkaXQgYXV0aG9yaXR5IG1heSBjcmVkaXQgKEdvdmVybm9yIG9ubHkpLgAAABRzZXRfY3JlZGl0X2F1dGhvcml0eQAAAAIAAAAAAAAACWF1dGhvcml0eQAAAAAAABMAAAAAAAAACXRyYWNrX2lkcwAAAAAAA+oAAAAGAAAAAQAAA+kAAAACAAAH0AAAAA5WYWxvY3JhY3lFcnJvcgAA",
        "AAAAAAAAAAAAAAAXY3JlZGl0X2F1dGhvcml0eV90cmFja3MAAAAAAQAAAAAAAAAJYXV0aG9yaXR5AAAAAAAAEwAAAAEAAAPoAAAD6gAAAAY=",
        "AAAAAAAAADtSZXZva2UgYWxsIGNyZWRpdCBhdXRob3JpdHkgZm9yIGFuIGFkZHJlc3MgKEdvdmVybm9yIG9ubHkpLgAAAAAXcmV2b2tlX2NyZWRpdF9hdXRob3JpdHkAAAAAAQAAAAAAAAAJYXV0aG9yaXR5AAAAAAAAEwAAAAEAAAPpAAAAAgAAB9AAAAAOVmFsb2NyYWN5RXJyb3IAAA==",
        "AAAAAQAAAAAAAAAAAAAABVZhbG9yAAAAAAAABAAAABhCYWRnZSBuYW1lIC8gZGVzY3JpcHRpb24AAAAIbWV0YWRhdGEAAAAQAAAASUZ1bGwgcmFyaXR5IHdlaWdodCAodXNlZCB3aGVuIGJhZGdlIG1hdGNoZXMgcGFydGljaXBhbnQncyBwcmltYXJ5IGRvbWFpbikAAAAAAAAGcmFyaXR5AAAAAAAGAAAALVJlZHVjZWQgcmFyaXR5IHdlaWdodCBmb3IgY3Jvc3MtZG9tYWluIGJhZGdlcwAAAAAAABBzZWNvbmRhcnlfcmFyaXR5AAAABgAAAE1Eb21haW4gaWRlbnRpZmllciAoMD1ub25lLCAxPVRlY2gsIDI9RGVzaWduLCAzPU1hcmtldGluZywgND1MZWdhbCwgNT1GaW5hbmNlKQAAAAAAAAh0cmFja19pZAAAAAY=",
        "AAAAAQAAAAAAAAAAAAAACVVzZXJTdGF0cwAAAAAAAAgAAAAtRXhwaXJ5IHRpbWVzdGFtcCBmb3IgYWN0aXZpdHkgZGVjYXkgKDkwIGRheXMpAAAAAAAAD2FjdGl2aXR5X2V4cGlyeQAAAAAGAAAANkFjdGl2aXR5LWJhc2VkIHJlcHV0YXRpb24gZnJvbSByZWN1cnJpbmcgY29udHJpYnV0aW9ucwAAAAAADmFjdGl2aXR5X2xldmVsAAAAAAAGAAAAR0V4cGlyeSB0aW1lc3RhbXAgZm9yIGNyZWRlbnRpYWwgZGVjYXkgKDE4MCBkYXlzLCByZW5hbWVkIGZyb20gYGV4cGlyeWApAAAAABFjcmVkZW50aWFsX2V4cGlyeQAAAAAAAAYAAABBQ3JlZGVudGlhbCB2b3RpbmcgcG93ZXIgZnJvbSBmb3JtYWwgYmFkZ2VzIChyZW5hbWVkIGZyb20gYGxldmVsYCkAAAAAAAAQY3JlZGVudGlhbF9sZXZlbAAAAAYAAAAyTm9uLWRlY2F5aW5nIHBvd2VyIChjdXJyZW50bHkgdW51c2VkIOKAlCBzZXQgdG8gMCkAAAAAAA9wZXJtYW5lbnRfbGV2ZWwAAAAABgAAAFlQcmltYXJ5IHByb2Zlc3Npb25hbCBkb21haW4gKHRyYWNrX2lkOiAxPVRlY2gsIDI9RGVzaWduLCAzPU1hcmtldGluZywgND1MZWdhbCwgNT1GaW5hbmNlKQAAAAAAABBwcmltYXJ5X3RyYWNrX2lkAAAD6AAAAAYAAAAoUHJpbWFyeSBiYWRnZSBJRCBmb3Igb24tY2hhaW4gY3VycmljdWx1bQAAABBwcmltYXJ5X3ZhbG9yX2lkAAAD6AAAAAYAAAAeS1lDL2lkZW50aXR5IHZlcmlmaWNhdGlvbiBmbGFnAAAAAAAIdmVyaWZpZWQAAAAB",
        "AAAAAQAAAE9UcmFja3MgYWN0aXZpdHkgY3JlZGl0cyBpc3N1ZWQgdG8gYSBwYXJ0aWNpcGFudCB3aXRoaW4gYSByb2xsaW5nIDMwLWRheSB3aW5kb3cuAAAAAAAAAAAMQ3JlZGl0V2luZG93AAAAAgAAAC5Ub3RhbCBjcmVkaXRzIGlzc3VlZCB3aXRoaW4gdGhlIGN1cnJlbnQgd2luZG93AAAAAAAHY3JlZGl0cwAAAAAGAAAAMExlZGdlciB0aW1lc3RhbXAgd2hlbiB0aGUgY3VycmVudCB3aW5kb3cgc3RhcnRlZAAAAAxwZXJpb2Rfc3RhcnQAAAAG",
        "AAAABAAAAAAAAAAAAAAADlZhbG9jcmFjeUVycm9yAAAAAAASAAAAAAAAABJBbHJlYWR5SW5pdGlhbGl6ZWQAAAAAAAEAAAAAAAAADk5vdEluaXRpYWxpemVkAAAAAAACAAAAAAAAAA1Ob3RBdXRob3JpemVkAAAAAAAAAwAAAAAAAAAQTm9uRXhpc3RlbnRWYWxvcgAAAAQAAAAAAAAAEE5vbkV4aXN0ZW50VG9rZW4AAAAFAAAAAAAAABJOb25FeGlzdGVudEFjY291bnQAAAAAAAYAAAAAAAAADlRva2VuU291bGJvdW5kAAAAAAAHAAAAAAAAABFBbHJlYWR5UmVnaXN0ZXJlZAAAAAAAAAgAAAAAAAAAEEludmFsaWRTaWduYXR1cmUAAAAJAAAAAAAAAAlOb25jZVVzZWQAAAAAAAAKAAAAAAAAABBTaWduYXR1cmVFeHBpcmVkAAAACwAAAAAAAAAOSW52YWxpZFZhbG9ySWQAAAAAAAwAAAAAAAAAEU1pbnROb3RBdXRob3JpemVkAAAAAAAADQAAAAAAAAAQQmFkZ2VOb3RNaW50YWJsZQAAAA4AAAAAAAAAElJlZW50cmFuY3lEZXRlY3RlZAAAAAAADwAAAExHdWFyZGlhbiBpcyBub3QgYXV0aG9yaXplZCB0byBtaW50IGJhZGdlcyBpbiB0aGUgcmVxdWVzdGVkIGRvbWFpbiAodHJhY2tfaWQpAAAAGUd1YXJkaWFuVHJhY2tVbmF1dGhvcml6ZWQAAAAAAAAQAAAAPEFjdGl2aXR5IGNyZWRpdGluZyBpcyBnbG9iYWxseSBwYXVzZWQgYnkgdGhlIGNpcmN1aXQgYnJlYWtlcgAAABRBY3Rpdml0eUNyZWRpdFBhdXNlZAAAABEAAABDQ2FsbGVyIGlzIG5vdCBhIHJlZ2lzdGVyZWQgY3JlZGl0IGF1dGhvcml0eSBmb3IgdGhlIHJlcXVlc3RlZCB0cmFjawAAAAAbQ3JlZGl0QXV0aG9yaXR5VW5hdXRob3JpemVkAAAAABI=",
        "AAAAAgAAAB1TdG9yYWdlIGtleXMgZm9yIHRoZSBjb250cmFjdAAAAAAAAAAAAAAHRGF0YUtleQAAAAAPAAAAAAAAABtDb250cmFjdCBpbml0aWFsaXplZCBzdGF0dXMAAAAAC0luaXRpYWxpemVkAAAAAAAAAAAQR292ZXJub3IgYWRkcmVzcwAAAAhHb3Zlcm5vcgAAAAAAAAAQVHJlYXN1cnkgYWRkcmVzcwAAAAhUcmVhc3VyeQAAAAAAAAAMVG90YWwgc3VwcGx5AAAAC1RvdGFsU3VwcGx5AAAAAAAAAAAVTWVtYmVyIGJhZGdlIFZhbG9yIElEAAAAAAAADU1lbWJlclZhbG9ySWQAAAAAAAABAAAAHFRva2VuIElEIHRvIFZhbG9yIElEIG1hcHBpbmcAAAAMVG9rZW5WYWxvcklkAAAAAQAAAAYAAAABAAAAHlZhbG9yIElEIHRvIFZhbG9yIGRhdGEgbWFwcGluZwAAAAAACVZhbG9yRGF0YQAAAAAAAAEAAAAGAAAAAQAAABxBY2NvdW50IHRvIFVzZXJTdGF0cyBtYXBwaW5nAAAACVVzZXJTdGF0cwAAAAAAAAEAAAATAAAAAQAAACFUb2tlbiBJRCB0byBvd25lciBhZGRyZXNzIG1hcHBpbmcAAAAAAAAKVG9rZW5Pd25lcgAAAAAAAQAAAAYAAAAAAAAAAAAAAAZTaWduZXIAAAAAAAEAAAAAAAAACVVzZWROb25jZQAAAAAAAAIAAAATAAAABgAAAAEAAAAxR3VhcmRpYW4gYWRkcmVzcyDihpIgYWxsb3dlZCB0cmFja19pZHMgKFZlYzx1NjQ+KQAAAAAAAA5HdWFyZGlhblRyYWNrcwAAAAAAAQAAABMAAAABAAAAOUNyZWRpdCBhdXRob3JpdHkgYWRkcmVzcyDihpIgYWxsb3dlZCB0cmFja19pZHMgKFZlYzx1NjQ+KQAAAAAAAA9DcmVkaXRBdXRob3JpdHkAAAAAAQAAABMAAAABAAAANkFjY291bnQg4oaSIENyZWRpdFdpbmRvdyAoMzAtZGF5IHJvbGxpbmcgY2FwIHRyYWNraW5nKQAAAAAADENyZWRpdFdpbmRvdwAAAAEAAAATAAAAAAAAAD1HbG9iYWwgY2lyY3VpdCBicmVha2VyOiB3aGVuIHRydWUsIGNyZWRpdF9hY3Rpdml0eSBpcyBibG9ja2VkAAAAAAAADENyZWRpdFBhdXNlZA==" ]),
      options
    )
  }
  public readonly fromJSON = {
    mint: this.txFromJSON<Result<u64>>,
        name: this.txFromJSON<string>,
        revoke: this.txFromJSON<Result<void>>,
        symbol: this.txFromJSON<string>,
        upgrade: this.txFromJSON<Result<void>>,
        governor: this.txFromJSON<Option<string>>,
        level_of: this.txFromJSON<u64>,
        owner_of: this.txFromJSON<Option<string>>,
        treasury: this.txFromJSON<Option<string>>,
        expiry_of: this.txFromJSON<u64>,
        get_votes: this.txFromJSON<u64>,
        rarity_of: this.txFromJSON<u64>,
        set_valor: this.txFromJSON<Result<void>>,
        initialize: this.txFromJSON<Result<void>>,
        total_mana: this.txFromJSON<u64>,
        is_verified: this.txFromJSON<boolean>,
        metadata_of: this.txFromJSON<string>,
        valor_id_of: this.txFromJSON<Option<u64>>,
        get_votes_at: this.txFromJSON<u64>,
        pause_credit: this.txFromJSON<Result<void>>,
        set_verified: this.txFromJSON<Result<void>>,
        total_supply: this.txFromJSON<u64>,
        credit_paused: this.txFromJSON<boolean>,
        guardian_mint: this.txFromJSON<Result<u64>>,
        resume_credit: this.txFromJSON<Result<void>>,
        self_register: this.txFromJSON<Result<u64>>,
        calculate_mana: this.txFromJSON<u64>,
        update_primary: this.txFromJSON<Result<void>>,
        vacancy_period: this.txFromJSON<u64>,
        activity_period: this.txFromJSON<u64>,
        credit_activity: this.txFromJSON<Result<void>>,
        guardian_tracks: this.txFromJSON<Option<Array<u64>>>,
        remove_guardian: this.txFromJSON<Result<void>>,
        update_governor: this.txFromJSON<Result<void>>,
        update_treasury: this.txFromJSON<Result<void>>,
        has_voting_power: this.txFromJSON<boolean>,
        activity_level_of: this.txFromJSON<u64>,
        track_id_of_valor: this.txFromJSON<u64>,
        activity_expiry_of: this.txFromJSON<u64>,
        permanent_level_of: this.txFromJSON<u64>,
        primary_track_id_of: this.txFromJSON<Option<u64>>,
        primary_valor_id_of: this.txFromJSON<Option<u64>>,
        secondary_rarity_of: this.txFromJSON<u64>,
        set_guardian_tracks: this.txFromJSON<Result<void>>,
        set_credit_authority: this.txFromJSON<Result<void>>,
        credit_authority_tracks: this.txFromJSON<Option<Array<u64>>>,
        revoke_credit_authority: this.txFromJSON<Result<void>>
  }
}
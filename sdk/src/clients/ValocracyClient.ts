import { Client as GeneratedValocracyClient } from '../generated/valocracy/src/index.js';
import type { AssembledTransaction, Result } from '@stellar/stellar-sdk/contract';
import type { u64 } from '@stellar/stellar-sdk/contract';
import { calculateMana } from '../utils/decay.js';

/**
 * v2 UserStats — matches the on-chain struct after the v2 upgrade.
 *
 * NOTE: The generated client (generated/valocracy/src/index.ts) must be
 * regenerated from the new contract WASM via:
 *   soroban contract bindings typescript \
 *     --wasm contracts/target/wasm32-unknown-unknown/release/valocracy.wasm \
 *     --output sdk/src/generated/valocracy
 */
export interface UserStatsV2 {
  credential_level: bigint;
  permanent_level: bigint;
  credential_expiry: bigint;
  verified: boolean;
  primary_track_id: bigint | null;
  primary_valor_id: bigint | null;
  activity_level: bigint;
  activity_expiry: bigint;
}

/**
 * v2 Valor type — matches the on-chain struct after the v2 upgrade.
 */
export interface ValorV2 {
  rarity: bigint;
  secondary_rarity: bigint;
  metadata: string;
  track_id: bigint;
}

export class ValocracyClient {
  private client: GeneratedValocracyClient;

  constructor(
    public readonly networkPassphrase: string,
    public readonly rpcUrl: string,
    public readonly contractId: string
  ) {
    this.client = new GeneratedValocracyClient({
      networkPassphrase,
      rpcUrl,
      contractId,
    });
  }

  // ── Queries ───────────────────────────────────────────────────────────────

  /** Returns credential_level (raw, no decay applied) */
  async getLevel(address: string): Promise<number> {
    const tx = await this.client.level_of({ account: address });
    return Number(tx.result);
  }

  /** Returns activity_level (raw, no decay applied) */
  async getActivityLevel(address: string): Promise<number> {
    const tx = await (this.client as any).activity_level_of({ account: address });
    return Number(tx.result);
  }

  /** Returns current Mana (voting power with full decay applied) */
  async getMana(address: string): Promise<number> {
    const tx = await this.client.get_votes({ account: address });
    return Number(tx.result);
  }

  /** Returns Mana at a historical timestamp (KRN-02 snapshot voting) */
  async getManaAt(address: string, timestamp: bigint): Promise<number> {
    const tx = await this.client.get_votes_at({ account: address, timestamp });
    return Number(tx.result);
  }

  /**
   * Calculate Mana client-side using the v2 three-component formula.
   * Useful for previewing before the next ledger update.
   */
  calculateManaLocally(
    credentialLevel: number,
    permanentLevel: number,
    credentialExpiry: number,
    activityLevel: number,
    activityExpiry: number,
    currentTimestamp: number
  ): number {
    return calculateMana(credentialLevel, permanentLevel, credentialExpiry, activityLevel, activityExpiry, currentTimestamp);
  }

  async getPrimaryTrackId(address: string): Promise<bigint | null> {
    const tx = await (this.client as any).primary_track_id_of({ account: address });
    return tx.result ?? null;
  }

  async getPrimaryValorId(address: string): Promise<bigint | null> {
    const tx = await (this.client as any).primary_valor_id_of({ account: address });
    return tx.result ?? null;
  }

  async getGuardianTracks(guardian: string): Promise<bigint[] | null> {
    const tx = await (this.client as any).guardian_tracks({ guardian });
    return tx.result ?? null;
  }

  async getCreditAuthorityTracks(authority: string): Promise<bigint[] | null> {
    const tx = await (this.client as any).credit_authority_tracks({ authority });
    return tx.result ?? null;
  }

  async isCreditPaused(): Promise<boolean> {
    const tx = await (this.client as any).credit_paused();
    return tx.result as boolean;
  }

  // ── Write operations ──────────────────────────────────────────────────────

  /** Self-register as a member via backend signature */
  async selfRegister(
    caller: string,
    signature: Buffer,
    nonce: bigint,
    expiry: bigint
  ): Promise<AssembledTransaction<Result<u64>>> {
    return await this.client.self_register({
      caller,
      signature,
      nonce,
      expiry,
    });
  }

  /**
   * Mint a badge via a domain-scoped Guardian (v2).
   * Both guardian and account must sign the transaction.
   */
  async guardianMint(
    guardian: string,
    account: string,
    valorId: bigint
  ): Promise<AssembledTransaction<Result<u64>>> {
    return await (this.client as any).guardian_mint({
      guardian,
      account,
      valor_id: valorId,
    });
  }

  /**
   * Credit activity reputation to a participant.
   * Caller must be a registered credit authority for the given track_id.
   */
  async creditActivity(
    authority: string,
    account: string,
    trackId: bigint,
    amount: bigint
  ): Promise<AssembledTransaction<Result<void>>> {
    return await (this.client as any).credit_activity({
      authority,
      account,
      track_id: trackId,
      amount,
    });
  }

  // ── Governance-only operations ────────────────────────────────────────────

  /**
   * Create or update a valor badge type (Governor only).
   * v2: includes secondary_rarity and track_id.
   */
  async setValor(
    valorId: bigint,
    rarity: bigint,
    secondaryRarity: bigint,
    trackId: bigint,
    metadata: string
  ): Promise<AssembledTransaction<Result<void>>> {
    return await (this.client as any).set_valor({
      valor_id: valorId,
      rarity,
      secondary_rarity: secondaryRarity,
      track_id: trackId,
      metadata,
    });
  }

  /** Update a participant's primary domain (Governor only) */
  async updatePrimary(
    account: string,
    newTrackId: bigint,
    newValorId: bigint
  ): Promise<AssembledTransaction<Result<void>>> {
    return await (this.client as any).update_primary({
      account,
      new_track_id: newTrackId,
      new_valor_id: newValorId,
    });
  }

  /** Register or replace a Guardian's authorized domains (Governor only) */
  async setGuardianTracks(
    guardian: string,
    trackIds: bigint[]
  ): Promise<AssembledTransaction<Result<void>>> {
    return await (this.client as any).set_guardian_tracks({
      guardian,
      track_ids: trackIds,
    });
  }

  /** Remove all Guardian track authorizations (Governor only) */
  async removeGuardian(guardian: string): Promise<AssembledTransaction<Result<void>>> {
    return await (this.client as any).remove_guardian({ guardian });
  }

  /** Register or replace a credit authority's authorized domains (Governor only) */
  async setCreditAuthority(
    authority: string,
    trackIds: bigint[]
  ): Promise<AssembledTransaction<Result<void>>> {
    return await (this.client as any).set_credit_authority({
      authority,
      track_ids: trackIds,
    });
  }

  /** Revoke all credit authority for an address (Governor only) */
  async revokeCreditAuthority(authority: string): Promise<AssembledTransaction<Result<void>>> {
    return await (this.client as any).revoke_credit_authority({ authority });
  }

  /** Globally pause activity crediting (circuit breaker, Governor only) */
  async pauseCredit(): Promise<AssembledTransaction<Result<void>>> {
    return await (this.client as any).pause_credit();
  }

  /** Resume activity crediting (Governor only) */
  async resumeCredit(): Promise<AssembledTransaction<Result<void>>> {
    return await (this.client as any).resume_credit();
  }
}

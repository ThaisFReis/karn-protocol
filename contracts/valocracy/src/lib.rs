//! Valocracy - Core IDNFT (Isonomic Degradable NFT) Contract.
//! Implements soulbound NFTs with decaying voting power (Mana) for governance.

#![allow(clippy::too_many_arguments)]
#![no_std]

mod errors;
mod storage;
mod types;

use soroban_sdk::xdr::ToXdr;
use soroban_sdk::{
    contract, contractevent, contractimpl, Address, Bytes, BytesN, Env, IntoVal, String, Symbol,
    Vec,
};

use errors::ValocracyError;
use storage::{
    extend_instance_ttl,
    get_credit_authority_tracks,
    get_credit_window,
    get_governor,
    // Guardian / credit-authority / circuit-breaker helpers
    get_guardian_tracks,
    get_member_valor_id,
    get_signer,
    get_token_owner,
    get_token_valor_id,
    get_total_supply,
    get_treasury,
    get_user_stats,
    get_valor,
    is_credit_authority_for_track,
    is_credit_paused,
    is_guardian_authorized_for_track,
    is_initialized,
    is_nonce_used,
    remove_credit_authority,
    remove_guardian_tracks,
    remove_token_owner,
    remove_token_valor_id,
    set_credit_authority_tracks,
    set_credit_paused,
    set_credit_window,
    set_governor,
    set_guardian_tracks,
    set_initialized,
    set_member_valor_id,
    set_nonce_used,
    set_signer,
    set_token_owner,
    set_token_valor_id,
    set_total_supply,
    set_treasury,
    set_user_stats,
    set_valor,
};
use types::{CreditWindow, UserStats, Valor};

/// Vacancy period: 180 days in seconds (15,552,000 seconds).
pub const VACANCY_PERIOD: u64 = 180 * 24 * 60 * 60;

/// Activity period: 90 days in seconds.
pub const ACTIVITY_PERIOD: u64 = 90 * 24 * 60 * 60;

/// Member Floor: fixed baseline Mana for any registered user.
pub const MEMBER_FLOOR: u64 = 5;

/// Maximum activity credits per participant within 30 days.
pub const ACTIVITY_CREDIT_CAP: u64 = 200;

/// Rolling window length for the activity credit cap (30 days).
pub const ACTIVITY_CREDIT_CAP_PERIOD: u64 = 30 * 24 * 60 * 60;

#[derive(Copy, Clone, Debug, Eq, PartialEq)]
enum BadgeCategory {
    Member,
    Founder,
    Leadership,
    Track,
    Community,
    Governance,
}

#[contract]
pub struct ValocracyContract;

// ── Events (struct-based; enum-based #[contractevent] is broken in sdk-macros 25.3.0) ──

#[contractevent]
pub struct MintEvent {
    #[topic]
    pub to: Address,
    #[topic]
    pub token_id: u64,
    #[topic]
    pub valor_id: u64,
    pub level: u64,
}

#[contractevent]
pub struct InitializedEvent {
    pub genesis_count: u32,
}

#[contractevent]
pub struct ValorUpdateEvent {
    #[topic]
    pub valor_id: u64,
    pub rarity: u64,
    pub secondary_rarity: u64,
    pub track_id: u64,
    pub metadata: String,
}

#[contractevent]
pub struct RevokeEvent {
    #[topic]
    pub owner: Address,
    #[topic]
    pub token_id: u64,
    pub valor_id: u64,
    pub new_level: u64,
}

#[contractevent]
pub struct GovernorUpdateEvent {
    pub new_governor: Address,
}

#[contractevent]
pub struct TreasuryUpdateEvent {
    pub new_treasury: Address,
}

#[contractevent]
pub struct VerificationChangedEvent {
    #[topic]
    pub member: Address,
    pub verified: bool,
}

#[contractevent]
pub struct ContractUpgradedEvent {
    pub new_wasm_hash: BytesN<32>,
}

#[contractevent]
pub struct ActivityCreditedEvent {
    #[topic]
    pub account: Address,
    #[topic]
    pub track_id: u64,
    pub amount: u64,
    pub effective_amount: u64,
}

#[contractevent]
pub struct PrimaryUpdatedEvent {
    #[topic]
    pub account: Address,
    pub new_track_id: u64,
    pub new_valor_id: u64,
}

#[contractevent]
pub struct GuardianTracksSetEvent {
    #[topic]
    pub guardian: Address,
    pub track_ids_len: u32,
}

#[contractevent]
pub struct GuardianRemovedEvent {
    #[topic]
    pub guardian: Address,
}

#[contractevent]
pub struct CreditAuthoritySetEvent {
    #[topic]
    pub authority: Address,
    pub track_ids_len: u32,
}

#[contractevent]
pub struct CreditAuthorityRevokedEvent {
    #[topic]
    pub authority: Address,
}

#[contractevent]
pub struct CreditStatusEvent {
    pub paused: bool,
}

// ── Contract Implementation ───────────────────────────────────────────────────

#[contractimpl]
impl ValocracyContract {
    /// Initialize the Valocracy contract.
    #[allow(clippy::too_many_arguments)]
    pub fn initialize(
        env: Env,
        genesis_members: Vec<Address>,
        governor: Address,
        treasury: Address,
        member_valor_id: u64,
        valor_ids: Vec<u64>,
        valor_rarities: Vec<u64>,
        valor_metadatas: Vec<String>,
        leadership_valor_id: u64,
        signer: BytesN<32>,
    ) -> Result<(), ValocracyError> {
        if is_initialized(&env) {
            return Err(ValocracyError::AlreadyInitialized);
        }

        if genesis_members.is_empty() {
            return Err(ValocracyError::NotAuthorized);
        }

        genesis_members.get(0).unwrap().require_auth();

        set_initialized(&env);
        set_governor(&env, &governor);
        set_treasury(&env, &treasury);
        set_signer(&env, &signer);
        set_member_valor_id(&env, member_valor_id);
        env.storage().instance().set(
            &Symbol::new(&env, "name"),
            &String::from_str(&env, "Valocracy"),
        );
        env.storage().instance().set(
            &Symbol::new(&env, "symbol"),
            &String::from_str(&env, "VALOR"),
        );
        set_total_supply(&env, 0);

        // Genesis badges default to no domain (track_id=0, secondary_rarity=0).
        // Domain taxonomy is configured post-deploy via governance set_valor calls.
        let count = valor_ids.len();
        for i in 0..count {
            let vid = valor_ids.get(i).unwrap();
            let rar = valor_rarities.get(i).unwrap();
            let meta = valor_metadatas.get(i).unwrap();
            let valor = Valor {
                rarity: rar,
                secondary_rarity: 0,
                track_id: 0,
                metadata: meta,
            };
            set_valor(&env, vid, &valor);
        }

        let leadership_valor =
            get_valor(&env, leadership_valor_id).ok_or(ValocracyError::NonExistentValor)?;
        let leadership_rarity = leadership_valor.rarity;

        let current_time = env.ledger().timestamp();
        let mut current_token_id = 1u64;

        for member in genesis_members.iter() {
            let member_stats = UserStats {
                credential_level: leadership_rarity,
                permanent_level: 0,
                credential_expiry: current_time + VACANCY_PERIOD,
                verified: false,
                primary_track_id: None,
                primary_valor_id: None,
                activity_level: 0,
                activity_expiry: 0,
            };
            set_user_stats(&env, &member, &member_stats);
            set_token_valor_id(&env, current_token_id, leadership_valor_id);
            set_token_owner(&env, current_token_id, &member);

            MintEvent {
                to: member.clone(),
                token_id: current_token_id,
                valor_id: leadership_valor_id,
                level: leadership_rarity,
            }
            .publish(&env);

            current_token_id += 1;
        }

        set_total_supply(&env, current_token_id - 1);
        extend_instance_ttl(&env);

        InitializedEvent {
            genesis_count: genesis_members.len(),
        }
        .publish(&env);

        Ok(())
    }

    /// Create or update a Valor type (Governor only).
    pub fn set_valor(
        env: Env,
        valor_id: u64,
        rarity: u64,
        secondary_rarity: u64,
        track_id: u64,
        metadata: String,
    ) -> Result<(), ValocracyError> {
        let governor = get_governor(&env).ok_or(ValocracyError::NotInitialized)?;
        governor.require_auth();

        let valor = Valor {
            rarity,
            secondary_rarity,
            track_id,
            metadata: metadata.clone(),
        };
        set_valor(&env, valor_id, &valor);

        ValorUpdateEvent {
            valor_id,
            rarity,
            secondary_rarity,
            track_id,
            metadata,
        }
        .publish(&env);
        Ok(())
    }

    /// Mint a new soulbound NFT (RBAC-based).
    pub fn mint(
        env: Env,
        minter: Address,
        recipient: Address,
        valor_id: u64,
    ) -> Result<u64, ValocracyError> {
        minter.require_auth();
        Self::check_mint_authorization(&env, &minter, valor_id)?;

        let valor = get_valor(&env, valor_id).ok_or(ValocracyError::NonExistentValor)?;
        let effective_rarity = Self::effective_rarity_for(&env, &recipient, &valor);

        Self::mint_internal(&env, &recipient, valor_id, effective_rarity)
    }

    /// Self-register as a member via backend signature.
    pub fn self_register(
        env: Env,
        caller: Address,
        signature: BytesN<64>,
        nonce: u64,
        expiry: u64,
    ) -> Result<u64, ValocracyError> {
        caller.require_auth();

        if !is_initialized(&env) {
            return Err(ValocracyError::NotInitialized);
        }

        let mut payload = Bytes::new(&env);
        payload.append(&caller.clone().to_xdr(&env));
        payload.append(&nonce.to_xdr(&env));
        payload.append(&expiry.to_xdr(&env));

        Self::verify_signature(&env, &payload, &signature, &caller, nonce, expiry)?;

        if get_user_stats(&env, &caller).is_some() {
            return Err(ValocracyError::AlreadyRegistered);
        }

        let member_valor_id = get_member_valor_id(&env).ok_or(ValocracyError::NotInitialized)?;
        let valor = get_valor(&env, member_valor_id).ok_or(ValocracyError::NonExistentValor)?;

        Self::mint_internal(&env, &caller, member_valor_id, valor.rarity)
    }

    /// Mint a badge via a domain Guardian (replaces signature-based guardian_mint).
    ///
    /// The Guardian must be registered on-chain for the badge's track_id via
    /// `set_guardian_tracks`. Both parties must authorize (KRN-05).
    pub fn guardian_mint(
        env: Env,
        guardian: Address,
        account: Address,
        valor_id: u64,
    ) -> Result<u64, ValocracyError> {
        guardian.require_auth();
        account.require_auth(); // KRN-05: prevents griefing

        if !is_initialized(&env) {
            return Err(ValocracyError::NotInitialized);
        }

        let valor = get_valor(&env, valor_id).ok_or(ValocracyError::NonExistentValor)?;

        if valor.track_id == 0 || !is_guardian_authorized_for_track(&env, &guardian, valor.track_id)
        {
            return Err(ValocracyError::GuardianTrackUnauthorized);
        }

        let effective_rarity = Self::effective_rarity_for(&env, &account, &valor);

        Self::mint_internal(&env, &account, valor_id, effective_rarity)
    }

    /// Revoke a badge (Governor only).
    pub fn revoke(env: Env, token_id: u64) -> Result<(), ValocracyError> {
        let governor = get_governor(&env).ok_or(ValocracyError::NotInitialized)?;
        governor.require_auth();

        let owner = get_token_owner(&env, token_id).ok_or(ValocracyError::NonExistentToken)?;
        let valor_id =
            get_token_valor_id(&env, token_id).ok_or(ValocracyError::NonExistentToken)?;
        let valor = get_valor(&env, valor_id).ok_or(ValocracyError::NonExistentValor)?;
        let current_stats =
            get_user_stats(&env, &owner).ok_or(ValocracyError::NonExistentAccount)?;

        let effective = Self::effective_rarity_for(&env, &owner, &valor);
        let new_level = current_stats.credential_level.saturating_sub(effective);
        let new_permanent = current_stats.permanent_level.saturating_sub(effective);

        let new_stats = UserStats {
            credential_level: new_level,
            permanent_level: new_permanent,
            credential_expiry: current_stats.credential_expiry,
            verified: current_stats.verified,
            primary_track_id: current_stats.primary_track_id,
            primary_valor_id: current_stats.primary_valor_id,
            activity_level: current_stats.activity_level,
            activity_expiry: current_stats.activity_expiry,
        };
        set_user_stats(&env, &owner, &new_stats);

        remove_token_owner(&env, token_id);
        remove_token_valor_id(&env, token_id);

        extend_instance_ttl(&env);

        RevokeEvent {
            owner,
            token_id,
            valor_id,
            new_level,
        }
        .publish(&env);

        Ok(())
    }

    /// Credit activity reputation to a participant (Mentora / credit authority).
    ///
    /// Three protection layers:
    /// 1. Authority check: caller must be registered for `track_id`
    /// 2. 30-day rolling cap: max 200 credits per participant per window
    /// 3. Circuit breaker: `pause_credit` blocks all crediting globally
    pub fn credit_activity(
        env: Env,
        authority: Address,
        account: Address,
        track_id: u64,
        amount: u64,
    ) -> Result<(), ValocracyError> {
        authority.require_auth();

        if !is_initialized(&env) {
            return Err(ValocracyError::NotInitialized);
        }

        if is_credit_paused(&env) {
            return Err(ValocracyError::ActivityCreditPaused);
        }

        if !is_credit_authority_for_track(&env, &authority, track_id) {
            return Err(ValocracyError::CreditAuthorityUnauthorized);
        }

        let mut stats = get_user_stats(&env, &account).ok_or(ValocracyError::NonExistentAccount)?;

        let current_time = env.ledger().timestamp();

        let effective_amount = {
            let window = get_credit_window(&env, &account).unwrap_or(CreditWindow {
                credits: 0,
                period_start: current_time,
            });

            let (used, period_start) =
                if current_time >= window.period_start + ACTIVITY_CREDIT_CAP_PERIOD {
                    (0u64, current_time)
                } else {
                    (window.credits, window.period_start)
                };

            let remaining_cap = ACTIVITY_CREDIT_CAP.saturating_sub(used);
            let effective = amount.min(remaining_cap);

            set_credit_window(
                &env,
                &account,
                &CreditWindow {
                    credits: used + effective,
                    period_start,
                },
            );
            effective
        };

        if effective_amount > 0 {
            stats.activity_level += effective_amount;
            stats.activity_expiry = current_time + ACTIVITY_PERIOD;
            set_user_stats(&env, &account, &stats);
        }

        extend_instance_ttl(&env);

        ActivityCreditedEvent {
            account,
            track_id,
            amount,
            effective_amount,
        }
        .publish(&env);

        Ok(())
    }

    /// Update a participant's primary domain (Governor only).
    pub fn update_primary(
        env: Env,
        account: Address,
        new_track_id: u64,
        new_valor_id: u64,
    ) -> Result<(), ValocracyError> {
        let governor = get_governor(&env).ok_or(ValocracyError::NotInitialized)?;
        governor.require_auth();

        let mut stats = get_user_stats(&env, &account).ok_or(ValocracyError::NonExistentAccount)?;
        stats.primary_track_id = Some(new_track_id);
        stats.primary_valor_id = Some(new_valor_id);
        set_user_stats(&env, &account, &stats);

        extend_instance_ttl(&env);

        PrimaryUpdatedEvent {
            account,
            new_track_id,
            new_valor_id,
        }
        .publish(&env);

        Ok(())
    }

    /// Register (or replace) the set of domains a Guardian may mint in (Governor only).
    pub fn set_guardian_tracks(
        env: Env,
        guardian: Address,
        track_ids: Vec<u64>,
    ) -> Result<(), ValocracyError> {
        let governor = get_governor(&env).ok_or(ValocracyError::NotInitialized)?;
        governor.require_auth();

        let len = track_ids.len();
        set_guardian_tracks(&env, &guardian, &track_ids);

        GuardianTracksSetEvent {
            guardian,
            track_ids_len: len,
        }
        .publish(&env);

        Ok(())
    }

    /// Remove all Guardian track authorizations (Governor only).
    pub fn remove_guardian(env: Env, guardian: Address) -> Result<(), ValocracyError> {
        let governor = get_governor(&env).ok_or(ValocracyError::NotInitialized)?;
        governor.require_auth();

        remove_guardian_tracks(&env, &guardian);

        GuardianRemovedEvent { guardian }.publish(&env);

        Ok(())
    }

    /// Register (or replace) the domains a credit authority may credit (Governor only).
    pub fn set_credit_authority(
        env: Env,
        authority: Address,
        track_ids: Vec<u64>,
    ) -> Result<(), ValocracyError> {
        let governor = get_governor(&env).ok_or(ValocracyError::NotInitialized)?;
        governor.require_auth();

        let len = track_ids.len();
        set_credit_authority_tracks(&env, &authority, &track_ids);

        CreditAuthoritySetEvent {
            authority,
            track_ids_len: len,
        }
        .publish(&env);

        Ok(())
    }

    /// Revoke all credit authority for an address (Governor only).
    pub fn revoke_credit_authority(env: Env, authority: Address) -> Result<(), ValocracyError> {
        let governor = get_governor(&env).ok_or(ValocracyError::NotInitialized)?;
        governor.require_auth();

        remove_credit_authority(&env, &authority);

        CreditAuthorityRevokedEvent { authority }.publish(&env);

        Ok(())
    }

    /// Pause all activity crediting globally (Governor only).
    pub fn pause_credit(env: Env) -> Result<(), ValocracyError> {
        let governor = get_governor(&env).ok_or(ValocracyError::NotInitialized)?;
        governor.require_auth();

        set_credit_paused(&env, true);

        CreditStatusEvent { paused: true }.publish(&env);

        Ok(())
    }

    /// Resume activity crediting (Governor only).
    pub fn resume_credit(env: Env) -> Result<(), ValocracyError> {
        let governor = get_governor(&env).ok_or(ValocracyError::NotInitialized)?;
        governor.require_auth();

        set_credit_paused(&env, false);

        CreditStatusEvent { paused: false }.publish(&env);

        Ok(())
    }

    /// Update the governor contract address (Governor only).
    pub fn update_governor(env: Env, new_governor: Address) -> Result<(), ValocracyError> {
        let governor = get_governor(&env).ok_or(ValocracyError::NotInitialized)?;
        governor.require_auth();
        set_governor(&env, &new_governor);
        GovernorUpdateEvent { new_governor }.publish(&env);
        Ok(())
    }

    /// Update the treasury contract address (Governor only).
    pub fn update_treasury(env: Env, new_treasury: Address) -> Result<(), ValocracyError> {
        let governor = get_governor(&env).ok_or(ValocracyError::NotInitialized)?;
        governor.require_auth();
        set_treasury(&env, &new_treasury);
        TreasuryUpdateEvent { new_treasury }.publish(&env);
        Ok(())
    }

    /// Upgrade the contract WASM hash (Governor only).
    pub fn upgrade(env: Env, new_wasm_hash: BytesN<32>) -> Result<(), ValocracyError> {
        let governor = get_governor(&env).ok_or(ValocracyError::NotInitialized)?;
        governor.require_auth();

        env.deployer()
            .update_current_contract(soroban_sdk::ContractExecutable::Wasm(new_wasm_hash.clone()));

        ContractUpgradedEvent { new_wasm_hash }.publish(&env);

        Ok(())
    }

    /// Set KYC verification status (Governor only).
    pub fn set_verified(env: Env, member: Address, verified: bool) -> Result<(), ValocracyError> {
        let governor = get_governor(&env).ok_or(ValocracyError::NotInitialized)?;
        governor.require_auth();

        let mut stats = get_user_stats(&env, &member).ok_or(ValocracyError::NonExistentAccount)?;
        stats.verified = verified;
        set_user_stats(&env, &member, &stats);

        extend_instance_ttl(&env);

        VerificationChangedEvent { member, verified }.publish(&env);

        Ok(())
    }

    // ── Query functions ───────────────────────────────────────────────────────

    pub fn name(env: Env) -> String {
        env.storage()
            .instance()
            .get(&Symbol::new(&env, "name"))
            .unwrap_or(String::from_str(&env, ""))
    }

    pub fn symbol(env: Env) -> String {
        env.storage()
            .instance()
            .get(&Symbol::new(&env, "symbol"))
            .unwrap_or(String::from_str(&env, ""))
    }

    /// Release of the contract code, as `major.minor.patch`. It is read from the
    /// compiled code, not from storage, so it changes only when the WASM is upgraded.
    pub fn version(env: Env) -> String {
        String::from_str(&env, "2.2.0")
    }

    pub fn total_supply(env: Env) -> u64 {
        get_total_supply(&env)
    }

    pub fn vacancy_period(_env: Env) -> u64 {
        VACANCY_PERIOD
    }

    pub fn activity_period(_env: Env) -> u64 {
        ACTIVITY_PERIOD
    }

    pub fn governor(env: Env) -> Option<Address> {
        get_governor(&env)
    }

    pub fn treasury(env: Env) -> Option<Address> {
        get_treasury(&env)
    }

    pub fn valor_id_of(env: Env, token_id: u64) -> Option<u64> {
        get_token_valor_id(&env, token_id)
    }

    pub fn rarity_of(env: Env, valor_id: u64) -> u64 {
        get_valor(&env, valor_id).map_or(0, |v| v.rarity)
    }

    pub fn secondary_rarity_of(env: Env, valor_id: u64) -> u64 {
        get_valor(&env, valor_id).map_or(0, |v| v.secondary_rarity)
    }

    pub fn track_id_of_valor(env: Env, valor_id: u64) -> u64 {
        get_valor(&env, valor_id).map_or(0, |v| v.track_id)
    }

    pub fn metadata_of(env: Env, valor_id: u64) -> String {
        get_valor(&env, valor_id).map_or(String::from_str(&env, ""), |v| v.metadata)
    }

    pub fn owner_of(env: Env, token_id: u64) -> Option<Address> {
        get_token_owner(&env, token_id)
    }

    pub fn level_of(env: Env, account: Address) -> u64 {
        get_user_stats(&env, &account).map_or(0, |s| s.credential_level)
    }

    pub fn permanent_level_of(env: Env, account: Address) -> u64 {
        get_user_stats(&env, &account).map_or(0, |s| s.permanent_level)
    }

    pub fn activity_level_of(env: Env, account: Address) -> u64 {
        get_user_stats(&env, &account).map_or(0, |s| s.activity_level)
    }

    pub fn expiry_of(env: Env, account: Address) -> u64 {
        let expiry = get_user_stats(&env, &account).map_or(0, |s| s.credential_expiry);
        let current_time = env.ledger().timestamp();
        if expiry > current_time {
            expiry
        } else {
            0
        }
    }

    pub fn activity_expiry_of(env: Env, account: Address) -> u64 {
        let expiry = get_user_stats(&env, &account).map_or(0, |s| s.activity_expiry);
        let current_time = env.ledger().timestamp();
        if expiry > current_time {
            expiry
        } else {
            0
        }
    }

    pub fn primary_track_id_of(env: Env, account: Address) -> Option<u64> {
        get_user_stats(&env, &account).and_then(|s| s.primary_track_id)
    }

    pub fn primary_valor_id_of(env: Env, account: Address) -> Option<u64> {
        get_user_stats(&env, &account).and_then(|s| s.primary_valor_id)
    }

    pub fn guardian_tracks(env: Env, guardian: Address) -> Option<Vec<u64>> {
        get_guardian_tracks(&env, &guardian)
    }

    pub fn credit_authority_tracks(env: Env, authority: Address) -> Option<Vec<u64>> {
        get_credit_authority_tracks(&env, &authority)
    }

    pub fn credit_paused(env: Env) -> bool {
        is_credit_paused(&env)
    }

    /// Current voting power (Mana) with decay.
    pub fn get_votes(env: Env, account: Address) -> u64 {
        let stats = match get_user_stats(&env, &account) {
            Some(s) => s,
            None => return 0,
        };
        let current_time = env.ledger().timestamp();
        Self::calculate_mana(
            stats.credential_level,
            stats.permanent_level,
            stats.credential_expiry,
            stats.activity_level,
            stats.activity_expiry,
            current_time,
        )
    }

    /// Voting power at a specific timestamp (KRN-02 snapshot).
    pub fn get_votes_at(env: Env, account: Address, timestamp: u64) -> u64 {
        let stats = match get_user_stats(&env, &account) {
            Some(s) => s,
            None => return 0,
        };
        Self::calculate_mana(
            stats.credential_level,
            stats.permanent_level,
            stats.credential_expiry,
            stats.activity_level,
            stats.activity_expiry,
            timestamp,
        )
    }

    /// Calculate Mana with three components:
    ///   Mana = MemberFloor(5)
    ///        + CredentialBonus  (credential_level decays over 180 days)
    ///        + ActivityBonus    (activity_level decays over 90 days)
    pub fn calculate_mana(
        credential_level: u64,
        permanent_level: u64,
        credential_expiry: u64,
        activity_level: u64,
        activity_expiry: u64,
        current_time: u64,
    ) -> u64 {
        let floor = MEMBER_FLOOR;

        let credential_bonus = if current_time < credential_expiry {
            let extra = credential_level.saturating_sub(floor);
            let time_remaining = credential_expiry - current_time;
            // KRN-04: u128 to prevent overflow
            ((u128::from(extra) * u128::from(time_remaining)) / u128::from(VACANCY_PERIOD)) as u64
        } else if permanent_level > 0 {
            permanent_level
        } else {
            0
        };

        let activity_bonus = if activity_level > 0 && current_time < activity_expiry {
            let time_remaining = activity_expiry - current_time;
            ((u128::from(activity_level) * u128::from(time_remaining))
                / u128::from(ACTIVITY_PERIOD)) as u64
        } else {
            0
        };

        floor + credential_bonus + activity_bonus
    }

    pub fn has_voting_power(env: Env, account: Address) -> bool {
        Self::level_of(env, account) > 0
    }

    pub fn is_verified(env: Env, account: Address) -> bool {
        get_user_stats(&env, &account).is_some_and(|s| s.verified)
    }

    pub fn total_mana(env: Env) -> u64 {
        get_total_supply(&env) * MEMBER_FLOOR
    }

    // ── Internal helpers ──────────────────────────────────────────────────────

    fn effective_rarity_for(env: &Env, account: &Address, valor: &Valor) -> u64 {
        if valor.track_id == 0 {
            return valor.rarity;
        }
        let primary = get_user_stats(env, account)
            .and_then(|s| s.primary_track_id)
            .unwrap_or(0);
        if primary == valor.track_id {
            valor.rarity
        } else {
            valor.secondary_rarity
        }
    }

    fn get_badge_category(valor_id: u64) -> BadgeCategory {
        match valor_id {
            0 => BadgeCategory::Member,
            1 => BadgeCategory::Founder,
            10..=19 => BadgeCategory::Leadership,
            20..=59 => BadgeCategory::Track,
            60..=69 => BadgeCategory::Community,
            70..=79 => BadgeCategory::Governance,
            _ => panic!("Invalid valor_id"),
        }
    }

    fn check_mint_authorization(
        env: &Env,
        minter: &Address,
        valor_id: u64,
    ) -> Result<(), ValocracyError> {
        let category = Self::get_badge_category(valor_id);
        let governor = get_governor(env).ok_or(ValocracyError::NotInitialized)?;

        match category {
            BadgeCategory::Member | BadgeCategory::Founder => {
                return Err(ValocracyError::BadgeNotMintable);
            }
            BadgeCategory::Governance | BadgeCategory::Leadership | BadgeCategory::Track => {
                if minter != &governor {
                    return Err(ValocracyError::MintNotAuthorized);
                }
            }
            BadgeCategory::Community => {
                let is_member = get_user_stats(env, minter)
                    .map(|s| s.credential_level > 0)
                    .unwrap_or(false);
                if !is_member {
                    return Err(ValocracyError::MintNotAuthorized);
                }
            }
        }

        Ok(())
    }

    fn validate_badge_id(valor_id: u64) -> Result<(), ValocracyError> {
        if valor_id <= 1 || (10..=79).contains(&valor_id) {
            return Ok(());
        }
        Err(ValocracyError::InvalidValorId)
    }

    fn verify_signature(
        env: &Env,
        payload: &Bytes,
        signature: &BytesN<64>,
        account: &Address,
        nonce: u64,
        expiry: u64,
    ) -> Result<(), ValocracyError> {
        let signer = get_signer(env).ok_or(ValocracyError::NotInitialized)?;

        if env.ledger().timestamp() > expiry {
            return Err(ValocracyError::SignatureExpired);
        }
        if is_nonce_used(env, account, nonce) {
            return Err(ValocracyError::NonceUsed);
        }
        set_nonce_used(env, account, nonce);

        env.crypto().ed25519_verify(&signer, payload, signature);

        Ok(())
    }

    fn mint_internal(
        env: &Env,
        account: &Address,
        valor_id: u64,
        effective_rarity: u64,
    ) -> Result<u64, ValocracyError> {
        Self::validate_badge_id(valor_id)?;

        let current_stats = get_user_stats(env, account);
        let current_level = current_stats.as_ref().map_or(0, |s| s.credential_level);
        let current_permanent = current_stats.as_ref().map_or(0, |s| s.permanent_level);
        let current_verified = current_stats.as_ref().is_some_and(|s| s.verified);

        let current_time = env.ledger().timestamp();
        let new_level = current_level + effective_rarity;
        let new_expiry = current_time + VACANCY_PERIOD;

        let new_stats = UserStats {
            credential_level: new_level,
            permanent_level: current_permanent,
            credential_expiry: new_expiry,
            verified: current_verified,
            primary_track_id: current_stats.as_ref().and_then(|s| s.primary_track_id),
            primary_valor_id: current_stats.as_ref().and_then(|s| s.primary_valor_id),
            activity_level: current_stats.as_ref().map_or(0, |s| s.activity_level),
            activity_expiry: current_stats.as_ref().map_or(0, |s| s.activity_expiry),
        };

        set_user_stats(env, account, &new_stats);

        let total_supply = get_total_supply(env);
        let token_id = total_supply + 1;
        set_total_supply(env, token_id);

        set_token_valor_id(env, token_id, valor_id);
        set_token_owner(env, token_id, account);

        extend_instance_ttl(env);

        MintEvent {
            to: account.clone(),
            token_id,
            valor_id,
            level: new_level,
        }
        .publish(env);

        // Grant Treasury shares equal to effective_rarity
        if let Some(treasury) = get_treasury(env) {
            let shares = i128::from(effective_rarity);
            if shares > 0 {
                let _res: () = env.invoke_contract(
                    &treasury,
                    &Symbol::new(env, "deposit"),
                    (account.clone(), shares).into_val(env),
                );
            }
        }

        Ok(token_id)
    }
}

#[cfg(test)]
mod test;

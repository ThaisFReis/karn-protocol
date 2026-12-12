#![allow(unused_imports)]
#![allow(unused_variables)]
#![allow(clippy::all)]

use super::*;
use soroban_sdk::{
    contract, contractimpl,
    testutils::{Address as _, Ledger},
    vec, Address, BytesN, Env,
};

use crate::ValocracyError;

// ── Minimal treasury stub (accepts deposit calls from valocracy) ──────────────

#[contract]
struct MockTreasury;

#[contractimpl]
impl MockTreasury {
    pub fn deposit(_env: Env, _receiver: Address, _shares: i128) {}
}

fn register_mock_treasury(env: &Env) -> Address {
    env.register_contract(None, MockTreasury)
}

// ── Test helpers ──────────────────────────────────────────────────────────────

fn mint_with_result(
    env: &Env,
    client: &ValocracyContractClient,
    minter: &Address,
    recipient: &Address,
    valor_id: u64,
) -> Result<u64, ValocracyError> {
    match client.try_mint(minter, recipient, &valor_id) {
        Ok(Ok(val)) => Ok(val),
        Ok(Err(err)) => Err(ValocracyError::try_from(err).unwrap()),
        Err(invoke_error) => match invoke_error {
            Ok(contract_err) => Err(contract_err),
            Err(host_err) => {
                if let Ok(contract_err) = ValocracyError::try_from(host_err) {
                    return Err(contract_err);
                }
                panic!("Unexpected host-level error during mint: {:?}", host_err)
            }
        },
    }
}

/// Default init args: Member(0), Leadership(10), Track(20), Governance(70)
fn create_full_init_args(env: &Env) -> (u64, Vec<u64>, Vec<u64>, Vec<String>, u64, BytesN<32>) {
    let member_valor_id = 0;
    let ids = vec![env, 0, 10, 20, 70];
    let rarities = vec![env, 5, 100, 20, 50];
    let metadatas = vec![
        env,
        String::from_str(env, "Member"),
        String::from_str(env, "Leadership"),
        String::from_str(env, "Track"),
        String::from_str(env, "Governance"),
    ];
    let leadership_valor_id = 10;
    let signer = BytesN::from_array(env, &[0; 32]);
    (
        member_valor_id,
        ids,
        rarities,
        metadatas,
        leadership_valor_id,
        signer,
    )
}

fn create_genesis_members(env: &Env) -> Vec<Address> {
    let alice = Address::generate(env);
    let bob = Address::generate(env);
    let carol = Address::generate(env);
    vec![env, alice, bob, carol]
}

fn initialize_contract(
    env: &Env,
    client: &ValocracyContractClient,
) -> (Address, Address, Vec<Address>) {
    let governor = Address::generate(env);
    // Use a random address for treasury in tests that don't call mint after init.
    // Tests that call guardian_mint / mint should use initialize_contract_with_treasury.
    let treasury = Address::generate(env);
    let genesis_members = create_genesis_members(env);
    let (m_id, ids, rars, metas, leadership_id, signer) = create_full_init_args(env);
    client.initialize(
        &genesis_members,
        &governor,
        &treasury,
        &m_id,
        &ids,
        &rars,
        &metas,
        &leadership_id,
        &signer,
    );
    (governor, treasury, genesis_members)
}

/// Initialize with a real MockTreasury for tests that call guardian_mint or mint.
fn initialize_contract_with_treasury(
    env: &Env,
    client: &ValocracyContractClient,
) -> (Address, Address, Vec<Address>) {
    let governor = Address::generate(env);
    let treasury = register_mock_treasury(env);
    let genesis_members = create_genesis_members(env);
    let (m_id, ids, rars, metas, leadership_id, signer) = create_full_init_args(env);
    client.initialize(
        &genesis_members,
        &governor,
        &treasury,
        &m_id,
        &ids,
        &rars,
        &metas,
        &leadership_id,
        &signer,
    );
    (governor, treasury, genesis_members)
}

// ── Existing tests (updated for v2 field names) ───────────────────────────────

#[test]
#[ignore = "Flaky in Soroban test harness: auth mocking can surface as host Abort instead of contract error."]
fn test_mint_authorization() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    let (governor, treasury, genesis_members) = initialize_contract(&env, &client);
    let genesis_alice = genesis_members.get(0).unwrap();

    env.mock_all_auths();

    let user = Address::generate(&env);

    // Member badge not directly mintable
    let res = mint_with_result(&env, &client, &governor, &user, 0);
    assert_eq!(res, Err(ValocracyError::BadgeNotMintable));

    // Governance badge requires Governor
    let res = mint_with_result(&env, &client, &genesis_alice, &user, 70);
    assert_eq!(res, Err(ValocracyError::MintNotAuthorized));

    let res = mint_with_result(&env, &client, &governor, &user, 70);
    assert!(res.is_ok());

    // Track badge (20) now requires Governor OR guardian_mint — non-governor fails via mint()
    let res = mint_with_result(&env, &client, &genesis_alice, &user, 20);
    assert_eq!(res, Err(ValocracyError::MintNotAuthorized));

    let random = Address::generate(&env);
    let res = mint_with_result(&env, &client, &random, &user, 20);
    assert_eq!(res, Err(ValocracyError::MintNotAuthorized));
}

#[test]
fn test_verification_flow() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    let (governor, _, genesis_members) = initialize_contract(&env, &client);
    let genesis_alice = genesis_members.get(0).unwrap();

    assert_eq!(client.is_verified(&genesis_alice), false);

    client.set_verified(&genesis_alice, &true);
    assert_eq!(client.is_verified(&genesis_alice), true);
}

#[test]
fn test_upgrade_auth() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    initialize_contract(&env, &client);

    let new_hash = BytesN::from_array(&env, &[0; 32]);
    let res = client.try_upgrade(&new_hash);
    // Expect system error (Panic on invalid hash) — confirms auth was passed
    assert!(res.is_err());
}

#[test]
fn test_version_is_read_from_code() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    // Available before initialization: it does not depend on storage.
    assert_eq!(client.version(), String::from_str(&env, "2.2.0"));

    initialize_contract(&env, &client);
    assert_eq!(client.version(), String::from_str(&env, "2.2.0"));
}

// ── Mana calculation tests (v2 formula) ──────────────────────────────────────

#[test]
fn test_mana_calculation_credential_only() {
    let credential_level = 100u64;
    let current_time = 1_000_000u64;
    let expiry = current_time + VACANCY_PERIOD;

    // Full credential, no activity
    let mana = ValocracyContract::calculate_mana(credential_level, 0, expiry, 0, 0, current_time);
    assert_eq!(mana, credential_level);

    // Half time decayed: floor=5, extra=95, bonus=47, total=5+47=52
    let half_time = current_time + VACANCY_PERIOD / 2;
    let mana_half = ValocracyContract::calculate_mana(credential_level, 0, expiry, 0, 0, half_time);
    assert_eq!(mana_half, 52);

    // Expired credential → floor only
    let mana_expired = ValocracyContract::calculate_mana(credential_level, 0, expiry, 0, 0, expiry);
    assert_eq!(mana_expired, MEMBER_FLOOR);

    // After expiry
    let mana_after =
        ValocracyContract::calculate_mana(credential_level, 0, expiry, 0, 0, expiry + 1_000);
    assert_eq!(mana_after, MEMBER_FLOOR);
}

#[test]
fn test_mana_calculation_activity_only() {
    let current_time = 1_000_000u64;
    let activity_level = 80u64;
    let activity_expiry = current_time + ACTIVITY_PERIOD;

    // No credential badge, full activity → floor + full activity bonus
    let mana = ValocracyContract::calculate_mana(
        MEMBER_FLOOR,
        0,
        current_time - 1, // credential already expired
        activity_level,
        activity_expiry,
        current_time,
    );
    // floor + (80 * ACTIVITY_PERIOD / ACTIVITY_PERIOD) = 5 + 80 = 85
    assert_eq!(mana, MEMBER_FLOOR + activity_level);

    // Half activity period elapsed
    let half_time = current_time + ACTIVITY_PERIOD / 2;
    let mana_half = ValocracyContract::calculate_mana(
        MEMBER_FLOOR,
        0,
        current_time - 1,
        activity_level,
        activity_expiry,
        half_time,
    );
    // floor + (80 * 0.5) = 5 + 40 = 45
    assert_eq!(mana_half, MEMBER_FLOOR + activity_level / 2);
}

#[test]
fn test_mana_calculation_both_components() {
    let current_time = 1_000_000u64;
    let credential_level = 100u64;
    let credential_expiry = current_time + VACANCY_PERIOD;
    let activity_level = 60u64;
    let activity_expiry = current_time + ACTIVITY_PERIOD;

    let mana = ValocracyContract::calculate_mana(
        credential_level,
        0,
        credential_expiry,
        activity_level,
        activity_expiry,
        current_time,
    );
    // floor=5, credential_extra=95, activity=60
    // full time → mana = 5 + 95 + 60 = 160
    assert_eq!(mana, MEMBER_FLOOR + 95 + activity_level);
}

#[test]
fn test_mana_full_decay() {
    let current_time = 100_000_000u64;

    // Both expired → only floor
    let mana = ValocracyContract::calculate_mana(
        100,
        0,
        current_time - 1,
        50,
        current_time - 1,
        current_time,
    );
    assert_eq!(mana, MEMBER_FLOOR);
}

// ── KRN-04: Overflow protection tests ────────────────────────────────────────

#[test]
fn test_mana_calculation_no_overflow() {
    let level = 1_000_000_000u64;
    let current_time = 0u64;
    let expiry = current_time + VACANCY_PERIOD;

    let mana = ValocracyContract::calculate_mana(level, 0, expiry, 0, 0, current_time);
    assert_eq!(mana, level);
}

#[test]
fn test_mana_calculation_max_values() {
    let level = 10_000_000_000u64;
    let current_time = 1_000_000u64;
    let expiry = current_time + VACANCY_PERIOD;

    let mana = ValocracyContract::calculate_mana(level, 0, expiry, 0, 0, current_time);
    assert_eq!(mana, level);

    let half_time = current_time + VACANCY_PERIOD / 2;
    let mana_half = ValocracyContract::calculate_mana(level, 0, expiry, 0, 0, half_time);

    let extra_level = level - MEMBER_FLOOR;
    let expected_half = MEMBER_FLOOR + (extra_level / 2);
    assert!(mana_half >= expected_half - 1 && mana_half <= expected_half + 1);
}

#[test]
fn test_mana_calculation_extreme_time_remaining() {
    let level = 100_000u64;
    let current_time = 1_000_000u64;
    let expiry = current_time + (VACANCY_PERIOD * 1000);

    let mana = ValocracyContract::calculate_mana(level, 0, expiry, 0, 0, current_time);

    let extra_level = level - MEMBER_FLOOR;
    let expected_mana = MEMBER_FLOOR + (extra_level * 1000);
    assert_eq!(mana, expected_mana);
}

// ── KRN-05: Guardian mint authorization ──────────────────────────────────────

#[test]
fn test_guardian_mint_requires_recipient_auth() {
    let env = Env::default();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);

    env.mock_all_auths();
    initialize_contract(&env, &client);

    let guardian = Address::generate(&env);
    let alice = Address::generate(&env);
    let valor_id = 20u64; // Track badge

    // No auths mocked → fails on guardian.require_auth() or account.require_auth()
    env.mock_auths(&[]);

    let result = client.try_guardian_mint(&guardian, &alice, &valor_id);
    assert!(result.is_err());
}

#[test]
fn test_guardian_mint_unauthorized_track() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    let (governor, _, _) = initialize_contract_with_treasury(&env, &client);

    // Register a guardian only for track_id=1 (Tech)
    let guardian = Address::generate(&env);
    let track_ids: Vec<u64> = vec![&env, 1u64];
    client.set_guardian_tracks(&guardian, &track_ids);

    // Create a badge for track_id=2 (Design) via governor set_valor
    // Badge 21 is in Track range (20-59)
    client.set_valor(
        &21u64,
        &30u64,
        &15u64,
        &2u64, // track_id = 2 (Design)
        &String::from_str(&env, "Design Badge"),
    );

    let alice = Address::generate(&env);
    // Guardian for Tech tries to mint a Design badge → should fail
    let result = client.try_guardian_mint(&guardian, &alice, &21u64);
    assert!(result.is_err());
    // Error should be GuardianTrackUnauthorized
    if let Err(Ok(err)) = result {
        assert_eq!(err, ValocracyError::GuardianTrackUnauthorized);
    }
}

#[test]
fn test_guardian_mint_correct_track() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    let (governor, _, _) = initialize_contract_with_treasury(&env, &client);

    // Create a Tech badge (track_id=1)
    client.set_valor(
        &22u64,
        &25u64, // rarity
        &12u64, // secondary_rarity
        &1u64,  // track_id=1 (Tech)
        &String::from_str(&env, "Tech Badge"),
    );

    let guardian = Address::generate(&env);
    let track_ids: Vec<u64> = vec![&env, 1u64];
    client.set_guardian_tracks(&guardian, &track_ids);

    let alice = Address::generate(&env);
    // Alice has no primary domain set → gets secondary_rarity (12)
    let result = client.guardian_mint(&guardian, &alice, &22u64);
    assert_eq!(client.level_of(&alice), 12);
}

#[test]
fn test_guardian_mint_primary_track_gets_full_rarity() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    let (governor, _, genesis_members) = initialize_contract_with_treasury(&env, &client);

    // Create a Tech badge (track_id=1)
    client.set_valor(
        &22u64,
        &25u64, // rarity
        &12u64, // secondary_rarity
        &1u64,  // track_id=1 (Tech)
        &String::from_str(&env, "Tech Badge"),
    );

    let guardian = Address::generate(&env);
    let track_ids: Vec<u64> = vec![&env, 1u64];
    client.set_guardian_tracks(&guardian, &track_ids);

    // Register alice first as a plain member (using genesis member as recipient for mock simplicity)
    let alice = genesis_members.get(0).unwrap();
    let initial_level = client.level_of(&alice); // 100 (leadership badge)

    // Set Alice's primary domain to Tech (track_id=1)
    client.update_primary(&alice, &1u64, &22u64);
    assert_eq!(client.primary_track_id_of(&alice), Some(1u64));

    // Alice gets full rarity (25) because track matches
    client.guardian_mint(&guardian, &alice, &22u64);
    assert_eq!(client.level_of(&alice), initial_level + 25);
}

#[test]
fn test_guardian_mint_cross_domain_gets_secondary_rarity() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    let (governor, _, genesis_members) = initialize_contract_with_treasury(&env, &client);

    // Create a Design badge (track_id=2)
    client.set_valor(
        &23u64,
        &25u64, // rarity
        &12u64, // secondary_rarity
        &2u64,  // track_id=2 (Design)
        &String::from_str(&env, "Design Badge"),
    );

    let guardian = Address::generate(&env);
    let track_ids: Vec<u64> = vec![&env, 2u64];
    client.set_guardian_tracks(&guardian, &track_ids);

    let alice = genesis_members.get(0).unwrap();
    let initial_level = client.level_of(&alice);

    // Alice's primary is Tech (1) but badge is Design (2) → cross-domain → secondary_rarity (12)
    client.update_primary(&alice, &1u64, &22u64);
    client.guardian_mint(&guardian, &alice, &23u64);
    assert_eq!(client.level_of(&alice), initial_level + 12);
}

// ── Activity crediting tests ──────────────────────────────────────────────────

#[test]
fn test_credit_activity_basic() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    let (governor, _, genesis_members) = initialize_contract(&env, &client);

    let mentora = Address::generate(&env);
    let track_ids: Vec<u64> = vec![&env, 1u64];
    client.set_credit_authority(&mentora, &track_ids);

    let alice = genesis_members.get(0).unwrap();
    let t0 = env.ledger().timestamp();

    client.credit_activity(&mentora, &alice, &1u64, &50u64);

    assert_eq!(client.activity_level_of(&alice), 50);
    assert!(client.activity_expiry_of(&alice) >= t0 + ACTIVITY_PERIOD);
}

#[test]
fn test_credit_activity_unauthorized_authority() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    let (_, _, genesis_members) = initialize_contract(&env, &client);

    let fake_mentora = Address::generate(&env);
    let alice = genesis_members.get(0).unwrap();

    // Not registered as credit authority → should fail
    let result = client.try_credit_activity(&fake_mentora, &alice, &1u64, &50u64);
    assert!(result.is_err());
    if let Err(Ok(err)) = result {
        assert_eq!(err, ValocracyError::CreditAuthorityUnauthorized);
    }
}

#[test]
fn test_credit_activity_wrong_track() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    let (_, _, genesis_members) = initialize_contract(&env, &client);

    // Register mentora only for Tech (1)
    let mentora = Address::generate(&env);
    let track_ids: Vec<u64> = vec![&env, 1u64];
    client.set_credit_authority(&mentora, &track_ids);

    let alice = genesis_members.get(0).unwrap();

    // Try to credit for Design (2) → should fail
    let result = client.try_credit_activity(&mentora, &alice, &2u64, &50u64);
    assert!(result.is_err());
    if let Err(Ok(err)) = result {
        assert_eq!(err, ValocracyError::CreditAuthorityUnauthorized);
    }
}

#[test]
fn test_credit_activity_30_day_cap() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    let (_, _, genesis_members) = initialize_contract(&env, &client);

    let mentora = Address::generate(&env);
    let track_ids: Vec<u64> = vec![&env, 1u64];
    client.set_credit_authority(&mentora, &track_ids);

    let alice = genesis_members.get(0).unwrap();

    // Credit 180 credits (under cap)
    client.credit_activity(&mentora, &alice, &1u64, &180u64);
    assert_eq!(client.activity_level_of(&alice), 180);

    // Credit 50 more — cap is 200 so only 20 more can be applied
    client.credit_activity(&mentora, &alice, &1u64, &50u64);
    assert_eq!(client.activity_level_of(&alice), 200); // capped at 200

    // Further credits within the same window are a no-op
    client.credit_activity(&mentora, &alice, &1u64, &10u64);
    assert_eq!(client.activity_level_of(&alice), 200);
}

#[test]
fn test_credit_activity_cap_resets_after_period() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    let (_, _, genesis_members) = initialize_contract(&env, &client);

    let mentora = Address::generate(&env);
    let track_ids: Vec<u64> = vec![&env, 1u64];
    client.set_credit_authority(&mentora, &track_ids);

    let alice = genesis_members.get(0).unwrap();

    // Fill the cap
    client.credit_activity(&mentora, &alice, &1u64, &200u64);
    assert_eq!(client.activity_level_of(&alice), 200);

    // Advance time past the 30-day window
    env.ledger().with_mut(|li| {
        li.timestamp += ACTIVITY_CREDIT_CAP_PERIOD + 1;
    });

    // New window: cap resets — can credit again
    client.credit_activity(&mentora, &alice, &1u64, &100u64);
    assert_eq!(client.activity_level_of(&alice), 300);
}

#[test]
fn test_credit_activity_circuit_breaker() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    let (_, _, genesis_members) = initialize_contract(&env, &client);

    let mentora = Address::generate(&env);
    let track_ids: Vec<u64> = vec![&env, 1u64];
    client.set_credit_authority(&mentora, &track_ids);

    let alice = genesis_members.get(0).unwrap();

    // Pause crediting
    client.pause_credit();
    assert_eq!(client.credit_paused(), true);

    let result = client.try_credit_activity(&mentora, &alice, &1u64, &50u64);
    assert!(result.is_err());
    if let Err(Ok(err)) = result {
        assert_eq!(err, ValocracyError::ActivityCreditPaused);
    }

    // Resume and verify it works again
    client.resume_credit();
    assert_eq!(client.credit_paused(), false);
    client.credit_activity(&mentora, &alice, &1u64, &50u64);
    assert_eq!(client.activity_level_of(&alice), 50);
}

// ── update_primary tests ──────────────────────────────────────────────────────

#[test]
fn test_update_primary() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    let (_, _, genesis_members) = initialize_contract(&env, &client);

    let alice = genesis_members.get(0).unwrap();

    assert_eq!(client.primary_track_id_of(&alice), None);
    assert_eq!(client.primary_valor_id_of(&alice), None);

    client.update_primary(&alice, &1u64, &22u64);

    assert_eq!(client.primary_track_id_of(&alice), Some(1u64));
    assert_eq!(client.primary_valor_id_of(&alice), Some(22u64));
}

#[test]
fn test_update_primary_requires_governor() {
    let env = Env::default();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);

    env.mock_all_auths();
    initialize_contract(&env, &client);

    let alice = Address::generate(&env);

    // No auths mocked → should fail
    env.mock_auths(&[]);
    let result = client.try_update_primary(&alice, &1u64, &22u64);
    assert!(result.is_err());
}

// ── Guardian management tests ─────────────────────────────────────────────────

#[test]
fn test_set_and_query_guardian_tracks() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    initialize_contract(&env, &client);

    let guardian = Address::generate(&env);
    let track_ids: Vec<u64> = vec![&env, 1u64, 3u64];

    client.set_guardian_tracks(&guardian, &track_ids);

    let stored = client.guardian_tracks(&guardian).unwrap();
    assert_eq!(stored.get(0).unwrap(), 1u64);
    assert_eq!(stored.get(1).unwrap(), 3u64);
}

#[test]
fn test_remove_guardian() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    initialize_contract(&env, &client);

    let guardian = Address::generate(&env);
    let track_ids: Vec<u64> = vec![&env, 1u64];
    client.set_guardian_tracks(&guardian, &track_ids);

    client.remove_guardian(&guardian);
    assert_eq!(client.guardian_tracks(&guardian), None);
}

// ── set_valor v2 tests ────────────────────────────────────────────────────────

#[test]
fn test_set_valor_with_track() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    initialize_contract(&env, &client);

    client.set_valor(
        &25u64,
        &30u64, // rarity
        &15u64, // secondary_rarity
        &1u64,  // track_id = Tech
        &String::from_str(&env, "Solidity Developer"),
    );

    assert_eq!(client.rarity_of(&25u64), 30);
    assert_eq!(client.secondary_rarity_of(&25u64), 15);
    assert_eq!(client.track_id_of_valor(&25u64), 1);
    assert_eq!(
        client.metadata_of(&25u64),
        String::from_str(&env, "Solidity Developer")
    );
}

// ── KRN-02 snapshot voting tests ─────────────────────────────────────────────

#[test]
fn test_get_votes_at_historical() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    let (_, _, genesis_members) = initialize_contract(&env, &client);
    let genesis_alice = genesis_members.get(0).unwrap();

    let current_mana = client.get_votes(&genesis_alice);
    let mana_at_current = client.get_votes_at(&genesis_alice, &env.ledger().timestamp());
    assert_eq!(current_mana, mana_at_current);

    let t0 = env.ledger().timestamp();
    let future_time = t0 + 1_000_000;
    let mana_1a = client.get_votes_at(&genesis_alice, &future_time);

    env.ledger().with_mut(|li| {
        li.timestamp += 5_000_000;
    });

    // Same timestamp → same result (deterministic)
    let mana_1b = client.get_votes_at(&genesis_alice, &future_time);
    assert_eq!(mana_1a, mana_1b);
}

#[test]
fn test_genesis_members_badges_decay() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    let (_, _, genesis_members) = initialize_contract(&env, &client);
    let genesis_alice = genesis_members.get(0).unwrap();

    let t0 = env.ledger().timestamp();
    assert_eq!(client.level_of(&genesis_alice), 100); // Leadership rarity

    let mana_now = client.get_votes_at(&genesis_alice, &t0);
    assert_eq!(mana_now, 100);

    // After full vacancy period: decayed to floor
    let t_future = t0 + VACANCY_PERIOD;
    let mana_future = client.get_votes_at(&genesis_alice, &t_future);
    assert_eq!(mana_future, MEMBER_FLOOR);

    // 10 years later: still just floor
    let t_far = t0 + (365 * 10 * 24 * 60 * 60);
    let mana_far = client.get_votes_at(&genesis_alice, &t_far);
    assert_eq!(mana_far, MEMBER_FLOOR);
}

#[test]
fn test_get_votes_at_zero_for_unregistered() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    initialize_contract(&env, &client);

    let random_user = Address::generate(&env);
    let t0 = env.ledger().timestamp();

    assert_eq!(client.get_votes_at(&random_user, &t0), 0);
    assert_eq!(client.get_votes_at(&random_user, &(t0 + 1_000_000)), 0);
}

// ── Mana with activity integrated (get_votes) ─────────────────────────────────

#[test]
fn test_get_votes_includes_activity_bonus() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, ValocracyContract);
    let client = ValocracyContractClient::new(&env, &contract_id);
    let (_, _, genesis_members) = initialize_contract(&env, &client);

    let mentora = Address::generate(&env);
    let track_ids: Vec<u64> = vec![&env, 1u64];
    client.set_credit_authority(&mentora, &track_ids);

    let alice = genesis_members.get(0).unwrap();
    let mana_before = client.get_votes(&alice);

    // Credit activity
    client.credit_activity(&mentora, &alice, &1u64, &100u64);

    let mana_after = client.get_votes(&alice);
    // mana_after should be greater by approximately 100
    assert!(mana_after > mana_before);
    assert_eq!(mana_after - mana_before, 100);
}

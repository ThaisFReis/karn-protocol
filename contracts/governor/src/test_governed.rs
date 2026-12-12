#![cfg(test)]
//! End-to-end governed change: propose -> wait -> vote -> wait -> execute.
//!
//! The Governor calls a Governor-only function of Valocracy. `upgrade` is guarded the same
//! way (the stored governor must authorize), so this is the path a governed upgrade takes.
//! The windows come from the build (`VOTING_DELAY`, `VOTING_PERIOD`), so the test holds
//! for the default build and for a `short-voting` build.

use super::*;
use crate::proposal::{Action, ProposalState};
use crate::types::{VOTING_DELAY, VOTING_PERIOD};
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    vec, Address, BytesN, Env, IntoVal, String, Symbol, Val,
};

extern crate valocracy;
use valocracy::ValocracyContract;

struct Setup<'a> {
    env: Env,
    governor: GovernorContractClient<'a>,
    valocracy: valocracy::ValocracyContractClient<'a>,
    founder: Address,
}

fn setup<'a>() -> Setup<'a> {
    let env = Env::default();
    env.mock_all_auths();

    let governor_id = env.register_contract(None, GovernorContract);
    let valocracy_id = env.register_contract(None, ValocracyContract);
    let governor = GovernorContractClient::new(&env, &governor_id);
    let valocracy = valocracy::ValocracyContractClient::new(&env, &valocracy_id);

    governor.initialize(&valocracy_id);

    let founder = Address::generate(&env);
    valocracy.initialize(
        &vec![&env, founder.clone()],
        &governor_id,
        &Address::generate(&env),
        &0u64,
        &vec![&env, 0u64, 10u64],
        &vec![&env, 5u64, 100u64],
        &vec![
            &env,
            String::from_str(&env, "Member"),
            String::from_str(&env, "Leadership"),
        ],
        &10u64,
        &BytesN::from_array(&env, &[0; 32]),
    );

    Setup {
        env,
        governor,
        valocracy,
        founder,
    }
}

fn update_treasury_action(s: &Setup, new_treasury: &Address) -> Action {
    let args: soroban_sdk::Vec<Val> = vec![&s.env, new_treasury.into_val(&s.env)];
    Action {
        contract_id: s.valocracy.address.clone(),
        function: Symbol::new(&s.env, "update_treasury"),
        args,
    }
}

#[test]
fn test_governed_change_executes_after_vote() {
    let s = setup();
    let new_treasury = Address::generate(&s.env);
    assert_ne!(s.valocracy.treasury(), Some(new_treasury.clone()));

    let id = s.governor.propose(
        &s.founder,
        &String::from_str(&s.env, "Point Valocracy at a new treasury"),
        &vec![&s.env, update_treasury_action(&s, &new_treasury)],
    );
    assert_eq!(s.governor.get_proposal_state(&id), ProposalState::Pending);

    s.env.ledger().with_mut(|l| l.timestamp += VOTING_DELAY + 1);
    assert_eq!(s.governor.get_proposal_state(&id), ProposalState::Active);
    s.governor.cast_vote(&s.founder, &id, &true);

    // Executing before the voting period ends is refused, and nothing changes.
    assert!(s.governor.try_execute(&id).is_err());
    assert_ne!(s.valocracy.treasury(), Some(new_treasury.clone()));

    s.env
        .ledger()
        .with_mut(|l| l.timestamp += VOTING_PERIOD + 1);
    assert_eq!(s.governor.get_proposal_state(&id), ProposalState::Succeeded);
    s.governor.execute(&id);

    assert_eq!(s.valocracy.treasury(), Some(new_treasury));
    assert_eq!(s.governor.get_proposal_state(&id), ProposalState::Executed);
    // A second execution is refused.
    assert!(s.governor.try_execute(&id).is_err());
}

#[test]
fn test_defeated_proposal_changes_nothing() {
    let s = setup();
    let new_treasury = Address::generate(&s.env);
    let before = s.valocracy.treasury();

    let id = s.governor.propose(
        &s.founder,
        &String::from_str(&s.env, "Rejected change"),
        &vec![&s.env, update_treasury_action(&s, &new_treasury)],
    );
    s.env.ledger().with_mut(|l| l.timestamp += VOTING_DELAY + 1);
    s.governor.cast_vote(&s.founder, &id, &false);
    s.env
        .ledger()
        .with_mut(|l| l.timestamp += VOTING_PERIOD + 1);

    assert_eq!(s.governor.get_proposal_state(&id), ProposalState::Defeated);
    assert!(s.governor.try_execute(&id).is_err());
    assert_eq!(s.valocracy.treasury(), before);
}

#[test]
fn test_direct_call_to_governor_only_function_is_refused() {
    let env = Env::default();
    // No mock_all_auths: the stored governor never authorizes a direct call.
    let valocracy_id = env.register_contract(None, ValocracyContract);
    let client = valocracy::ValocracyContractClient::new(&env, &valocracy_id);
    let res = client.try_update_treasury(&Address::generate(&env));
    assert!(res.is_err());
}

/// The release build must keep the documented windows.
#[cfg(not(feature = "short-voting"))]
#[test]
fn test_default_build_keeps_one_day_delay_and_seven_day_period() {
    assert_eq!(VOTING_DELAY, 86_400);
    assert_eq!(VOTING_PERIOD, 604_800);
}

#[cfg(feature = "short-voting")]
#[test]
fn test_short_voting_build_uses_the_demonstration_windows() {
    assert_eq!(VOTING_DELAY, 60);
    assert_eq!(VOTING_PERIOD, 600);
}

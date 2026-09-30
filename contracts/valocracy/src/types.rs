//! Data types for the Valocracy contract

use soroban_sdk::{contracttype, String};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct UserStats {
    /// Credential voting power from formal badges (renamed from `level`)
    pub credential_level: u64,
    /// Non-decaying power (currently unused — set to 0)
    pub permanent_level: u64,
    /// Expiry timestamp for credential decay (180 days, renamed from `expiry`)
    pub credential_expiry: u64,
    /// KYC/identity verification flag
    pub verified: bool,
    /// Primary professional domain (track_id: 1=Tech, 2=Design, 3=Marketing, 4=Legal, 5=Finance)
    pub primary_track_id: Option<u64>,
    /// Primary badge ID for on-chain curriculum
    pub primary_valor_id: Option<u64>,
    /// Activity-based reputation from recurring contributions
    pub activity_level: u64,
    /// Expiry timestamp for activity decay (90 days)
    pub activity_expiry: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Valor {
    /// Full rarity weight (used when badge matches participant's primary domain)
    pub rarity: u64,
    /// Reduced rarity weight for cross-domain badges
    pub secondary_rarity: u64,
    /// Badge name / description
    pub metadata: String,
    /// Domain identifier (0=none, 1=Tech, 2=Design, 3=Marketing, 4=Legal, 5=Finance)
    pub track_id: u64,
}

/// Tracks activity credits issued to a participant within a rolling 30-day window.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CreditWindow {
    /// Total credits issued within the current window
    pub credits: u64,
    /// Ledger timestamp when the current window started
    pub period_start: u64,
}

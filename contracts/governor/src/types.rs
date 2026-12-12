use soroban_sdk::{contracttype, Env};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GovernanceConfig {
    pub voting_delay: u64,
    pub voting_period: u64,
    pub proposal_threshold: u64,
    pub quorum_percentage: u64,
    /// KRN-03: Prevents single-vote proposal hijacking
    pub participation_threshold: u64,
}

/// Default voting window. 1 day delay, 7 days of voting.
#[cfg(not(feature = "short-voting"))]
pub const VOTING_DELAY: u64 = 86400;
#[cfg(not(feature = "short-voting"))]
pub const VOTING_PERIOD: u64 = 604800;

/// `short-voting` build (testnet demonstration only): 60 s delay, 10 minutes of voting.
#[cfg(feature = "short-voting")]
pub const VOTING_DELAY: u64 = 60;
#[cfg(feature = "short-voting")]
pub const VOTING_PERIOD: u64 = 600;

impl GovernanceConfig {
    pub fn default(_env: &Env) -> Self {
        Self {
            voting_delay: VOTING_DELAY,
            voting_period: VOTING_PERIOD,
            proposal_threshold: 100,    // 100 Mana
            quorum_percentage: 51,      // 51% approval required
            participation_threshold: 4, // 4% participation required (KRN-03)
        }
    }
}

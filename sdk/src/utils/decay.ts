/**
 * Client-side Mana decay calculation (v2)
 *
 * Matches the on-chain calculate_mana function with three components:
 *   Mana = MemberFloor(5)
 *        + CredentialBonus  (credential_level decays over 180 days)
 *        + ActivityBonus    (activity_level decays over 90 days)
 */

export const MEMBER_FLOOR = 5;
export const VACANCY_PERIOD = 15_552_000; // 180 days in seconds
export const ACTIVITY_PERIOD = 7_776_000; // 90 days in seconds

/**
 * Calculate current Mana based on credential and activity levels with decay.
 *
 * @param credentialLevel    Formal badge voting power (from NFT badges)
 * @param permanentLevel     Permanent power used after credential expiry (e.g. Founder badge)
 * @param credentialExpiry   Unix timestamp when credential decay completes
 * @param activityLevel      Activity-based reputation from recurring contributions
 * @param activityExpiry     Unix timestamp when activity decay completes
 * @param currentTimestamp   Current Unix timestamp (seconds)
 * @returns Current Mana as an integer
 */
export function calculateMana(
  credentialLevel: number,
  permanentLevel: number,
  credentialExpiry: number,
  activityLevel: number,
  activityExpiry: number,
  currentTimestamp: number
): number {
  const floor = MEMBER_FLOOR;

  // Credential bonus: extra beyond floor decays over 180 days
  let credentialBonus: number;
  if (currentTimestamp < credentialExpiry) {
    const extra = Math.max(0, credentialLevel - floor);
    const timeRemaining = credentialExpiry - currentTimestamp;
    credentialBonus = Math.floor((extra * timeRemaining) / VACANCY_PERIOD);
  } else if (permanentLevel > 0) {
    // After credential expiry, permanent level is preserved
    credentialBonus = permanentLevel;
  } else {
    credentialBonus = 0;
  }

  // Activity bonus: full activity_level decays over 90 days
  let activityBonus = 0;
  if (activityLevel > 0 && currentTimestamp < activityExpiry) {
    const timeRemaining = activityExpiry - currentTimestamp;
    activityBonus = Math.floor((activityLevel * timeRemaining) / ACTIVITY_PERIOD);
  }

  return floor + credentialBonus + activityBonus;
}

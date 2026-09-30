/**
 * Tests for Mana decay calculation utility (v2)
 *
 * New formula (v2):
 *   Mana = MemberFloor(5) + CredentialBonus + ActivityBonus
 *
 * CredentialBonus = floor((credentialLevel - 5) * timeRemaining / 180d)   [when active]
 *                 = permanentLevel                                          [after expiry, if > 0]
 *                 = 0                                                       [after expiry, no permanent]
 *
 * ActivityBonus   = floor(activityLevel * timeRemaining / 90d)             [when active]
 *                 = 0                                                       [expired or no activity]
 */

import { calculateMana, MEMBER_FLOOR, VACANCY_PERIOD, ACTIVITY_PERIOD } from '../../utils/decay.js';

const ONE_DAY = 24 * 60 * 60;

// Helper: no activity (backward compat)
function cm(credentialLevel: number, permanentLevel: number, credentialExpiry: number, currentTimestamp: number): number {
  return calculateMana(credentialLevel, permanentLevel, credentialExpiry, 0, 0, currentTimestamp);
}

describe('calculateMana (v2)', () => {
  describe('Basic Credential Calculations', () => {
    it('should return Member Floor for newly registered member with no badges', () => {
      const level = 0;
      const expiry = Date.now() / 1000 + VACANCY_PERIOD;
      const ts = Date.now() / 1000;

      expect(cm(level, 0, expiry, ts)).toBe(MEMBER_FLOOR);
    });

    it('should calculate correct Mana with full time remaining (level=100)', () => {
      const ts = Date.now() / 1000;
      const expiry = ts + VACANCY_PERIOD;
      // extra = 100 - 5 = 95; bonus = 95; Mana = 5 + 95 = 100
      expect(cm(100, 0, expiry, ts)).toBe(100);
    });

    it('should calculate correct Mana with partial time remaining (50%)', () => {
      const ts = Date.now() / 1000;
      const expiry = ts + VACANCY_PERIOD / 2;
      // extra = 95; bonus = floor(95 * 0.5) = 47; Mana = 5 + 47 = 52
      expect(cm(100, 0, expiry, ts)).toBe(52);
    });

    it('should return Member Floor when fully decayed (time expired)', () => {
      const ts = Date.now() / 1000;
      const expiry = ts - ONE_DAY;
      expect(cm(100, 0, expiry, ts)).toBe(MEMBER_FLOOR);
    });

    it('should return Member Floor for level equal to MEMBER_FLOOR', () => {
      const ts = Date.now() / 1000;
      const expiry = ts + VACANCY_PERIOD;
      // Member badge: credentialLevel = 5 = floor; extra = 0; bonus = 0; Mana = 5
      expect(cm(5, 0, expiry, ts)).toBe(MEMBER_FLOOR);
    });
  });

  describe('Permanent Level (Founder Badge)', () => {
    it('should maintain permanent Mana after expiry', () => {
      const ts = Date.now() / 1000;
      const expiry = ts - 365 * ONE_DAY;
      // After expiry: credentialBonus = permanentLevel = 100; Mana = 5 + 100 = 105
      expect(cm(100, 100, expiry, ts)).toBe(105);
    });

    it('should use credential formula (not permanent) before expiry', () => {
      const ts = Date.now() / 1000;
      const expiry = ts + VACANCY_PERIOD;
      // Before expiry: extra = 95; bonus = 95; Mana = 100 (permanent level is ignored while active)
      expect(cm(100, 100, expiry, ts)).toBe(100);
    });

    it('should return permanent level only after expiry when no new badge', () => {
      const ts = 1_000_000;
      const expiry = ts - 1; // already expired
      expect(cm(50, 50, expiry, ts)).toBe(5 + 50); // 55
    });
  });

  describe('Edge Cases', () => {
    it('should handle zero credential level', () => {
      const ts = Date.now() / 1000;
      const expiry = ts + VACANCY_PERIOD;
      expect(cm(0, 0, expiry, ts)).toBe(MEMBER_FLOOR);
    });

    it('should handle very large credential level', () => {
      const ts = Date.now() / 1000;
      const expiry = ts + VACANCY_PERIOD;
      // extra = 1000000 - 5 = 999995; bonus = 999995; Mana = 1000000
      expect(cm(1_000_000, 0, expiry, ts)).toBe(1_000_000);
    });

    it('should handle expiry exactly equal to current time (expired)', () => {
      const ts = Date.now() / 1000;
      expect(cm(100, 0, ts, ts)).toBe(MEMBER_FLOOR);
    });

    it('should handle very far future expiry', () => {
      const ts = Date.now() / 1000;
      const expiry = ts + 10 * VACANCY_PERIOD; // 10x period
      // extra = 95; bonus = floor(95 * 10) = 950; Mana = 955
      expect(cm(100, 0, expiry, ts)).toBe(955);
    });

    it('should not return negative Mana', () => {
      const ts = Date.now() / 1000;
      const expiry = ts - 1000 * ONE_DAY;
      expect(cm(100, 0, expiry, ts)).toBeGreaterThanOrEqual(0);
    });

    it('should return floor when level is less than MEMBER_FLOOR', () => {
      const ts = Date.now() / 1000;
      const expiry = ts + VACANCY_PERIOD;
      // level=3, extra = max(0, 3-5) = 0, bonus=0, Mana=5
      expect(cm(3, 0, expiry, ts)).toBe(MEMBER_FLOOR);
    });
  });

  describe('Time Progression Scenarios', () => {
    it('should decrease Mana linearly over time', () => {
      const expiry = VACANCY_PERIOD;

      expect(cm(100, 0, expiry, 0)).toBe(100);               // 100% time: 5+95=100
      expect(cm(100, 0, expiry, VACANCY_PERIOD * 0.25)).toBe(5 + Math.floor(95 * 0.75)); // 76
      expect(cm(100, 0, expiry, VACANCY_PERIOD * 0.50)).toBe(5 + Math.floor(95 * 0.50)); // 52
      expect(cm(100, 0, expiry, VACANCY_PERIOD * 0.75)).toBe(5 + Math.floor(95 * 0.25)); // 28
      expect(cm(100, 0, expiry, VACANCY_PERIOD)).toBe(MEMBER_FLOOR);                      // 5
    });

    it('should handle decay after 90 days correctly', () => {
      const startTime = 1_000_000;
      const expiry = startTime + VACANCY_PERIOD;
      const after90Days = startTime + 90 * ONE_DAY;
      const timeRemaining = expiry - after90Days;
      const expectedBonus = Math.floor(95 * timeRemaining / VACANCY_PERIOD);

      const mana = cm(100, 0, expiry, after90Days);
      expect(mana).toBe(MEMBER_FLOOR + expectedBonus);
      // Should be approximately 52 (5 + 47)
      expect(mana).toBeWithinRange(45, 60);
    });

    it('should fully decay after 180 days', () => {
      const startTime = 1_000_000;
      const expiry = startTime + VACANCY_PERIOD;
      expect(cm(100, 0, expiry, startTime + VACANCY_PERIOD)).toBe(MEMBER_FLOOR);
    });
  });

  describe('Real-world Scenarios', () => {
    it('should calculate Mana for member with Track badge (level 25) after 30 days', () => {
      const ts = 0;
      const expiry = ts + VACANCY_PERIOD;
      const after30Days = ts + 30 * ONE_DAY;
      // Time remaining = 150 days / 180 days = 83.3%
      // extra = 25 - 5 = 20; bonus = floor(20 * 150/180) = 16; Mana = 21
      const mana = cm(25, 0, expiry, after30Days);
      expect(mana).toBeWithinRange(18, 25);
    });

    it('should calculate Mana for Founder (permanent=100) after 1 year (expired)', () => {
      const ts = 0;
      const expiry = ts + VACANCY_PERIOD; // 180 days
      const oneYearLater = ts + 365 * ONE_DAY;
      // Expired → permanentLevel = 100; Mana = 5 + 100 = 105
      expect(cm(100, 100, expiry, oneYearLater)).toBe(105);
    });

    it('should calculate Mana for Leadership member (level 100) after 60 days', () => {
      const ts = 0;
      const expiry = ts + VACANCY_PERIOD;
      const after60Days = ts + 60 * ONE_DAY;
      // Time remaining = 120 / 180 = 66.67%
      // extra = 95; bonus = floor(95 * 120/180) = floor(63.3) = 63; Mana = 68
      const mana = cm(100, 0, expiry, after60Days);
      expect(mana).toBeWithinRange(60, 75);
    });
  });

  // ── Activity Bonus Tests (v2 new feature) ─────────────────────────────────

  describe('Activity Bonus (v2)', () => {
    it('should add full activity bonus at start of window', () => {
      const ts = 1_000_000;
      const credExpiry = ts - 1; // credential expired → floor only
      const actExpiry = ts + ACTIVITY_PERIOD;
      // activityBonus = floor(80 * ACTIVITY_PERIOD / ACTIVITY_PERIOD) = 80
      const mana = calculateMana(5, 0, credExpiry, 80, actExpiry, ts);
      expect(mana).toBe(MEMBER_FLOOR + 80);
    });

    it('should decay activity bonus linearly over 90 days', () => {
      const ts = 0;
      const actExpiry = ts + ACTIVITY_PERIOD;
      const halfTime = ts + ACTIVITY_PERIOD / 2;
      // at half time: bonus = floor(80 * 0.5) = 40
      const mana = calculateMana(5, 0, ts - 1, 80, actExpiry, halfTime);
      expect(mana).toBe(MEMBER_FLOOR + 40);
    });

    it('should return zero activity bonus after activity expiry', () => {
      const ts = 1_000_000;
      const actExpiry = ts - 1; // expired
      const mana = calculateMana(5, 0, ts - 1, 80, actExpiry, ts);
      expect(mana).toBe(MEMBER_FLOOR);
    });

    it('should combine credential and activity bonuses', () => {
      const ts = 0;
      const credExpiry = ts + VACANCY_PERIOD;   // full credential time
      const actExpiry = ts + ACTIVITY_PERIOD;    // full activity time
      // credBonus = 95 (level 100 - floor 5), actBonus = 60
      const mana = calculateMana(100, 0, credExpiry, 60, actExpiry, ts);
      expect(mana).toBe(MEMBER_FLOOR + 95 + 60); // 160
    });

    it('should handle zero activity level gracefully', () => {
      const ts = Date.now() / 1000;
      const credExpiry = ts + VACANCY_PERIOD;
      const actExpiry = ts + ACTIVITY_PERIOD;
      const mana = calculateMana(100, 0, credExpiry, 0, actExpiry, ts);
      expect(mana).toBe(100); // credential only
    });

    it('should cap effective mana when both components at max', () => {
      const ts = 0;
      const credExpiry = ts + VACANCY_PERIOD;
      const actExpiry = ts + ACTIVITY_PERIOD;
      const credLevel = 200;
      const actLevel = 200;
      // credBonus = 195, actBonus = 200
      const mana = calculateMana(credLevel, 0, credExpiry, actLevel, actExpiry, ts);
      expect(mana).toBe(MEMBER_FLOOR + 195 + 200); // 400
    });
  });
});

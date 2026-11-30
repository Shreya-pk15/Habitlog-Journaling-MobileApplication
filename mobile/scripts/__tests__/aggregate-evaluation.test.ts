/**
 * Unit tests for aggregate-evaluation.ts
 *
 * All SummaryPayload fixtures below are SYNTHETIC / FAKE data created solely
 * for testing purposes. They do not represent any real tester's journal.
 */

import { aggregateEvaluationSummaries } from '../aggregate-evaluation';
import type { SummaryPayload, CombinedMetrics } from '../aggregate-evaluation';

// ─── FAKE FIXTURES ────────────────────────────────────────────────────────────

/** FAKE tester A: active journaller, mostly accepts AI moods */
const FAKE_TESTER_A: SummaryPayload = {
  appVersion: '1.0.0',
  generatedAt: '2026-01-10T12:00:00.000Z',
  totalDaysWithEntries: 10,
  totalEntriesCount: 15,
  aiSuggestions: {
    acceptedCount: 8,
    changedCount: 2,
    totalSuggested: 10,
    agreementRatePercent: 80,
  },
  reflections: {
    totalRated: 2,
    averageRating: 4.5,
  },
  askAnswers: {
    totalRated: 4,
    thumbsUpCount: 3,
    thumbsDownCount: 1,
    unsupportedFlagCount: 1,
  },
};

/** FAKE tester B: light user, changes AI moods often */
const FAKE_TESTER_B: SummaryPayload = {
  appVersion: '1.0.0',
  generatedAt: '2026-01-10T12:30:00.000Z',
  totalDaysWithEntries: 5,
  totalEntriesCount: 6,
  aiSuggestions: {
    acceptedCount: 2,
    changedCount: 4,
    totalSuggested: 6,
    agreementRatePercent: 33,
  },
  reflections: {
    totalRated: 1,
    averageRating: 3,
  },
  askAnswers: {
    totalRated: 2,
    thumbsUpCount: 1,
    thumbsDownCount: 1,
    unsupportedFlagCount: 0,
  },
};

/** FAKE tester C: used reflections but never rated Ask answers */
const FAKE_TESTER_C: SummaryPayload = {
  appVersion: '1.0.1',
  generatedAt: '2026-01-11T08:00:00.000Z',
  totalDaysWithEntries: 7,
  totalEntriesCount: 9,
  aiSuggestions: {
    acceptedCount: 5,
    changedCount: 0,
    totalSuggested: 5,
    agreementRatePercent: 100,
  },
  reflections: {
    totalRated: 0,
    averageRating: null,
  },
  askAnswers: {
    totalRated: 0,
    thumbsUpCount: 0,
    thumbsDownCount: 0,
    unsupportedFlagCount: 0,
  },
};

// ─── TESTS ────────────────────────────────────────────────────────────────────

describe('aggregateEvaluationSummaries', () => {
  test('returns all-zero result for an empty array', () => {
    const result = aggregateEvaluationSummaries([]);
    expect(result.totalTesters).toBe(0);
    expect(result.totalEntries).toBe(0);
    expect(result.meanDaysWithEntries).toBe(0);
    expect(result.meanEntriesPerTester).toBe(0);
    expect(result.aiMoodStats.totalAccepted).toBe(0);
    expect(result.aiMoodStats.totalChanged).toBe(0);
    expect(result.aiMoodStats.overallAgreementRatePercent).toBe(0);
    expect(result.reflectionStats.totalRated).toBe(0);
    expect(result.reflectionStats.meanRating).toBeNull();
    expect(result.askStats.totalRated).toBe(0);
    expect(result.askStats.thumbsUpPercent).toBe(0);
    expect(result.askStats.thumbsDownPercent).toBe(0);
    expect(result.askStats.unsupportedFlagPercent).toBe(0);
  });

  test('correctly aggregates a single tester (FAKE_TESTER_A)', () => {
    const result = aggregateEvaluationSummaries([FAKE_TESTER_A]);
    expect(result.totalTesters).toBe(1);
    expect(result.totalEntries).toBe(15);
    expect(result.meanDaysWithEntries).toBe(10.0);
    expect(result.meanEntriesPerTester).toBe(15.0);
    expect(result.aiMoodStats.totalAccepted).toBe(8);
    expect(result.aiMoodStats.totalChanged).toBe(2);
    expect(result.aiMoodStats.overallAgreementRatePercent).toBe(80);
    expect(result.reflectionStats.totalRated).toBe(2);
    expect(result.reflectionStats.meanRating).toBe(4.5);
    expect(result.askStats.totalRated).toBe(4);
    expect(result.askStats.thumbsUpPercent).toBe(75);  // 3/4
    expect(result.askStats.thumbsDownPercent).toBe(25); // 1/4
    expect(result.askStats.unsupportedFlagPercent).toBe(25); // 1/4
  });

  test('correctly combines two testers (A + B)', () => {
    const result = aggregateEvaluationSummaries([FAKE_TESTER_A, FAKE_TESTER_B]);
    expect(result.totalTesters).toBe(2);
    expect(result.totalEntries).toBe(21); // 15 + 6
    expect(result.meanDaysWithEntries).toBe(7.5); // (10+5)/2
    expect(result.meanEntriesPerTester).toBe(10.5); // 21/2
    // AI: accepted 8+2=10, changed 2+4=6, total evaluated=16
    expect(result.aiMoodStats.totalAccepted).toBe(10);
    expect(result.aiMoodStats.totalChanged).toBe(6);
    expect(result.aiMoodStats.overallAgreementRatePercent).toBe(63); // round(10/16*100)
    // Reflections: A rated 2 avg 4.5 (sum=9.0), B rated 1 avg 3 (sum=3), total=12, rated=3
    expect(result.reflectionStats.totalRated).toBe(3);
    expect(result.reflectionStats.meanRating).toBe(4.0); // 12/3
    // Ask: 4+2=6 total, thumbsUp=3+1=4, thumbsDown=1+1=2, unsupported=1+0=1
    expect(result.askStats.totalRated).toBe(6);
    expect(result.askStats.thumbsUpPercent).toBe(67); // round(4/6*100)
    expect(result.askStats.thumbsDownPercent).toBe(33); // round(2/6*100)
    expect(result.askStats.unsupportedFlagPercent).toBe(17); // round(1/6*100)
  });

  test('handles tester with null averageRating (FAKE_TESTER_C) — does not count in reflection mean', () => {
    const result = aggregateEvaluationSummaries([FAKE_TESTER_C]);
    expect(result.reflectionStats.totalRated).toBe(0);
    expect(result.reflectionStats.meanRating).toBeNull();
    // AI: 5 accepted, 0 changed → 100%
    expect(result.aiMoodStats.overallAgreementRatePercent).toBe(100);
  });

  test('combines A + B + C correctly for AI and entry totals', () => {
    const result = aggregateEvaluationSummaries([FAKE_TESTER_A, FAKE_TESTER_B, FAKE_TESTER_C]);
    expect(result.totalTesters).toBe(3);
    expect(result.totalEntries).toBe(30); // 15+6+9
    // AI: accepted=8+2+5=15, changed=2+4+0=6, total=21
    expect(result.aiMoodStats.totalAccepted).toBe(15);
    expect(result.aiMoodStats.totalChanged).toBe(6);
    expect(result.aiMoodStats.overallAgreementRatePercent).toBe(71); // round(15/21*100)
  });

  test('exported object contains no text-content fields', () => {
    const result = aggregateEvaluationSummaries([FAKE_TESTER_A]);
    const keys = Object.keys(result);
    const FORBIDDEN_KEYS = ['text', 'body', 'content', 'question', 'entry', 'message'];
    for (const forbidden of FORBIDDEN_KEYS) {
      expect(keys).not.toContain(forbidden);
    }
    // Recursively check nested keys
    const allKeys: string[] = [];
    function collectKeys(obj: unknown): void {
      if (obj && typeof obj === 'object') {
        for (const k of Object.keys(obj as Record<string, unknown>)) {
          allKeys.push(k);
          collectKeys((obj as Record<string, unknown>)[k]);
        }
      }
    }
    collectKeys(result);
    for (const forbidden of FORBIDDEN_KEYS) {
      expect(allKeys).not.toContain(forbidden);
    }
  });

  test('agrees-rate is 0 when no moods were evaluated (zero suggested)', () => {
    const zeroSuggestions: SummaryPayload = {
      ...FAKE_TESTER_A,
      aiSuggestions: { acceptedCount: 0, changedCount: 0, totalSuggested: 0, agreementRatePercent: 0 },
    };
    const result = aggregateEvaluationSummaries([zeroSuggestions]);
    expect(result.aiMoodStats.overallAgreementRatePercent).toBe(0);
  });
});


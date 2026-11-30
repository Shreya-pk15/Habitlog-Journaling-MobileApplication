import {
  currentStreak,
  longestStreak,
  getEntriesPerDay,
  getMoodPerDay,
  daysBetween,
  computePeriodStats,
  comparePeriods,
} from '../stats';

describe('stats utilities', () => {
  describe('daysBetween', () => {
    test('calculates diff accurately across months and leap years', () => {
      expect(daysBetween('2024-02-28', '2024-03-01')).toBe(2); // 2024 is leap year (Feb 29)
      expect(daysBetween('2023-02-28', '2023-03-01')).toBe(1); // 2023 not leap year
      expect(daysBetween('2026-10-30', '2026-10-30')).toBe(0);
      expect(daysBetween('2026-10-29', '2026-10-30')).toBe(1);
      expect(daysBetween('2026-10-30', '2026-10-29')).toBe(-1);
    });
  });

  describe('currentStreak', () => {
    const today = new Date(2026, 9, 30); // 2026-10-30

    test('returns 0 for empty data', () => {
      expect(currentStreak([], today)).toBe(0);
    });

    test('counts today and consecutive previous days', () => {
      const entries = [
        { entry_date: '2026-10-30' },
        { entry_date: '2026-10-29' },
        { entry_date: '2026-10-28' },
      ];
      expect(currentStreak(entries, today)).toBe(3);
    });

    test('counts yesterday and consecutive previous days if today has no entry yet', () => {
      const entries = [
        { entry_date: '2026-10-29' },
        { entry_date: '2026-10-28' },
        { entry_date: '2026-10-27' },
      ];
      expect(currentStreak(entries, today)).toBe(3);
    });

    test('returns 0 if neither today nor yesterday has an entry (gap)', () => {
      const entries = [
        { entry_date: '2026-10-28' },
        { entry_date: '2026-10-27' },
      ];
      expect(currentStreak(entries, today)).toBe(0);
    });

    test('handles multiple entries on the same day without duplicating streak', () => {
      const entries = [
        { entry_date: '2026-10-30' },
        { entry_date: '2026-10-30' },
        { entry_date: '2026-10-29' },
      ];
      expect(currentStreak(entries, today)).toBe(2);
    });

    test('breaks streak on internal date gaps', () => {
      const entries = [
        { entry_date: '2026-10-30' },
        { entry_date: '2026-10-29' },
        // missing 10-28
        { entry_date: '2026-10-27' },
        { entry_date: '2026-10-26' },
      ];
      expect(currentStreak(entries, today)).toBe(2);
    });
  });

  describe('longestStreak', () => {
    test('returns 0 for empty data', () => {
      expect(longestStreak([])).toBe(0);
    });

    test('returns 1 for a single entry', () => {
      expect(longestStreak([{ entry_date: '2026-10-15' }])).toBe(1);
    });

    test('finds longest streak across time with gaps', () => {
      const entries = [
        { entry_date: '2026-09-01' },
        { entry_date: '2026-09-02' },
        { entry_date: '2026-09-03' },
        { entry_date: '2026-09-04' },
        // gap
        { entry_date: '2026-09-10' },
        { entry_date: '2026-09-11' },
        // gap
        { entry_date: '2026-09-20' },
      ];
      expect(longestStreak(entries)).toBe(4);
    });

    test('handles unsorted and duplicated dates correctly', () => {
      const entries = [
        { entry_date: '2026-09-02' },
        { entry_date: '2026-09-01' },
        { entry_date: '2026-09-02' },
        { entry_date: '2026-09-03' },
      ];
      expect(longestStreak(entries)).toBe(3);
    });
  });

  describe('getEntriesPerDay', () => {
    test('accurately counts entries per date', () => {
      const entries = [
        { entry_date: '2026-10-30', created_at: 100 },
        { entry_date: '2026-10-30', created_at: 200 },
        { entry_date: '2026-10-29', created_at: 300 },
      ];
      expect(getEntriesPerDay(entries)).toEqual({
        '2026-10-30': 2,
        '2026-10-29': 1,
      });
    });
  });

  describe('getMoodPerDay', () => {
    test('uses the most recent mood if multiple exist on the same date', () => {
      const entries = [
        { entry_date: '2026-10-30', created_at: 100, mood: 'sad' as const },
        { entry_date: '2026-10-30', created_at: 200, mood: 'happy' as const },
        { entry_date: '2026-10-30', created_at: 300, mood: null },
        { entry_date: '2026-10-29', created_at: 50, mood: 'calm' as const },
      ];
      expect(getMoodPerDay(entries)).toEqual({
        '2026-10-30': 'happy',
        '2026-10-29': 'calm',
      });
    });
  });

  describe('computePeriodStats & comparePeriods', () => {
    test('accurately aggregates mood counts, percentages, and top tags', () => {
      const entries = [
        { entry_date: '2026-10-01', created_at: 10, mood: 'calm' as const, tags: ['work', 'focus'] },
        { entry_date: '2026-10-02', created_at: 20, mood: 'calm' as const, tags: ['work'] },
        { entry_date: '2026-10-03', created_at: 30, mood: 'happy' as const, tags: ['friends'] },
        { entry_date: '2026-10-04', created_at: 40, mood: 'happy' as const, tags: ['friends'] },
      ];

      const stats = computePeriodStats(entries, '2026-10-01', '2026-10-05', 'Early Oct');
      expect(stats.totalEntries).toBe(4);
      expect(stats.moodCounts.calm).toBe(2);
      expect(stats.moodCounts.happy).toBe(2);
      expect(stats.moodPercentages.calm).toBe(50);
      expect(stats.moodPercentages.happy).toBe(50);
      expect(stats.topTags[0].tag).toBe('work');
      expect(stats.topTags[0].count).toBe(2);
    });

    test('compares two periods and calculates deltas correctly', () => {
      const periodAEntries = [
        { entry_date: '2026-09-01', created_at: 10, mood: 'stressed' as const },
        { entry_date: '2026-09-02', created_at: 20, mood: 'stressed' as const },
      ];
      const periodBEntries = [
        { entry_date: '2026-10-01', created_at: 10, mood: 'calm' as const },
        { entry_date: '2026-10-02', created_at: 20, mood: 'happy' as const },
        { entry_date: '2026-10-03', created_at: 30, mood: 'happy' as const },
      ];

      const statsA = computePeriodStats(periodAEntries, '2026-09-01', '2026-09-30', 'September');
      const statsB = computePeriodStats(periodBEntries, '2026-10-01', '2026-10-31', 'October');

      const comparison = comparePeriods(statsA, statsB);
      expect(comparison.entryCountDelta).toBe(1); // 3 - 2

      const stressedChange = comparison.moodShareChanges.find((m) => m.mood === 'stressed');
      expect(stressedChange?.shareA).toBe(100);
      expect(stressedChange?.shareB).toBe(0);
      expect(stressedChange?.deltaPercentage).toBe(-100);

      const happyChange = comparison.moodShareChanges.find((m) => m.mood === 'happy');
      expect(happyChange?.shareA).toBe(0);
      expect(happyChange?.shareB).toBe(67);
      expect(happyChange?.deltaPercentage).toBe(67);
    });
  });
});


import { Mood } from '../types';
import { toDateKey } from './dates';

export interface EntryLike {
  entry_date: string; // 'YYYY-MM-DD'
  created_at: number; // ms timestamp
  mood?: Mood | null;
}

/**
 * Returns a mapping of entry_date ('YYYY-MM-DD') -> count of entries on that date.
 */
export function getEntriesPerDay(entries: readonly EntryLike[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const entry of entries) {
    if (!entry.entry_date) continue;
    counts[entry.entry_date] = (counts[entry.entry_date] ?? 0) + 1;
  }
  return counts;
}

/**
 * Returns a mapping of entry_date ('YYYY-MM-DD') -> most recent mood for that date.
 * If multiple entries exist on the same date, uses the one with the highest created_at
 * that has a non-null mood.
 */
export function getMoodPerDay(entries: readonly EntryLike[]): Record<string, Mood> {
  const sorted = [...entries].sort((a, b) => a.created_at - b.created_at);
  const moods: Record<string, Mood> = {};

  for (const entry of sorted) {
    if (!entry.entry_date) continue;
    if (entry.mood) {
      moods[entry.entry_date] = entry.mood;
    }
  }

  return moods;
}

/**
 * Helper to compute consecutive day difference between two 'YYYY-MM-DD' keys.
 * Safely parses year, month (0-indexed), date at local midnight (12:00 to avoid DST jitter).
 */
export function daysBetween(dateStrA: string, dateStrB: string): number {
  const [yA, mA, dA] = dateStrA.split('-').map(Number);
  const [yB, mB, dB] = dateStrB.split('-').map(Number);
  const utcA = Date.UTC(yA, mA - 1, dA);
  const utcB = Date.UTC(yB, mB - 1, dB);
  return Math.round((utcB - utcA) / (1000 * 60 * 60 * 24));
}

/**
 * Calculates the current streak in days.
 * An active streak counts today if today has an entry, OR yesterday if today has no entry yet.
 * If neither today nor yesterday has an entry, streak is 0.
 *
 * @param entries Array of entries with entry_date
 * @param referenceDate Optional current Date (defaults to new Date())
 */
export function currentStreak(
  entries: readonly { entry_date: string }[],
  referenceDate: Date = new Date()
): number {
  const uniqueDates = Array.from(
    new Set(entries.map((e) => e.entry_date).filter(Boolean))
  ).sort();

  if (uniqueDates.length === 0) return 0;

  const todayKey = toDateKey(referenceDate);
  const yesterday = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() - 1
  );
  const yesterdayKey = toDateKey(yesterday);

  // Check if today or yesterday has an entry
  const hasToday = uniqueDates.includes(todayKey);
  const hasYesterday = uniqueDates.includes(yesterdayKey);

  if (!hasToday && !hasYesterday) {
    return 0;
  }

  // Work backwards from the anchor date (today if present, else yesterday)
  const anchorKey = hasToday ? todayKey : yesterdayKey;
  let streak = 0;
  let currentKey = anchorKey;

  const dateSet = new Set(uniqueDates);

  while (dateSet.has(currentKey)) {
    streak += 1;
    const [y, m, d] = currentKey.split('-').map(Number);
    const prev = new Date(y, m - 1, d - 1);
    currentKey = toDateKey(prev);
  }

  return streak;
}

/**
 * Calculates the longest streak of consecutive days with at least one entry across all time.
 */
export function longestStreak(entries: readonly { entry_date: string }[]): number {
  const uniqueDates = Array.from(
    new Set(entries.map((e) => e.entry_date).filter(Boolean))
  ).sort();

  if (uniqueDates.length === 0) return 0;

  let maxStreak = 1;
  let current = 1;

  for (let i = 1; i < uniqueDates.length; i++) {
    const diff = daysBetween(uniqueDates[i - 1], uniqueDates[i]);
    if (diff === 1) {
      current += 1;
      if (current > maxStreak) {
        maxStreak = current;
      }
    } else if (diff > 1) {
      current = 1;
    }
  }

  return maxStreak;
}

/* ==================== AGGREGATIONS & COMPARISONS ==================== */

export interface PeriodStats {
  periodName: string;
  startDate: string;
  endDate: string;
  totalEntries: number;
  moodCounts: Record<Mood, number>;
  moodPercentages: Record<Mood, number>;
  topTags: { tag: string; count: number }[];
  entries: readonly EntryLike[];
}

export function computePeriodStats(
  entries: readonly (EntryLike & { tags?: string[] })[],
  startDate: string,
  endDate: string,
  periodName: string
): PeriodStats {
  const filtered = entries.filter(
    (e) => e.entry_date >= startDate && e.entry_date <= endDate
  );

  const moodCounts: Record<Mood, number> = {
    happy: 0,
    calm: 0,
    sad: 0,
    anxious: 0,
    stressed: 0,
    frustrated: 0,
    mixed: 0,
    unclear: 0,
  };

  let totalMoodEntries = 0;
  const tagCounts: Record<string, number> = {};

  for (const entry of filtered) {
    if (entry.mood && moodCounts[entry.mood] !== undefined) {
      moodCounts[entry.mood] += 1;
      totalMoodEntries += 1;
    }
    if (entry.tags) {
      for (const t of entry.tags) {
        tagCounts[t] = (tagCounts[t] ?? 0) + 1;
      }
    }
  }

  const moodPercentages: Record<Mood, number> = {
    happy: 0,
    calm: 0,
    sad: 0,
    anxious: 0,
    stressed: 0,
    frustrated: 0,
    mixed: 0,
    unclear: 0,
  };

  if (totalMoodEntries > 0) {
    (Object.keys(moodCounts) as Mood[]).forEach((m) => {
      moodPercentages[m] = Math.round((moodCounts[m] / totalMoodEntries) * 100);
    });
  }

  const topTags = Object.entries(tagCounts)
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return {
    periodName,
    startDate,
    endDate,
    totalEntries: filtered.length,
    moodCounts,
    moodPercentages,
    topTags,
    entries: filtered,
  };
}

export interface PeriodComparison {
  periodA: PeriodStats;
  periodB: PeriodStats;
  entryCountDelta: number; // periodB - periodA
  moodShareChanges: {
    mood: Mood;
    deltaPercentage: number;
    shareA: number;
    shareB: number;
  }[];
}

export function comparePeriods(
  periodA: PeriodStats,
  periodB: PeriodStats
): PeriodComparison {
  const entryCountDelta = periodB.totalEntries - periodA.totalEntries;

  const moodShareChanges = (
    Object.keys(periodA.moodPercentages) as Mood[]
  ).map((m) => {
    const shareA = periodA.moodPercentages[m];
    const shareB = periodB.moodPercentages[m];
    return {
      mood: m,
      shareA,
      shareB,
      deltaPercentage: shareB - shareA,
    };
  });

  return {
    periodA,
    periodB,
    entryCountDelta,
    moodShareChanges,
  };
}


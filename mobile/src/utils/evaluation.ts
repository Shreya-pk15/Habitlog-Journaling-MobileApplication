import { getDatabase } from '../db/index';
import { getEntriesPerDay } from './stats';
import { listMetricEvents } from '../db/entries';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

export interface EvaluationSummary {
  appVersion: string;
  generatedAt: string;
  totalDaysWithEntries: number;
  totalEntriesCount: number;
  aiSuggestions: {
    acceptedCount: number;
    changedCount: number;
    totalSuggested: number;
    agreementRatePercent: number;
  };
  reflections: {
    totalRated: number;
    averageRating: number | null;
  };
  askAnswers: {
    totalRated: number;
    thumbsUpCount: number;
    thumbsDownCount: number;
    unsupportedFlagCount: number;
  };
}

export async function computeEvaluationSummary(): Promise<EvaluationSummary> {
  const db = await getDatabase();

  // 1. Days with entries & total entries
  const entryRows = await db.getAllAsync<{ id: string; entry_date: string; created_at: number }>(
    'SELECT id, entry_date, created_at FROM entries;'
  );
  const totalEntriesCount = entryRows.length;
  const entriesPerDay = getEntriesPerDay(entryRows);
  const totalDaysWithEntries = Object.keys(entriesPerDay).length;

  // 2. Metrics events
  const events = await listMetricEvents(db);

  let acceptedCount = 0;
  let changedCount = 0;
  let suggestedCount = 0;

  const reflectionRatings: number[] = [];
  let thumbsUpCount = 0;
  let thumbsDownCount = 0;
  let unsupportedFlagCount = 0;

  for (const ev of events) {
    let meta: any = {};
    try {
      meta = JSON.parse(ev.meta);
    } catch {}

    switch (ev.type) {
      case 'ai_mood_suggested':
        suggestedCount++;
        break;
      case 'ai_mood_accepted':
        acceptedCount++;
        break;
      case 'ai_mood_changed':
        changedCount++;
        break;
      case 'reflection_rated':
        if (typeof meta.rating === 'number' && meta.rating >= 1 && meta.rating <= 5) {
          reflectionRatings.push(meta.rating);
        }
        break;
      case 'ask_answer_rated':
        if (meta.rating === 1) thumbsUpCount++;
        else if (meta.rating === -1) thumbsDownCount++;
        if (meta.flagUnsupported) unsupportedFlagCount++;
        break;
    }
  }

  const totalEvaluatedMoods = acceptedCount + changedCount;
  const agreementRatePercent =
    totalEvaluatedMoods > 0 ? Math.round((acceptedCount / totalEvaluatedMoods) * 100) : 0;

  const averageRating =
    reflectionRatings.length > 0
      ? Number(
          (
            reflectionRatings.reduce((sum, r) => sum + r, 0) / reflectionRatings.length
          ).toFixed(2)
        )
      : null;

  return {
    appVersion: '1.0.0',
    generatedAt: new Date().toISOString(),
    totalDaysWithEntries,
    totalEntriesCount,
    aiSuggestions: {
      acceptedCount,
      changedCount,
      totalSuggested: suggestedCount,
      agreementRatePercent,
    },
    reflections: {
      totalRated: reflectionRatings.length,
      averageRating,
    },
    askAnswers: {
      totalRated: thumbsUpCount + thumbsDownCount,
      thumbsUpCount,
      thumbsDownCount,
      unsupportedFlagCount,
    },
  };
}

export async function shareEvaluationSummary(summary: EvaluationSummary): Promise<void> {
  const dateStr = new Date().toISOString().slice(0, 10);
  const jsonPath = `${FileSystem.cacheDirectory}habitlog-eval-summary-${dateStr}.json`;
  await FileSystem.writeAsStringAsync(jsonPath, JSON.stringify(summary, null, 2));

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('Sharing is not available on this device.');
  }

  await Sharing.shareAsync(jsonPath, {
    mimeType: 'application/json',
    dialogTitle: 'Export evaluation summary',
    UTI: 'public.json',
  });
}


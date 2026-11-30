/**
 * Aggregate evaluation tool for Habitlog AI research mode.
 * Reads multiple evaluation summary JSON files and outputs aggregated metrics.
 */

export interface SummaryPayload {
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

export interface CombinedMetrics {
  totalTesters: number;
  meanDaysWithEntries: number;
  totalEntries: number;
  meanEntriesPerTester: number;
  aiMoodStats: {
    totalAccepted: number;
    totalChanged: number;
    overallAgreementRatePercent: number;
  };
  reflectionStats: {
    totalRated: number;
    meanRating: number | null;
  };
  askStats: {
    totalRated: number;
    thumbsUpPercent: number;
    thumbsDownPercent: number;
    unsupportedFlagPercent: number;
  };
}

export function aggregateEvaluationSummaries(summaries: SummaryPayload[]): CombinedMetrics {
  if (summaries.length === 0) {
    return {
      totalTesters: 0,
      meanDaysWithEntries: 0,
      totalEntries: 0,
      meanEntriesPerTester: 0,
      aiMoodStats: {
        totalAccepted: 0,
        totalChanged: 0,
        overallAgreementRatePercent: 0,
      },
      reflectionStats: {
        totalRated: 0,
        meanRating: null,
      },
      askStats: {
        totalRated: 0,
        thumbsUpPercent: 0,
        thumbsDownPercent: 0,
        unsupportedFlagPercent: 0,
      },
    };
  }

  const totalTesters = summaries.length;
  const totalDays = summaries.reduce((acc, s) => acc + s.totalDaysWithEntries, 0);
  const totalEntries = summaries.reduce((acc, s) => acc + s.totalEntriesCount, 0);

  let totalAccepted = 0;
  let totalChanged = 0;

  let totalReflectionRated = 0;
  let weightedRatingSum = 0;

  let totalAskRated = 0;
  let totalThumbsUp = 0;
  let totalThumbsDown = 0;
  let totalUnsupportedFlags = 0;

  for (const s of summaries) {
    totalAccepted += s.aiSuggestions.acceptedCount;
    totalChanged += s.aiSuggestions.changedCount;

    if (s.reflections.averageRating !== null && s.reflections.totalRated > 0) {
      totalReflectionRated += s.reflections.totalRated;
      weightedRatingSum += s.reflections.averageRating * s.reflections.totalRated;
    }

    totalAskRated += s.askAnswers.totalRated;
    totalThumbsUp += s.askAnswers.thumbsUpCount;
    totalThumbsDown += s.askAnswers.thumbsDownCount;
    totalUnsupportedFlags += s.askAnswers.unsupportedFlagCount;
  }

  const evaluatedMoods = totalAccepted + totalChanged;
  const overallAgreementRatePercent =
    evaluatedMoods > 0 ? Math.round((totalAccepted / evaluatedMoods) * 100) : 0;

  const meanRating =
    totalReflectionRated > 0 ? Number((weightedRatingSum / totalReflectionRated).toFixed(2)) : null;

  return {
    totalTesters,
    meanDaysWithEntries: Number((totalDays / totalTesters).toFixed(1)),
    totalEntries,
    meanEntriesPerTester: Number((totalEntries / totalTesters).toFixed(1)),
    aiMoodStats: {
      totalAccepted,
      totalChanged,
      overallAgreementRatePercent,
    },
    reflectionStats: {
      totalRated: totalReflectionRated,
      meanRating,
    },
    askStats: {
      totalRated: totalAskRated,
      thumbsUpPercent: totalAskRated > 0 ? Math.round((totalThumbsUp / totalAskRated) * 100) : 0,
      thumbsDownPercent: totalAskRated > 0 ? Math.round((totalThumbsDown / totalAskRated) * 100) : 0,
      unsupportedFlagPercent:
        totalAskRated > 0 ? Math.round((totalUnsupportedFlags / totalAskRated) * 100) : 0,
    },
  };
}


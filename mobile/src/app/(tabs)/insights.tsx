import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '../../components/ui/Screen';
import { AppText } from '../../components/ui/AppText';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { ConsentModal } from '../../components/ui/ConsentModal';
import {
  MoodTrendChart,
  MoodDistributionBars,
  ThemeFrequencyBars,
  getMoodScore,
} from '../../components/insights/Charts';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing } from '../../theme/tokens';
import { useEntries } from '../../db/EntriesContext';
import { toDateKey } from '../../utils/dates';
import {
  computePeriodStats,
  comparePeriods,
  PeriodStats,
  PeriodComparison,
} from '../../utils/stats';
import {
  getInsightsCache,
  saveInsightsCache,
  getSetting,
  setSetting,
  logMetricEvent,
} from '../../db/entries';
import {
  computeContentHash,
  requestBatchThemes,
  requestPeriodReflection,
  ThemeResult,
  ReflectionResult,
} from '../../utils/apiClient';
import { MOOD_EMOJIS, MOOD_LABELS } from '../../constants/moods';

type Range = 'week' | 'month' | 'compare';

const OPTIONS = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'compare', label: 'Compare' },
] as const;

export default function InsightsScreen() {
  const { colors } = useTheme();
  const { entries } = useEntries();
  const [range, setRange] = useState<Range>('week');

  const [aiConsent, setAiConsent] = useState(false);
  const [showConsentModal, setShowConsentModal] = useState(false);

  // Cache state
  const [cachedReflection, setCachedReflection] = useState<ReflectionResult | null>(null);
  const [cachedThemes, setCachedThemes] = useState<ThemeResult[]>([]);
  const [reflectionRating, setReflectionRating] = useState<number | null>(null);
  const [isLoadingAI, setIsLoadingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Check consent status
  useEffect(() => {
    getSetting('ai_consent')
      .then((val) => setAiConsent(val === 'granted'))
      .catch(() => {});
  }, []);

  const now = useMemo(() => new Date(), []);

  // Compute period boundaries
  const { currentStats, previousStats, trendData } = useMemo(() => {
    if (range === 'week') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
      const startKey = toDateKey(start);
      const endKey = toDateKey(now);

      const prevStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13);
      const prevEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);

      const cur = computePeriodStats(entries, startKey, endKey, 'Past 7 Days');
      const prev = computePeriodStats(entries, toDateKey(prevStart), toDateKey(prevEnd), 'Previous 7 Days');

      // 7-day trend
      const trend = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const k = toDateKey(d);
        const dayEntries = entries.filter((e) => e.entry_date === k);
        const dayMood = dayEntries.length > 0 ? dayEntries[dayEntries.length - 1].mood : null;
        trend.push({
          date: k,
          label: d.toLocaleDateString(undefined, { weekday: 'narrow' }),
          score: getMoodScore(dayMood),
        });
      }

      return { currentStats: cur, previousStats: prev, trendData: trend };
    } else {
      // Month
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
      const startKey = toDateKey(start);
      const endKey = toDateKey(now);

      const prevStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 59);
      const prevEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30);

      const cur = computePeriodStats(entries, startKey, endKey, 'Past 30 Days');
      const prev = computePeriodStats(entries, toDateKey(prevStart), toDateKey(prevEnd), 'Previous 30 Days');

      // 6 intervals for 30 days
      const trend = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i * 5);
        const k = toDateKey(d);
        const dayEntries = entries.filter((e) => e.entry_date === k);
        const dayMood = dayEntries.length > 0 ? dayEntries[dayEntries.length - 1].mood : null;
        trend.push({
          date: k,
          label: `${d.getDate()}`,
          score: getMoodScore(dayMood),
        });
      }

      return { currentStats: cur, previousStats: prev, trendData: trend };
    }
  }, [entries, now, range]);

  const comparison: PeriodComparison = useMemo(() => {
    return comparePeriods(previousStats, currentStats);
  }, [previousStats, currentStats]);

  // Aggregate content hash to invalidate AI cache when period entries change
  const currentPeriodHash = useMemo(() => {
    const raw = currentStats.entries
      .map((e) => `${e.entry_date}:${(e as any).title || ''}:${(e as any).body || ''}`)
      .join('___');
    return computeContentHash(range, raw);
  }, [currentStats.entries, range]);

  // Load cached AI insights
  const loadCachedInsights = async () => {
    if (range === 'compare') return;
    const periodType = range === 'week' ? 'week' : 'month';
    const periodStart = currentStats.startDate;

    const [cachedRefl, cachedTh] = await Promise.all([
      getInsightsCache<ReflectionResult>(periodType, periodStart, 'reflection'),
      getInsightsCache<ThemeResult[]>(periodType, periodStart, 'themes'),
    ]);

    if (cachedRefl && cachedRefl.contentHash === currentPeriodHash) {
      setCachedReflection(cachedRefl.payload);
    } else {
      setCachedReflection(null);
    }

    if (cachedTh && cachedTh.contentHash === currentPeriodHash) {
      setCachedThemes(cachedTh.payload);
    } else {
      setCachedThemes([]);
    }
  };

  useEffect(() => {
    loadCachedInsights();
  }, [currentPeriodHash, range]);

  // Fetch or regenerate AI insights
  const handleGenerateAI = async (force = false) => {
    if (!aiConsent) {
      setShowConsentModal(true);
      return;
    }

    if (currentStats.totalEntries < 2) {
      Alert.alert('Not enough entries', 'Please write at least 2 entries in this period to generate AI insights.');
      return;
    }

    const periodType = range === 'week' ? 'week' : 'month';
    const periodStart = currentStats.startDate;

    setIsLoadingAI(true);
    setAiError(null);

    try {
      const summaries = currentStats.entries.map((e: any) =>
        e.ai_analysis?.summary || e.title || e.body.slice(0, 150)
      );

      // Reflection call
      const reflRes = await requestPeriodReflection({
        periodName: currentStats.periodName,
        totalEntries: currentStats.totalEntries,
        moodCounts: currentStats.moodCounts,
        topTags: currentStats.topTags.map((t) => t.tag),
        summaries: summaries.slice(0, 15),
      });

      setCachedReflection(reflRes.reflection);
      await saveInsightsCache(periodType, periodStart, 'reflection', reflRes.reflection, currentPeriodHash);
      setReflectionRating(null);
      await logMetricEvent('reflection_viewed', { periodType });

      // Themes call
      const themeEntries = currentStats.entries.slice(0, 20).map((e: any) => ({
        id: e.id,
        date: e.entry_date,
        summary: e.ai_analysis?.summary || e.title || e.body.slice(0, 150),
      }));

      const themesRes = await requestBatchThemes(themeEntries);
      setCachedThemes(themesRes.themes);
      await saveInsightsCache(periodType, periodStart, 'themes', themesRes.themes, currentPeriodHash);
    } catch (err: any) {
      setAiError(err?.message || 'Failed to generate AI insights.');
    } finally {
      setIsLoadingAI(false);
    }
  };

  const handleConsentAccept = async () => {
    setShowConsentModal(false);
    setAiConsent(true);
    await setSetting('ai_consent', 'granted');
    await handleGenerateAI();
  };

  const themeBarData = useMemo(() => {
    return cachedThemes.map((t) => ({
      theme: t.theme,
      count: t.entryIds.length,
      note: t.note,
    }));
  }, [cachedThemes]);

  return (
    <Screen>
      <AppText variant="display" accessibilityRole="header">
        Insights
      </AppText>
      <SegmentedControl options={OPTIONS} value={range} onChange={setRange} />

      {range === 'compare' ? (
        <ScrollView contentContainerStyle={{ gap: spacing.lg, paddingBottom: 100 }}>
          {currentStats.totalEntries === 0 && previousStats.totalEntries === 0 ? (
            <Card>
              <EmptyState
                icon="stats-chart-outline"
                title="Nothing to compare yet"
                body="Once you have written entries across two consecutive periods, comparison charts will show up here."
              />
            </Card>
          ) : (
            <>
              {/* Entries count diff card */}
              <Card style={{ gap: spacing.md }}>
                <AppText variant="heading">Entry Frequency</AppText>
                <AppText variant="caption" tone="muted">
                  Compares how many journal entries you wrote in the previous period versus the current one.
                </AppText>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View>
                    <AppText variant="caption" tone="muted">{previousStats.periodName}</AppText>
                    <AppText variant="title">{previousStats.totalEntries} entries</AppText>
                  </View>
                  <Ionicons name="arrow-forward" size={20} color={colors.inkFaint} />
                  <View>
                    <AppText variant="caption" tone="muted">{currentStats.periodName}</AppText>
                    <AppText variant="title">{currentStats.totalEntries} entries</AppText>
                  </View>
                </View>
                <AppText variant="caption" tone="accent" style={{ fontWeight: '600' }}>
                  {comparison.entryCountDelta >= 0
                    ? `+${comparison.entryCountDelta} more entries than prior period`
                    : `${comparison.entryCountDelta} fewer entries than prior period`}
                </AppText>
              </Card>

              {/* Mood share comparison */}
              <Card style={{ gap: spacing.md }}>
                <AppText variant="heading">Mood Share Changes</AppText>
                <AppText variant="caption" tone="muted">
                  Shows how the percentage of each emotion shifted from the previous period to this one.
                </AppText>
                <View style={{ gap: spacing.sm }}>
                  {comparison.moodShareChanges
                    .filter((m) => m.shareA > 0 || m.shareB > 0)
                    .map((item) => (
                      <View key={item.mood} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                          <View
                            style={{
                              width: 10,
                              height: 10,
                              borderRadius: 5,
                              backgroundColor: colors.mood[item.mood],
                            }}
                          />
                          <AppText variant="bodySmall" style={{ fontWeight: '600' }}>
                            {MOOD_EMOJIS[item.mood]} {MOOD_LABELS[item.mood]}
                          </AppText>
                        </View>
                        <AppText variant="caption" tone={item.deltaPercentage >= 0 ? 'accent' : 'muted'}>
                          {item.shareA}% → {item.shareB}% ({item.deltaPercentage >= 0 ? `+${item.deltaPercentage}%` : `${item.deltaPercentage}%`})
                        </AppText>
                      </View>
                    ))}
                </View>
              </Card>
            </>
          )}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ gap: spacing.lg, paddingBottom: 100 }}>
          {currentStats.totalEntries === 0 ? (
            <Card>
              <EmptyState
                icon="stats-chart-outline"
                title={`No ${range} entries yet`}
                body={`Write a few entries this ${range} to visualize mood patterns and recurring themes.`}
              />
            </Card>
          ) : (
            <>
              {/* Quick Summary Row */}
              {(() => {
                const sortedMoods = Object.entries(currentStats.moodCounts)
                  .sort((a, b) => b[1] - a[1]);
                const topMoodEntry = sortedMoods[0];
                const isTie = sortedMoods.length > 1 && sortedMoods[0][1] === sortedMoods[1][1];
                const topMood = !isTie ? (topMoodEntry?.[0] as keyof typeof MOOD_EMOJIS | undefined) : undefined;
                return (
                  <View style={{ flexDirection: 'row', gap: spacing.md }}>
                    <Card style={{ flex: 1, alignItems: 'center', gap: 4, padding: spacing.lg }}>
                      <AppText variant="display" tone="accent">
                        {currentStats.totalEntries}
                      </AppText>
                      <AppText variant="caption" tone="muted">
                        {currentStats.totalEntries === 1 ? 'Entry' : 'Entries'} this {range}
                      </AppText>
                    </Card>
                    <Card style={{ flex: 1, alignItems: 'center', gap: 4, padding: spacing.lg }}>
                      <AppText style={{ fontSize: 28, lineHeight: 34 }}>
                        {isTie ? MOOD_EMOJIS.mixed : topMood ? MOOD_EMOJIS[topMood] : '✨'}
                      </AppText>
                      <AppText variant="caption" tone="muted">
                        {isTie ? 'Mixed' : topMood ? `Mostly ${MOOD_LABELS[topMood]}` : 'No mood yet'}
                      </AppText>
                    </Card>
                  </View>
                );
              })()}

              {/* Mood Trend Chart */}
              <Card style={{ gap: spacing.md }}>
                <SectionHeader title="Mood Trend" />
                <AppText variant="caption" tone="muted">
                  Tracks how your mood shifts day by day. Each dot is a day you logged an entry.
                </AppText>
                <MoodTrendChart data={trendData} />
              </Card>

              {/* Mood Distribution */}
              <Card style={{ gap: spacing.md }}>
                <SectionHeader title="Mood Distribution" />
                <AppText variant="caption" tone="muted">
                  Shows which emotions appeared most often in your entries during this {range}.
                </AppText>
                <MoodDistributionBars moodCounts={currentStats.moodCounts} />
              </Card>

              {/* Recurring Themes */}
              <Card style={{ gap: spacing.md }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <SectionHeader title="Recurring Themes" />
                  {cachedThemes.length > 0 && (
                    <Button
                      label="Refresh"
                      variant="ghost"
                      icon="refresh-outline"
                      disabled={isLoadingAI}
                      onPress={() => handleGenerateAI(true)}
                      style={{ minHeight: 32, paddingHorizontal: spacing.sm }}
                    />
                  )}
                </View>
                <AppText variant="caption" tone="muted">
                  AI groups your entries by common topics (such as exams, sleep, or friends) so you can spot what affects your mood.
                </AppText>

                {cachedThemes.length > 0 ? (
                  <ThemeFrequencyBars themes={themeBarData} />
                ) : (
                  <View style={{ gap: spacing.sm, alignItems: 'center', paddingVertical: spacing.md }}>
                    <AppText variant="bodySmall" tone="muted" style={{ textAlign: 'center' }}>
                      Analyze patterns and recurring themes across your entries.
                    </AppText>
                    <Button
                      label={isLoadingAI ? 'Analyzing...' : 'Identify Themes'}
                      icon="sparkles"
                      variant="secondary"
                      disabled={isLoadingAI}
                      onPress={() => handleGenerateAI(false)}
                    />
                  </View>
                )}
              </Card>

              {/* AI Reflection Card */}
              <Card style={{ gap: spacing.md }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <SectionHeader title={`${range === 'week' ? 'Weekly' : 'Monthly'} Reflection`} />
                  {cachedReflection && (
                    <Button
                      label="Refresh"
                      variant="ghost"
                      icon="refresh-outline"
                      disabled={isLoadingAI}
                      onPress={() => handleGenerateAI(true)}
                      style={{ minHeight: 32, paddingHorizontal: spacing.sm }}
                    />
                  )}
                </View>
                <AppText variant="caption" tone="muted">
                  AI reads your mood counts and entry summaries to write a gentle, non-clinical overview and one small suggestion.
                </AppText>

                {isLoadingAI ? (
                  <View style={{ paddingVertical: spacing.xl, alignItems: 'center', gap: spacing.sm }}>
                    <ActivityIndicator size="small" color={colors.accent} />
                    <AppText variant="caption" tone="muted">
                      Synthesizing reflections...
                    </AppText>
                  </View>
                ) : aiError ? (
                  <View style={{ gap: spacing.xs }}>
                    <AppText variant="caption" style={{ color: colors.mood.frustrated }}>
                      {aiError}
                    </AppText>
                    <Button label="Try Again" variant="ghost" onPress={() => handleGenerateAI(true)} />
                  </View>
                ) : cachedReflection ? (
                  <View style={{ gap: spacing.md }}>
                    <AppText variant="bodySmall" tone="default">
                      {cachedReflection.reflection}
                    </AppText>

                    <View style={{ gap: spacing.xs }}>
                      <AppText variant="caption" tone="accent" style={{ fontWeight: '700' }}>
                        OBSERVATIONS
                      </AppText>
                      {cachedReflection.observations.map((obs, idx) => (
                        <AppText key={idx} variant="caption" tone="muted">
                          • {obs}
                        </AppText>
                      ))}
                    </View>

                    <View style={{ backgroundColor: colors.surfaceAlt, padding: spacing.md, borderRadius: 10 }}>
                      <AppText variant="caption" tone="accent" style={{ fontWeight: '700', marginBottom: 2 }}>
                        GENTLE SUGGESTION
                      </AppText>
                      <AppText variant="caption" tone="default">
                        {cachedReflection.suggestion}
                      </AppText>
                    </View>

                    {/* Quick Rating (Stored locally only) */}
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingTop: spacing.xs,
                        borderTopWidth: 1,
                        borderTopColor: colors.border,
                      }}
                    >
                      <AppText variant="caption" tone="muted">
                        Was this useful?
                      </AppText>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Pressable
                            key={star}
                            onPress={async () => {
                              setReflectionRating(star);
                              await logMetricEvent('reflection_rated', {
                                rating: star,
                                periodType: range === 'week' ? 'week' : 'month',
                              });
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={`Rate ${star} out of 5 stars`}
                            hitSlop={6}
                          >
                            <Ionicons
                              name={reflectionRating && reflectionRating >= star ? 'star' : 'star-outline'}
                              size={20}
                              color={reflectionRating && reflectionRating >= star ? colors.streak : colors.inkFaint}
                            />
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  </View>
                ) : (
                  <View style={{ gap: spacing.sm, alignItems: 'center', paddingVertical: spacing.md }}>
                    <AppText variant="bodySmall" tone="muted" style={{ textAlign: 'center' }}>
                      Generate an AI-powered summary and gentle reflection for this period.
                    </AppText>
                    <Button
                      label="Generate Reflection"
                      icon="sparkles"
                      onPress={() => handleGenerateAI(false)}
                    />
                  </View>
                )}
              </Card>
            </>
          )}
        </ScrollView>
      )}

      <AppText variant="caption" tone="faint" style={{ textAlign: 'center' }}>
        Mood insights are reflections, not clinical assessments.
      </AppText>

      {/* Consent Modal */}
      <ConsentModal
        visible={showConsentModal}
        onAccept={handleConsentAccept}
        onDecline={() => setShowConsentModal(false)}
      />
    </Screen>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { MOOD_EMOJIS, MOOD_LABELS } from '../../constants/moods';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Screen } from '../../components/ui/Screen';
import { AppText } from '../../components/ui/AppText';
import { Card } from '../../components/ui/Card';
import { Button, type IconName } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { PressableScale } from '../../components/ui/PressableScale';
import { MoodStrip, type MoodDay } from '../../components/journal/MoodStrip';
import { EntryCard } from '../../components/journal/EntryCard';
import { OnboardingModal } from '../../components/ui/OnboardingModal';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';
import { formatLongDate, greetingFor, lastNDays } from '../../utils/dates';
import { getDailyPrompt } from '../../utils/prompts';
import { currentStreak, longestStreak, getMoodPerDay } from '../../utils/stats';
import { useEntries } from '../../db/EntriesContext';
import { getSetting, setSetting } from '../../db/entries';

function StatCard({ icon, value, label }: { icon: IconName; value: number; label: string }) {
  const { colors } = useTheme();
  return (
    <Card style={{ flex: 1, gap: spacing.xs }}>
      <Ionicons name={icon} size={20} color={colors.streak} />
      <AppText variant="title">
        {value} <AppText variant="bodySmall" tone="muted">{value === 1 ? 'day' : 'days'}</AppText>
      </AppText>
      <AppText variant="caption" tone="faint">
        {label}
      </AppText>
    </Card>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { entries } = useEntries();
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    getSetting('has_completed_onboarding')
      .then((val) => {
        if (val !== 'true') {
          setShowOnboarding(true);
        }
      })
      .catch(() => { });
  }, []);

  const handleCompleteOnboarding = async () => {
    setShowOnboarding(false);
    await setSetting('has_completed_onboarding', 'true');
  };

  const now = useMemo(() => new Date(), []);
  const prompt = getDailyPrompt(now);

  const curStreak = useMemo(() => currentStreak(entries, now), [entries, now]);
  const maxStreak = useMemo(() => longestStreak(entries), [entries]);

  const moodMap = useMemo(() => getMoodPerDay(entries), [entries]);
  const week: MoodDay[] = useMemo(() => {
    return lastNDays(7, now).map((d) => ({
      ...d,
      mood: moodMap[d.key] ?? null,
    }));
  }, [now, moodMap]);

  const recentEntries = useMemo(() => entries.slice(0, 3), [entries]);
  const hasMoods = useMemo(() => week.some((d) => d.mood !== null), [week]);

  return (
    <Screen>
      <View style={{ gap: spacing.xs }}>
        <View style={{ alignSelf: 'flex-start', backgroundColor: colors.accentSoft, paddingHorizontal: spacing.md, paddingVertical: 4, borderRadius: radius.pill }}>
          <AppText variant="caption" tone="accent" style={{ fontWeight: '600' }}>
            🗓️ {formatLongDate(now)}
          </AppText>
        </View>
        <AppText variant="display" accessibilityRole="header">
          {greetingFor(now)}
        </AppText>
      </View>

      <Card tone="accent" style={{ gap: spacing.lg }}>
        <AppText variant="caption" tone="accent" style={{ letterSpacing: 0.8, fontWeight: '700' }}>
          ✨ TODAY'S REFLECTION
        </AppText>
        <AppText variant="prompt">{prompt}</AppText>
        <AppText variant="caption" tone="muted">
          💡 Write freely about how your day felt, one thing on your mind, or a small win today.
        </AppText>
        <Button
          label="Write about this"
          icon="create-outline"
          onPress={() => router.push({ pathname: '/entry/new', params: { prompt } })}
          style={{ alignSelf: 'flex-start' }}
        />
      </Card>

      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <StatCard icon="flame" value={curStreak} label="Current streak" />
        <StatCard icon="trophy" value={maxStreak} label="Longest streak" />
      </View>

      <View>
        <SectionHeader title="Mood this week" />
        <Card style={{ gap: spacing.lg }}>
          <MoodStrip days={week} />
          <AppText variant="bodySmall" tone="muted">
            {hasMoods
              ? 'Your moods logged over the past 7 days.'
              : 'No moods yet. Choose a mood when you write and it will appear here.'}
          </AppText>
        </Card>
      </View>

      <View>
        <SectionHeader title="Weekly & Monthly insights" onAction={() => router.push('/insights')} actionLabel="Open" />
        {entries.length === 0 ? (
          <Card>
            <EmptyState
              compact
              icon="sparkles-outline"
              title="Nothing to reflect on yet"
              body="After you have written a few entries, a short reflection on your week and month will appear here."
            />
          </Card>
        ) : (
          (() => {
            const now = new Date();
            const weekAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
            const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
            const pad = (n: number) => String(n).padStart(2, '0');
            const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
            const weekKey = toKey(weekAgo);
            const monthKey = toKey(monthStart);

            const weekEntries = entries.filter((e) => e.entry_date >= weekKey);
            const monthEntries = entries.filter((e) => e.entry_date >= monthKey);

            const getTopMood = (list: typeof entries) => {
              const counts: Record<string, number> = {};
              for (const e of list) {
                if (e.mood) counts[e.mood] = (counts[e.mood] ?? 0) + 1;
              }
              const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
              return top?.[0] as keyof typeof MOOD_EMOJIS | undefined;
            };

            const weekMood = getTopMood(weekEntries);
            const monthMood = getTopMood(monthEntries);

            return (
              <View style={{ flexDirection: 'row', gap: spacing.md }}>
                <Card tone="accent" style={{ flex: 1, gap: 4, padding: spacing.lg }}>
                  <AppText variant="caption" tone="accent" style={{ fontWeight: '700' }}>
                    THIS WEEK
                  </AppText>
                  <AppText style={{ fontSize: 22 }}>
                    {weekMood ? MOOD_EMOJIS[weekMood] : '✨'}{' '}
                    <AppText variant="heading">{weekEntries.length}</AppText>
                  </AppText>
                  <AppText variant="caption" tone="muted">
                    {weekMood ? `Mostly ${MOOD_LABELS[weekMood]}` : `${weekEntries.length === 1 ? 'entry' : 'entries'}`}
                  </AppText>
                </Card>

                <Card tone="accent" style={{ flex: 1, gap: 4, padding: spacing.lg }}>
                  <AppText variant="caption" tone="accent" style={{ fontWeight: '700' }}>
                    THIS MONTH
                  </AppText>
                  <AppText style={{ fontSize: 22 }}>
                    {monthMood ? MOOD_EMOJIS[monthMood] : '✨'}{' '}
                    <AppText variant="heading">{monthEntries.length}</AppText>
                  </AppText>
                  <AppText variant="caption" tone="muted">
                    {monthMood ? `Mostly ${MOOD_LABELS[monthMood]}` : `${monthEntries.length === 1 ? 'entry' : 'entries'}`}
                  </AppText>
                </Card>
              </View>
            );
          })()
        )}
      </View>

      <View>
        <SectionHeader title="Recent entries" onAction={() => router.push('/journal')} actionLabel="See all" />
        {recentEntries.length === 0 ? (
          <Card>
            <EmptyState
              compact
              icon="book-outline"
              title="Your journal is empty"
              body="Entries stay on this device. Start with today's prompt or write freely."
              actionLabel="Write an entry"
              onAction={() => router.push('/entry/new')}
            />
          </Card>
        ) : (
          <View style={{ gap: spacing.md }}>
            {recentEntries.filter((item) => Boolean(item && item.id)).map((item) => (
              <EntryCard
                key={item.id}
                title={item.title || 'Untitled'}
                excerpt={item.body}
                dateLabel={item.entry_date}
                mood={item.mood}
                tags={item.tags}
                onPress={() => router.push(`/entry/${item.id}`)}
              />
            ))}
          </View>
        )}
      </View>

      <OnboardingModal
        visible={showOnboarding}
        onComplete={handleCompleteOnboarding}
      />
    </Screen>
  );
}

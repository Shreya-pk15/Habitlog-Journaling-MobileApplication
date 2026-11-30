import React from 'react';
import { View } from 'react-native';
import Svg, { Line, Circle, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from '../ui/AppText';
import { radius, spacing } from '../../theme/tokens';
import { MOODS, Mood } from '../../types';
import { MOOD_EMOJIS, MOOD_LABELS } from '../../constants/moods';

interface MoodTrendLineProps {
  data: { date: string; label: string; score: number | null }[]; // score e.g. 1-5 or null
}

const MOOD_SCORE_MAP: Record<Mood, number> = {
  frustrated: 1,
  sad: 2,
  stressed: 2.5,
  anxious: 3,
  unclear: 3.5,
  mixed: 3.5,
  calm: 4,
  happy: 5,
};

export function getMoodScore(mood: Mood | null): number | null {
  return mood ? MOOD_SCORE_MAP[mood] ?? null : null;
}

export function MoodTrendChart({ data }: MoodTrendLineProps) {
  const { colors } = useTheme();

  const width = 300;
  const height = 120;
  const paddingX = 24;
  const paddingY = 20;

  const validPoints = data
    .map((d, index) => {
      if (d.score === null) return null;
      const x = paddingX + (index / Math.max(1, data.length - 1)) * (width - paddingX * 2);
      // Score: 1 to 5
      const y = height - paddingY - ((d.score - 1) / 4) * (height - paddingY * 2);
      return { x, y, ...d };
    })
    .filter(Boolean) as { x: number; y: number; date: string; label: string; score: number }[];

  return (
    <View style={{ alignItems: 'center', gap: spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%', justifyContent: 'center' }}>
        {/* Y-axis emoji scale */}
        <View style={{ height, justifyContent: 'space-between', paddingVertical: 10, marginRight: 4 }}>
          <AppText style={{ fontSize: 13 }}>😊</AppText>
          <AppText style={{ fontSize: 13 }}>😐</AppText>
          <AppText style={{ fontSize: 13 }}>😤</AppText>
        </View>

        <Svg width={width - 28} height={height}>
          {/* Baseline grid lines */}
          <Line x1={paddingX} y1={paddingY} x2={width - 28 - paddingX} y2={paddingY} stroke={colors.border} strokeDasharray="4,4" />
          <Line x1={paddingX} y1={height / 2} x2={width - 28 - paddingX} y2={height / 2} stroke={colors.border} strokeDasharray="4,4" />
          <Line x1={paddingX} y1={height - paddingY} x2={width - 28 - paddingX} y2={height - paddingY} stroke={colors.border} strokeDasharray="4,4" />

          {/* Connecting line */}
          {validPoints.map((pt, i) => {
            if (i === 0) return null;
            const prev = validPoints[i - 1];
            const scaleX = (width - 28 - paddingX * 2) / Math.max(1, width - paddingX * 2);
            const x1 = paddingX + (prev.x - paddingX) * scaleX;
            const x2 = paddingX + (pt.x - paddingX) * scaleX;
            return (
              <Line
                key={`line-${i}`}
                x1={x1}
                y1={prev.y}
                x2={x2}
                y2={pt.y}
                stroke={colors.accent}
                strokeWidth={2.5}
              />
            );
          })}

          {/* Points */}
          {validPoints.map((pt, i) => {
            const scaleX = (width - 28 - paddingX * 2) / Math.max(1, width - paddingX * 2);
            const cx = paddingX + (pt.x - paddingX) * scaleX;
            return (
              <Circle
                key={`dot-${i}`}
                cx={cx}
                cy={pt.y}
                r={5.5}
                fill={colors.accent}
                stroke={colors.surface}
                strokeWidth={2}
              />
            );
          })}
        </Svg>
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: width - 28 - paddingX * 2, marginLeft: 20 }}>
        {data.map((d, i) => (
          <AppText key={d.date || i} variant="caption" tone="faint" style={{ fontSize: 11 }}>
            {d.label}
          </AppText>
        ))}
      </View>

      <AppText variant="caption" tone="faint" style={{ fontSize: 11, marginTop: 2 }}>
        Higher = Happy / Calm · Lower = Stressed / Frustrated
      </AppText>
    </View>
  );
}

interface MoodDistributionBarsProps {
  moodCounts: Record<Mood, number>;
}

export function MoodDistributionBars({ moodCounts }: MoodDistributionBarsProps) {
  const { colors } = useTheme();

  const activeMoods = (Object.keys(moodCounts) as Mood[])
    .filter((m) => moodCounts[m] > 0)
    .sort((a, b) => moodCounts[b] - moodCounts[a]);

  const totalCount = activeMoods.reduce((sum, m) => sum + moodCounts[m], 0);
  const maxCount = Math.max(...Object.values(moodCounts), 1);

  if (activeMoods.length === 0) {
    return (
      <AppText variant="bodySmall" tone="muted">
        No moods logged for this period.
      </AppText>
    );
  }

  return (
    <View style={{ gap: spacing.sm }}>
      {activeMoods.map((m) => {
        const count = moodCounts[m];
        const sharePct = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
        const barWidthPercent = `${Math.round((count / maxCount) * 100)}%` as const;

        return (
          <View key={m} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                <AppText style={{ fontSize: 15 }}>{MOOD_EMOJIS[m]}</AppText>
                <AppText variant="caption" style={{ fontWeight: '600' }}>
                  {MOOD_LABELS[m]}
                </AppText>
              </View>
              <AppText variant="caption" tone="faint">
                {count} {count === 1 ? 'entry' : 'entries'} · {sharePct}%
              </AppText>
            </View>

            {/* Horizontal progress bar */}
            <View
              style={{
                height: 12,
                borderRadius: radius.pill,
                backgroundColor: colors.surfaceAlt,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  height: '100%',
                  width: barWidthPercent,
                  backgroundColor: colors.mood[m],
                  borderRadius: radius.pill,
                }}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

interface ThemeFrequencyProps {
  themes: { theme: string; count: number; note?: string }[];
}

export function ThemeFrequencyBars({ themes }: ThemeFrequencyProps) {
  const { colors } = useTheme();

  if (themes.length === 0) {
    return (
      <AppText variant="bodySmall" tone="muted">
        No recurring themes found yet.
      </AppText>
    );
  }

  const maxCount = Math.max(...themes.map((t) => t.count), 1);

  return (
    <View style={{ gap: spacing.md }}>
      {themes.map((t) => (
        <View key={t.theme} style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <AppText variant="bodySmall" style={{ fontWeight: '600' }}>
              {t.theme}
            </AppText>
            <AppText variant="caption" tone="faint">
              {t.count} {t.count === 1 ? 'entry' : 'entries'}
            </AppText>
          </View>
          <View
            style={{
              height: 8,
              borderRadius: radius.pill,
              backgroundColor: colors.surfaceAlt,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                height: '100%',
                width: `${Math.round((t.count / maxCount) * 100)}%`,
                backgroundColor: colors.accent,
                borderRadius: radius.pill,
              }}
            />
          </View>
          {t.note ? (
            <AppText variant="caption" tone="muted" style={{ fontStyle: 'italic', marginTop: 2 }}>
              {t.note}
            </AppText>
          ) : null}
        </View>
      ))}
    </View>
  );
}


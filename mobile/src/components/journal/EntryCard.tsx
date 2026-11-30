import React from 'react';
import { View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';
import type { Mood } from '../../types';
import { MOOD_EMOJIS, MOOD_LABELS } from '../../constants/moods';
import { AppText } from '../ui/AppText';
import { PressableScale } from '../ui/PressableScale';

interface Props {
  title: string;
  excerpt: string;
  dateLabel: string;
  mood?: Mood | null;
  tags?: readonly string[];
  onPress?: () => void;
}

/** Journal entry card. Wired to real data in Phase 2. */
export function EntryCard({ title, excerpt, dateLabel, mood, tags = [], onPress }: Props) {
  const { colors } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${dateLabel}`}
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: 20,
        padding: spacing.lg,
        gap: spacing.sm,
        borderLeftWidth: 4,
        borderLeftColor: mood ? colors.mood[mood] : colors.border,
        shadowColor: colors.accent,
        shadowOpacity: 0.06,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 3 },
        elevation: 2,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <AppText variant="caption" tone="faint">
          {dateLabel}
        </AppText>
        {mood ? (
          <AppText variant="caption" style={{ color: colors.mood[mood], fontWeight: '600' }}>
            {MOOD_EMOJIS[mood]} {MOOD_LABELS[mood]}
          </AppText>
        ) : null}
      </View>
      <AppText variant="title" numberOfLines={1} style={{ fontSize: 20, lineHeight: 26 }}>
        {title}
      </AppText>
      <AppText variant="bodySmall" tone="muted" numberOfLines={2}>
        {excerpt}
      </AppText>
      {tags.length > 0 ? (
        <AppText variant="caption" tone="accent">
          {tags.map((t) => `#${t}`).join('  ')}
        </AppText>
      ) : null}
    </PressableScale>
  );
}

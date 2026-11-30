import React from 'react';
import { View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing } from '../../theme/tokens';
import type { Mood } from '../../types';
import { MOOD_LABELS } from '../../constants/moods';
import { AppText } from '../ui/AppText';

export interface MoodDay {
  key: string;
  label: string;
  isToday: boolean;
  mood: Mood | null;
}

export function MoodStrip({ days }: { days: readonly MoodDay[] }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {days.map((d) => (
        <View
          key={d.key}
          style={{ alignItems: 'center', gap: spacing.sm }}
          accessible
          accessibilityLabel={`${d.isToday ? 'Today' : d.key}: ${d.mood ? MOOD_LABELS[d.mood] : 'no entry'}`}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: d.mood ? colors.mood[d.mood] : 'transparent',
              borderWidth: d.mood ? 0 : 1.5,
              borderStyle: 'dashed',
              borderColor: d.isToday ? colors.accent : colors.border,
            }}
          />
          <AppText variant="caption" tone={d.isToday ? 'accent' : 'faint'}>
            {d.label}
          </AppText>
        </View>
      ))}
    </View>
  );
}

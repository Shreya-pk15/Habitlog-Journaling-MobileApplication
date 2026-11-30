import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';
import { Mood } from '../../types';
import { MOOD_LABELS } from '../../constants/moods';

interface SuggestionCardProps {
  mood: Mood;
  confidence: number;
  explanation: string;
  summary?: string;
  onAccept: () => void;
  onChange: () => void;
  onDismiss?: () => void;
}

export function SuggestionCard({
  mood,
  confidence,
  explanation,
  summary,
  onAccept,
  onChange,
  onDismiss,
}: SuggestionCardProps) {
  const { colors } = useTheme();

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.accent,
        borderWidth: 1.5,
        borderRadius: radius.lg,
        padding: spacing.lg,
        gap: spacing.md,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Ionicons name="sparkles" size={18} color={colors.accent} />
          <AppText variant="caption" tone="accent" style={{ fontWeight: '600' }}>
            AI MOOD REFLECTION
          </AppText>
        </View>
        <AppText variant="caption" tone="faint">
          {Math.round(confidence * 100)}% match
        </AppText>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View
          style={{
            width: 14,
            height: 14,
            borderRadius: 7,
            backgroundColor: colors.mood[mood],
          }}
        />
        <AppText variant="heading" style={{ fontSize: 18 }}>
          Suggested: {MOOD_LABELS[mood]}
        </AppText>
      </View>

      <AppText variant="bodySmall" tone="default">
        {explanation}
      </AppText>

      {summary ? (
        <View style={{ backgroundColor: colors.surfaceAlt, padding: spacing.md, borderRadius: radius.md }}>
          <AppText variant="caption" tone="muted" style={{ fontWeight: '600', marginBottom: 2 }}>
            Summary:
          </AppText>
          <AppText variant="caption" tone="default">
            {summary}
          </AppText>
        </View>
      ) : null}

      <AppText variant="caption" tone="faint" style={{ fontStyle: 'italic' }}>
        * Reflection only. Not a clinical or psychological assessment.
      </AppText>

      <View style={{ flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.xs }}>
        <Button
          label="Accept"
          icon="checkmark"
          onPress={onAccept}
          style={{ flex: 1 }}
        />
        <Button
          label="Change"
          variant="secondary"
          onPress={onChange}
          style={{ flex: 1 }}
        />
        {onDismiss ? (
          <Button
            label="Dismiss"
            variant="ghost"
            onPress={onDismiss}
            style={{ paddingHorizontal: spacing.sm }}
          />
        ) : null}
      </View>
    </View>
  );
}


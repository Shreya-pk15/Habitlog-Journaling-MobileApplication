import React, { useState } from 'react';
import { Modal, View, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from './AppText';
import { Button } from './Button';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';

interface Props {
  visible: boolean;
  onComplete: () => void;
}

const STEPS = [
  {
    icon: 'book-outline' as const,
    title: 'Welcome to Habitlog',
    subtitle: 'A quiet, distraction-free space to reflect and record your daily journey.',
    bullets: [
      'Write open reflections during high-stress exam and placement weeks.',
      'Track streaks, habits, and emotional changes with zero cognitive overload.',
      'Built specifically for students wanting self-awareness without distraction.',
    ],
  },
  {
    icon: 'shield-checkmark-outline' as const,
    title: 'Private & Local-First',
    subtitle: 'Your journal belongs to you. Everything stays on this physical device.',
    bullets: [
      'All entries, drafts, and tags are stored in an on-device SQLite database.',
      'AI analysis is 100% consent-gated. Nothing ever leaves your phone unless you choose.',
      'You can verify, change, or clear anything at any time in Settings.',
    ],
  },
  {
    icon: 'information-circle-outline' as const,
    title: 'Not a Clinical Tool',
    subtitle: 'Gentle, objective observations—never medical diagnosis or therapy.',
    bullets: [
      'AI mood reflections are observations about your writing, not psychological diagnoses.',
      'Habitlog AI is not equipped to handle crisis or acute mental health emergencies.',
      'In a crisis, always contact university counselors or 24/7 dedicated crisis helplines.',
    ],
  },
];

export function OnboardingModal({ visible, onComplete }: Props) {
  const { colors } = useTheme();
  const [currentStep, setCurrentStep] = useState(0);

  if (!visible) return null;

  const step = STEPS[currentStep];
  const isLast = currentStep === STEPS.length - 1;

  const handleNext = () => {
    if (isLast) {
      onComplete();
    } else {
      setCurrentStep((s) => s + 1);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onComplete}>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.65)',
          justifyContent: 'center',
          alignItems: 'center',
          padding: spacing.xl,
        }}
      >
        <View
          style={{
            backgroundColor: colors.surface,
            borderRadius: radius.lg,
            padding: spacing.xl,
            width: '100%',
            maxWidth: 420,
            gap: spacing.lg,
          }}
        >
          {/* Top Bar with Skip */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {STEPS.map((_, i) => (
                <View
                  key={i}
                  style={{
                    width: i === currentStep ? 20 : 8,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: i === currentStep ? colors.accent : colors.surfaceAlt,
                  }}
                />
              ))}
            </View>
            <Pressable
              onPress={onComplete}
              accessibilityRole="button"
              accessibilityLabel="Skip onboarding"
              hitSlop={8}
            >
              <AppText variant="caption" tone="muted" style={{ fontWeight: '600' }}>
                Skip
              </AppText>
            </Pressable>
          </View>

          {/* Icon & Title */}
          <View style={{ gap: spacing.xs, alignItems: 'center', paddingTop: spacing.sm }}>
            <View
              style={{
                width: 60,
                height: 60,
                borderRadius: 30,
                backgroundColor: colors.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: spacing.xs,
              }}
            >
              <Ionicons name={step.icon} size={30} color={colors.accent} />
            </View>
            <AppText variant="title" style={{ textAlign: 'center' }}>
              {step.title}
            </AppText>
            <AppText variant="bodySmall" tone="muted" style={{ textAlign: 'center', lineHeight: 20 }}>
              {step.subtitle}
            </AppText>
          </View>

          {/* Bullets */}
          <View style={{ gap: spacing.sm, marginVertical: spacing.xs }}>
            {step.bullets.map((b, idx) => (
              <View key={idx} style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
                <Ionicons
                  name="checkmark-circle"
                  size={18}
                  color={colors.accent}
                  style={{ marginTop: 2 }}
                />
                <AppText variant="bodySmall" tone="muted" style={{ flex: 1, lineHeight: 20 }}>
                  {b}
                </AppText>
              </View>
            ))}
          </View>

          {/* Controls */}
          <View style={{ gap: spacing.sm, marginTop: spacing.xs }}>
            <Button
              label={isLast ? 'Get started' : 'Continue'}
              variant="primary"
              onPress={handleNext}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}


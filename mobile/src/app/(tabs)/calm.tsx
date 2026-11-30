import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '../../components/ui/Screen';
import { AppText } from '../../components/ui/AppText';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { NeedSupportCard } from '../../components/support/NeedSupportCard';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';

const GROUNDING_STEPS = [
  'Name 5 things you can see',
  'Notice 4 things you can feel',
  'Listen for 3 things you can hear',
  'Find 2 things you can smell',
  'Notice 1 thing you can taste',
];

function DurationControl({
  label,
  value,
  onDecrease,
  onIncrease,
}: {
  label: string;
  value: number;
  onDecrease: () => void;
  onIncrease: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <AppText variant="bodySmall" tone="muted">{label}</AppText>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Pressable
          onPress={onDecrease}
          accessibilityRole="button"
          accessibilityLabel={`Shorten ${label.toLowerCase()}`}
          style={{ padding: spacing.sm }}
        >
          <Ionicons name="remove-circle-outline" size={26} color={colors.accent} />
        </Pressable>
        <AppText variant="body" style={{ minWidth: 48, textAlign: 'center' }}>
          {value} sec
        </AppText>
        <Pressable
          onPress={onIncrease}
          accessibilityRole="button"
          accessibilityLabel={`Lengthen ${label.toLowerCase()}`}
          style={{ padding: spacing.sm }}
        >
          <Ionicons name="add-circle-outline" size={26} color={colors.accent} />
        </Pressable>
      </View>
    </View>
  );
}

export default function CalmScreen() {
  const { colors } = useTheme();
  const scale = useRef(new Animated.Value(1)).current;
  const [isBreathing, setIsBreathing] = useState(false);
  const [phase, setPhase] = useState('Ready');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [inhaleSeconds, setInhaleSeconds] = useState(4);
  const [exhaleSeconds, setExhaleSeconds] = useState(6);
  const [checkedSteps, setCheckedSteps] = useState<boolean[]>(() => GROUNDING_STEPS.map(() => false));

  useEffect(() => {
    if (!isBreathing) {
      scale.stopAnimation();
      scale.setValue(1);
      setPhase('Ready');
      setSecondsLeft(0);
      return;
    }

    let active = true;
    let countdownTimer: ReturnType<typeof setInterval> | null = null;

    const startCountdown = (durationSec: number) => {
      if (countdownTimer) clearInterval(countdownTimer);
      let remaining = durationSec;
      setSecondsLeft(remaining);
      countdownTimer = setInterval(() => {
        if (!active) return;
        remaining -= 1;
        if (remaining > 0) {
          setSecondsLeft(remaining);
        } else if (countdownTimer) {
          clearInterval(countdownTimer);
          countdownTimer = null;
        }
      }, 1000);
    };

    const breatheIn = () => {
      if (!active) return;
      setPhase('Breathe in');
      startCountdown(inhaleSeconds);
      Animated.timing(scale, {
        toValue: 1.35,
        duration: inhaleSeconds * 1000,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished && active) breatheOut();
      });
    };
    const breatheOut = () => {
      if (!active) return;
      setPhase('Breathe out');
      startCountdown(exhaleSeconds);
      Animated.timing(scale, {
        toValue: 1,
        duration: exhaleSeconds * 1000,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished && active) breatheIn();
      });
    };

    breatheIn();
    return () => {
      active = false;
      if (countdownTimer) clearInterval(countdownTimer);
      scale.stopAnimation();
    };
  }, [exhaleSeconds, inhaleSeconds, isBreathing, scale]);

  const adjustDuration = (update: React.Dispatch<React.SetStateAction<number>>, delta: number) => {
    update((value) => Math.min(10, Math.max(2, value + delta)));
  };

  const toggleGroundingStep = (index: number) => {
    setCheckedSteps((steps) => steps.map((checked, stepIndex) => (
      stepIndex === index ? !checked : checked
    )));
  };

  return (
    <Screen>
      <View style={{ gap: spacing.xs }}>
        <AppText variant="display" accessibilityRole="header">Calm</AppText>
        <AppText variant="bodySmall" tone="muted">
          Take a moment for a gentle breath or a grounding exercise. Choose what feels right.
        </AppText>
      </View>

      <View>
        <SectionHeader title="Breathing" />
        <Card style={{ alignItems: 'stretch', gap: spacing.lg }}>
          <AppText variant="bodySmall" tone="muted">
            Best when your heart is racing, before an exam or interview, or when you feel tense. Longer exhales help signal your body to slow down.
          </AppText>
          <View style={{ alignItems: 'center', justifyContent: 'center', minHeight: 220 }}>
            <Animated.View
              accessibilityLabel={`Breathing circle: ${phase.toLowerCase()}`}
              style={{
                width: 150,
                height: 150,
                borderRadius: radius.pill,
                backgroundColor: colors.accentSoft,
                borderColor: colors.accent,
                borderWidth: 2,
                transform: [{ scale }],
              }}
            />
            <View style={{ position: 'absolute', alignItems: 'center', gap: 2 }}>
              <AppText variant="heading" tone="accent">{phase}</AppText>
              {isBreathing ? (
                <AppText variant="display" tone="accent">
                  {secondsLeft}
                </AppText>
              ) : null}
            </View>
          </View>

          <View style={{ gap: spacing.xs }}>
            <DurationControl
              label="Breathe in"
              value={inhaleSeconds}
              onDecrease={() => adjustDuration(setInhaleSeconds, -1)}
              onIncrease={() => adjustDuration(setInhaleSeconds, 1)}
            />
            <DurationControl
              label="Breathe out"
              value={exhaleSeconds}
              onDecrease={() => adjustDuration(setExhaleSeconds, -1)}
              onIncrease={() => adjustDuration(setExhaleSeconds, 1)}
            />
          </View>

          <Button
            label={isBreathing ? 'Stop breathing' : 'Start breathing'}
            icon={isBreathing ? 'stop-circle-outline' : 'play-circle-outline'}
            variant={isBreathing ? 'secondary' : 'primary'}
            onPress={() => setIsBreathing((running) => !running)}
          />
          <AppText variant="caption" tone="faint" style={{ textAlign: 'center' }}>
            No score or streak. Stop whenever you like.
          </AppText>
        </Card>
      </View>

      <View>
        <SectionHeader title="5-4-3-2-1 grounding" />
        <Card style={{ gap: spacing.sm }}>
          <AppText variant="bodySmall" tone="muted">
            Best when your mind is spiralling, overthinking, or feeling disconnected. Using your senses brings your focus back to the room around you.
          </AppText>
          <AppText variant="caption" tone="faint">
            Take each step at your own pace. Tap a step when you are done with it.
          </AppText>
          {GROUNDING_STEPS.map((step, index) => (
            <Pressable
              key={step}
              onPress={() => toggleGroundingStep(index)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: checkedSteps[index] }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                minHeight: 48,
                paddingVertical: spacing.xs,
              }}
            >
              <Ionicons
                name={checkedSteps[index] ? 'checkmark-circle' : 'ellipse-outline'}
                size={22}
                color={checkedSteps[index] ? colors.accent : colors.inkFaint}
              />
              <AppText variant="bodySmall" style={{ flex: 1 }}>{step}</AppText>
            </Pressable>
          ))}
          <Button
            label="Start checklist again"
            variant="ghost"
            onPress={() => setCheckedSteps(GROUNDING_STEPS.map(() => false))}
          />
        </Card>
      </View>

      <View>
        <SectionHeader title="Quick physical reset" />
        <Card style={{ gap: spacing.sm }}>
          <AppText variant="bodySmall" tone="muted">
            When to use: For a 30-second break between study sessions or when you notice tension building up.
          </AppText>
          <AppText variant="caption" tone="faint">
            Why it helps: Stress often hides in tight muscles without us noticing. Releasing physical tension signals your nervous system that you are safe.
          </AppText>
          <AppText variant="bodySmall">• Drop your shoulders away from your ears.</AppText>
          <AppText variant="bodySmall">• Unclench your jaw and rest your tongue gently.</AppText>
          <AppText variant="bodySmall">• Uncurl your hands and take a sip of water.</AppText>
        </Card>
      </View>

      <NeedSupportCard />
    </Screen>
  );
}

import React from 'react';
import { Modal, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from './AppText';
import { Button } from './Button';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';

interface ConsentModalProps {
  visible: boolean;
  onAccept: () => void;
  onDecline: () => void;
}

export function ConsentModal({ visible, onAccept, onDecline }: ConsentModalProps) {
  const { colors } = useTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDecline}>
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: 'rgba(0,0,0,0.5)',
          padding: spacing.xl,
        }}
      >
        <View
          style={{
            backgroundColor: colors.bg,
            borderRadius: radius.lg,
            padding: spacing.xl,
            gap: spacing.lg,
            maxWidth: 420,
            width: '100%',
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Ionicons name="sparkles" size={28} color={colors.accent} />
            <AppText variant="title" style={{ flex: 1 }}>
              AI Reflection & Privacy
            </AppText>
          </View>

          <View style={{ gap: spacing.sm }}>
            <AppText variant="bodySmall" tone="default">
              Before sending your journal entry to an AI reflection service, please review:
            </AppText>

            <View style={{ gap: spacing.xs, marginVertical: spacing.xs }}>
              <AppText variant="caption" tone="muted">
                • <AppText variant="caption" style={{ fontWeight: '600' }}>What is sent:</AppText> Only the text and title of the specific entry you choose to analyze.
              </AppText>
              <AppText variant="caption" tone="muted">
                • <AppText variant="caption" style={{ fontWeight: '600' }}>Not a diagnosis:</AppText> AI reflections are observations about your writing, not medical or clinical evaluations.
              </AppText>
              <AppText variant="caption" tone="muted">
                • <AppText variant="caption" style={{ fontWeight: '600' }}>Revocable anytime:</AppText> You can revoke this permission at any moment in Settings.
              </AppText>
            </View>

            <AppText variant="caption" tone="faint">
              Without your consent, no entry content is ever transmitted off this device.
            </AppText>
          </View>

          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <Button
              label="Cancel"
              variant="ghost"
              onPress={onDecline}
              style={{ flex: 1 }}
            />
            <Button
              label="I Agree & Continue"
              onPress={onAccept}
              style={{ flex: 1.5 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}


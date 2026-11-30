import React, { useState } from 'react';
import { Modal, Pressable, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from './AppText';
import { Button } from './Button';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';
import { hashPin, storePinHash } from '../../utils/appLock';

interface Props {
  visible: boolean;
  onComplete: () => void;
  onCancel: () => void;
}

type Stage = 'enter' | 'confirm';

export function PinSetupModal({ visible, onComplete, onCancel }: Props) {
  const { colors } = useTheme();
  const [stage, setStage] = useState<Stage>('enter');
  const [first, setFirst] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  function reset() {
    setStage('enter');
    setFirst('');
    setConfirm('');
    setError(null);
  }

  function handleCancel() {
    reset();
    onCancel();
  }

  function handleFirstNext() {
    if (first.length < 4) {
      setError('PIN must be at least 4 digits.');
      return;
    }
    setError(null);
    setStage('confirm');
  }

  async function handleConfirm() {
    if (confirm !== first) {
      setError('PINs do not match. Try again.');
      setConfirm('');
      return;
    }
    setIsSaving(true);
    try {
      const hash = await hashPin(first);
      await storePinHash(hash);
      reset();
      onComplete();
    } catch {
      setError('Failed to save PIN. Please try again.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleCancel}>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.6)',
          justifyContent: 'flex-end',
        }}
      >
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            padding: spacing.xl,
            gap: spacing.lg,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <AppText variant="heading">
              {stage === 'enter' ? 'Choose a PIN' : 'Confirm your PIN'}
            </AppText>
            <Pressable onPress={handleCancel} hitSlop={8}>
              <Ionicons name="close" size={22} color={colors.inkMuted} />
            </Pressable>
          </View>

          <AppText variant="bodySmall" tone="muted">
            {stage === 'enter'
              ? 'Choose a PIN of at least 4 digits. Use biometrics for quick unlock.'
              : 'Enter the same PIN again to confirm.'}
          </AppText>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              borderWidth: 1,
              borderColor: error ? colors.danger : colors.border,
              borderRadius: radius.md,
              paddingHorizontal: spacing.lg,
              backgroundColor: colors.bg,
            }}
          >
            <TextInput
              value={stage === 'enter' ? first : confirm}
              onChangeText={(t) => {
                const digits = t.replace(/\D/g, '');
                if (stage === 'enter') setFirst(digits);
                else setConfirm(digits);
                setError(null);
              }}
              placeholder={stage === 'enter' ? 'New PIN' : 'Repeat PIN'}
              placeholderTextColor={colors.inkFaint}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={12}
              autoFocus
              style={{ flex: 1, color: colors.ink, fontSize: 20, paddingVertical: spacing.md, letterSpacing: 8 }}
            />
          </View>

          {error && (
            <AppText variant="caption" style={{ color: colors.danger }}>
              {error}
            </AppText>
          )}

          {stage === 'enter' ? (
            <Button
              label="Next →"
              variant="primary"
              onPress={handleFirstNext}
              disabled={(first.length < 4)}
            />
          ) : (
            <View style={{ gap: spacing.sm }}>
              <Button
                label={isSaving ? 'Saving…' : 'Set PIN'}
                variant="primary"
                onPress={handleConfirm}
                disabled={confirm.length < 4 || isSaving}
              />
              <Button
                label="← Back"
                variant="ghost"
                onPress={() => { setStage('enter'); setConfirm(''); setError(null); }}
              />
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}


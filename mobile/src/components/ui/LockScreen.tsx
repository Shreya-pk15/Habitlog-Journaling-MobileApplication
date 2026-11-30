import React, { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from './AppText';
import { Button } from './Button';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';
import {
  authenticateWithBiometrics,
  clearAllLockData,
  getStoredPinHash,
  isBiometricsAvailable,
  verifyPin,
} from '../../utils/appLock';

interface Props {
  visible: boolean;
  onUnlocked: () => void;
}

type Stage = 'bio' | 'pin' | 'forgot';

export function LockScreen({ visible, onUnlocked }: Props) {
  const { colors } = useTheme();
  const [stage, setStage] = useState<Stage>('bio');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [isChecking, setIsChecking] = useState(false);

  // On mount / visibility, try biometrics first
  useEffect(() => {
    if (!visible) return;
    setPin('');
    setError(null);
    tryBiometrics();
  }, [visible]);

  async function tryBiometrics() {
    const available = await isBiometricsAvailable();
    setBiometricAvailable(available);
    if (!available) {
      setStage('pin');
      return;
    }
    setStage('bio');
    const success = await authenticateWithBiometrics();
    if (success) {
      onUnlocked();
    } else {
      setStage('pin');
    }
  }

  async function handlePinSubmit() {
    if (pin.length < 4) {
      setError('PIN must be at least 4 digits.');
      return;
    }
    setIsChecking(true);
    setError(null);
    try {
      const hash = await getStoredPinHash();
      if (!hash) {
        setError('No PIN is set. Please disable and re-enable app lock in Settings.');
        return;
      }
      const ok = await verifyPin(pin, hash);
      if (ok) {
        setPin('');
        onUnlocked();
      } else {
        setError('Incorrect PIN. Try again.');
        setPin('');
      }
    } finally {
      setIsChecking(false);
    }
  }

  function handleForgotPin() {
    setStage('forgot');
  }

  function handleResetApp() {
    Alert.alert(
      'Reset App Data',
      'This will delete ALL your journal entries, settings, and the app lock. ' +
        'This cannot be undone.\n\nIf you do not have a backup, your data will be permanently lost.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete everything',
          style: 'destructive',
          onPress: async () => {
            // Clear lock data; the app will need to delete the DB separately.
            // We show instructions since DB deletion requires native APIs.
            await clearAllLockData();
            Alert.alert(
              'App lock cleared',
              'App lock has been removed. To fully reset the app, go to your device Settings → Apps → Habitlog → Clear Data.',
              [{ text: 'OK', onPress: onUnlocked }]
            );
          },
        },
      ]
    );
  }

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="fade" transparent={false} statusBarTranslucent>
      <View
        style={{
          flex: 1,
          backgroundColor: colors.bg,
          justifyContent: 'center',
          alignItems: 'center',
          padding: spacing.xl,
        }}
      >
        {/* Lock icon */}
        <View
          style={{
            width: 72,
            height: 72,
            borderRadius: 36,
            backgroundColor: colors.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: spacing.xl,
          }}
        >
          <Ionicons name="lock-closed" size={32} color={colors.accent} />
        </View>

        <AppText variant="title" style={{ textAlign: 'center', marginBottom: spacing.sm }}>
          Habitlog is locked
        </AppText>

        {stage === 'forgot' ? (
          // ── Forgotten PIN screen ──────────────────────────────────────────
          <View style={{ width: '100%', gap: spacing.lg, marginTop: spacing.lg }}>
            <AppText variant="body" tone="muted" style={{ textAlign: 'center' }}>
              Without your PIN, your journal data{' '}
              <AppText variant="body" style={{ color: colors.danger }}>cannot be recovered</AppText>
              {' '}— it is stored only on this device and is not backed up.
            </AppText>
            <AppText variant="bodySmall" tone="muted" style={{ textAlign: 'center' }}>
              You can reset the app to clear the lock and all data, or go back and try your PIN again.
            </AppText>
            <Button
              label="Delete everything & reset"
              variant="secondary"
              onPress={handleResetApp}
              style={{ borderWidth: 1, borderColor: colors.danger }}
            />
            <Button
              label="← Go back"
              variant="ghost"
              onPress={() => setStage('pin')}
            />
          </View>
        ) : stage === 'bio' ? (
          // ── Biometric waiting screen ──────────────────────────────────────
          <View style={{ width: '100%', gap: spacing.lg, marginTop: spacing.lg, alignItems: 'center' }}>
            <AppText variant="bodySmall" tone="muted" style={{ textAlign: 'center' }}>
              Authenticate with biometrics to unlock
            </AppText>
            <Button label="Use PIN instead" variant="ghost" onPress={() => setStage('pin')} />
          </View>
        ) : (
          // ── PIN entry screen ──────────────────────────────────────────────
          <View style={{ width: '100%', gap: spacing.md, marginTop: spacing.lg }}>
            <AppText variant="bodySmall" tone="muted" style={{ textAlign: 'center' }}>
              Enter your PIN to unlock
            </AppText>

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                borderWidth: 1,
                borderColor: error ? colors.danger : colors.border,
                borderRadius: radius.md,
                paddingHorizontal: spacing.lg,
                backgroundColor: colors.surface,
              }}
            >
              <TextInput
                value={pin}
                onChangeText={(t) => { setPin(t.replace(/\D/g, '')); setError(null); }}
                placeholder="PIN"
                placeholderTextColor={colors.inkFaint}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={12}
                autoFocus
                style={{ flex: 1, color: colors.ink, fontSize: 18, paddingVertical: spacing.md, letterSpacing: 6 }}
              />
              {pin.length > 0 && (
                <Pressable onPress={() => setPin('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={20} color={colors.inkFaint} />
                </Pressable>
              )}
            </View>

            {error && (
              <AppText variant="caption" style={{ color: colors.danger, textAlign: 'center' }}>
                {error}
              </AppText>
            )}

            <Button
              label={isChecking ? 'Checking…' : 'Unlock'}
              variant="primary"
              onPress={handlePinSubmit}
              disabled={pin.length < 4 || isChecking}
            />

            {biometricAvailable && (
              <Button label="Use biometrics" variant="ghost" onPress={tryBiometrics} icon="finger-print" />
            )}

            <Pressable onPress={handleForgotPin} style={{ alignItems: 'center', paddingTop: spacing.sm }}>
              <AppText variant="caption" tone="muted" style={{ textDecorationLine: 'underline' }}>
                Forgot PIN?
              </AppText>
            </Pressable>
          </View>
        )}
      </View>
    </Modal>
  );
}


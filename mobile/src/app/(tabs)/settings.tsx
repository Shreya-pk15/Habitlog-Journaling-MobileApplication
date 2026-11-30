import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  Switch,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Screen } from '../../components/ui/Screen';
import { AppText } from '../../components/ui/AppText';
import { Card } from '../../components/ui/Card';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { TimePickerModal } from '../../components/ui/TimePickerModal';
import { PinSetupModal } from '../../components/ui/PinSetupModal';
import { NeedSupportCard } from '../../components/support/NeedSupportCard';
import { useTheme, type ThemeMode } from '../../theme/ThemeProvider';
import { useEntries } from '../../db/EntriesContext';
import { spacing } from '../../theme/tokens';
import { getSetting, setSetting } from '../../db/entries';
import { getDatabase } from '../../db/index';
import {
  requestNotificationPermissions,
  scheduleDailyReminder,
  cancelDailyReminder,
  formatTime,
  parseTimeString,
} from '../../utils/notifications';
import { exportData } from '../../utils/export';
import { SUPPORT_PROMPT_MESSAGE } from '../../utils/support';
import {
  computeEvaluationSummary,
  shareEvaluationSummary,
  EvaluationSummary,
} from '../../utils/evaluation';
import {
  isLockEnabled,
  setLockEnabled,
  getLockAfter,
  setLockAfter,
  clearPinHash,
  clearAllLockData,
  getStoredPinHash,
  isBiometricsAvailable,
  LOCK_AFTER_OPTIONS,
  type LockAfterSeconds,
} from '../../utils/appLock';

const THEME_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const satisfies readonly { value: ThemeMode; label: string }[];

// ─── Row helpers ────────────────────────────────────────────────────────────

interface RowProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  sublabel?: string;
  onPress?: () => void;
  right?: React.ReactNode;
  accessibilityLabel?: string;
  destructive?: boolean;
}

function SettingRow({ icon, label, sublabel, onPress, right, accessibilityLabel, destructive }: RowProps) {
  const { colors } = useTheme();
  const labelColor = destructive ? colors.danger : colors.ink;
  const iconColor = destructive ? colors.danger : colors.accent;

  const inner = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48, paddingVertical: spacing.xs }}>
      <Ionicons name={icon} size={22} color={iconColor} />
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <AppText variant="body" style={{ color: labelColor }}>{label}</AppText>
        {sublabel ? <AppText variant="caption" tone="muted">{sublabel}</AppText> : null}
      </View>
      {right ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={colors.inkFaint} /> : null)}
    </View>
  );

  if (!onPress) return inner;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
    >
      {inner}
    </Pressable>
  );
}

function Divider() {
  const { colors } = useTheme();
  return <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 2 }} />;
}

// ─── Main screen ─────────────────────────────────────────────────────────────

export default function SettingsScreen() {
  const router = useRouter();
  const { mode, setMode, colors } = useTheme();
  const { refresh } = useEntries();

  // AI consent
  const [aiConsent, setAiConsent] = useState(false);
  const [supportPromptEnabled, setSupportPromptEnabled] = useState(false);

  // Reminder
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState({ hour: 21, minute: 0 }); // default 9 PM
  const [showTimePicker, setShowTimePicker] = useState(false);

  // Export
  const [isExporting, setIsExporting] = useState(false);

  // Research mode
  const [researchMode, setResearchMode] = useState(false);
  const [isExportingSummary, setIsExportingSummary] = useState(false);

  // App lock
  const [lockEnabled, setLockEnabledState] = useState(false);
  const [lockAfter, setLockAfterState] = useState<LockAfterSeconds>(0);
  const [hasPinSet, setHasPinSet] = useState(false);
  const [biometricsAvailable, setBiometricsAvailable] = useState(false);
  const [showPinSetup, setShowPinSetup] = useState(false);

  useEffect(() => {
    getSetting('ai_consent').then((v) => setAiConsent(v === 'granted')).catch(() => {});
    getSetting('support_prompt_enabled')
      .then((value) => setSupportPromptEnabled(value === 'true'))
      .catch((error: unknown) => {
        Alert.alert(
          'Could not load support prompt setting',
          error instanceof Error ? error.message : 'The setting could not be loaded.',
        );
      });
    getSetting('reminder_enabled').then((v) => setReminderEnabled(v === 'true')).catch(() => {});
    getSetting('research_mode').then((v) => setResearchMode(v === 'true')).catch(() => {});
    getSetting('reminder_time').then((v) => {
      if (v) setReminderTime(parseTimeString(v));
    }).catch(() => {});
    // App lock
    isLockEnabled().then(setLockEnabledState).catch(() => {});
    getLockAfter().then(setLockAfterState).catch(() => {});
    getStoredPinHash().then((h) => setHasPinSet(!!h)).catch(() => {});
    isBiometricsAvailable().then(setBiometricsAvailable).catch(() => {});
  }, []);

  const handleToggleConsent = async (enabled: boolean) => {
    setAiConsent(enabled);
    await setSetting('ai_consent', enabled ? 'granted' : 'revoked');
  };

  const handleToggleSupportPrompt = async (enabled: boolean) => {
    try {
      await setSetting('support_prompt_enabled', enabled ? 'true' : 'false');
      setSupportPromptEnabled(enabled);
    } catch (error) {
      Alert.alert(
        'Could not update support prompt setting',
        error instanceof Error ? error.message : 'The setting could not be saved.',
      );
    }
  };

  const handleToggleReminder = async (enabled: boolean) => {
    if (enabled) {
      const granted = await requestNotificationPermissions();
      if (!granted) {
        Alert.alert(
          'Permission required',
          'Please enable notifications in system settings for reminders to work.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings() },
          ],
        );
        return;
      }
      await scheduleDailyReminder(reminderTime.hour, reminderTime.minute);
    } else {
      await cancelDailyReminder();
    }
    setReminderEnabled(enabled);
    await setSetting('reminder_enabled', enabled ? 'true' : 'false');
  };

  const handleTimeConfirm = async (hour: number, minute: number) => {
    setShowTimePicker(false);
    setReminderTime({ hour, minute });
    const timeStr = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
    await setSetting('reminder_time', timeStr);
    if (reminderEnabled) {
      await scheduleDailyReminder(hour, minute);
    }
  };

  const handleExport = useCallback(async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      await exportData();
    } catch (err: any) {
      Alert.alert('Export failed', err?.message ?? 'Could not export data.');
    } finally {
      setIsExporting(false);
    }
  }, [isExporting]);

  const handleToggleResearchMode = async (enabled: boolean) => {
    setResearchMode(enabled);
    await setSetting('research_mode', enabled ? 'true' : 'false');
  };

  const handleExportEvaluationSummary = async () => {
    if (isExportingSummary) return;
    try {
      setIsExportingSummary(true);
      const summary = await computeEvaluationSummary();
      const previewText = `• Days with entries: ${summary.totalDaysWithEntries}\n• Total entries: ${summary.totalEntriesCount}\n• AI suggestions: ${summary.aiSuggestions.acceptedCount} accepted, ${summary.aiSuggestions.changedCount} changed\n• Reflection reviews: ${summary.reflections.totalRated} (Avg: ${summary.reflections.averageRating ?? 'N/A'})\n• Ask answers rated: ${summary.askAnswers.totalRated}\n\nNotice: Absolutely no text or diary content is included.`;

      Alert.alert(
        'Export Evaluation Summary',
        `The following anonymous aggregates will be exported:\n\n${previewText}`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Share Summary',
            onPress: async () => {
              try {
                await shareEvaluationSummary(summary);
              } catch (err: any) {
                Alert.alert('Share Failed', err?.message || 'Could not share summary.');
              }
            },
          },
        ]
      );
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not compute evaluation summary.');
    } finally {
      setIsExportingSummary(false);
    }
  };

  const handleDeleteAll = () => {
    Alert.alert(
      'Delete all data',
      'This will permanently erase every entry, tag, draft, and setting. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete everything',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Are you absolutely sure?',
              'All journal data will be erased forever.',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Yes, delete all', style: 'destructive', onPress: confirmDeleteAll },
              ],
            );
          },
        },
      ],
    );
  };

  const confirmDeleteAll = async () => {
    try {
      const db = await getDatabase();
      await db.execAsync(`
        DELETE FROM chat_messages;
        DELETE FROM insights_cache;
        DELETE FROM ai_analysis;
        DELETE FROM entry_tags;
        DELETE FROM entries;
        DELETE FROM tags;
        DELETE FROM drafts;
        DELETE FROM settings;
      `);
      // Re-apply safe defaults after wipe
      await cancelDailyReminder();
      setAiConsent(false);
      setReminderEnabled(false);
      setReminderTime({ hour: 21, minute: 0 });
      await refresh();
      Alert.alert('Done', 'All data has been deleted.');
    } catch (err: any) {
      Alert.alert('Error', err?.message ?? 'Could not delete data.');
    }
  };

  return (
    <Screen>
      <AppText variant="display" accessibilityRole="header">Settings</AppText>

      {/* ── Appearance ── */}
      <View>
        <SectionHeader title="Appearance" />
        <Card style={{ gap: spacing.md }}>
          <AppText variant="caption" tone="muted">Theme</AppText>
          <SegmentedControl options={THEME_OPTIONS} value={mode} onChange={setMode} />
        </Card>
      </View>

      {/* ── Reminders ── */}
      <View>
        <SectionHeader title="Daily Reminder" />
        <Card style={{ gap: 0 }}>
          <SettingRow
            icon="notifications-outline"
            label="Daily journal reminder"
            sublabel="A gentle nudge to write each day"
            right={
              <Switch
                value={reminderEnabled}
                onValueChange={handleToggleReminder}
                trackColor={{ false: colors.surfaceAlt, true: colors.accent }}
                accessibilityLabel="Toggle daily reminder"
              />
            }
          />
          {reminderEnabled && (
            <>
              <Divider />
              <SettingRow
                icon="time-outline"
                label="Reminder time"
                sublabel={formatTime(reminderTime.hour, reminderTime.minute)}
                onPress={() => setShowTimePicker(true)}
                accessibilityLabel={`Change reminder time, currently ${formatTime(reminderTime.hour, reminderTime.minute)}`}
              />
            </>
          )}
        </Card>
      </View>

      {/* ── AI & Consent ── */}
      <View>
        <SectionHeader title="AI Reflection & Consent" />
        <Card style={{ gap: spacing.md }}>
          <SettingRow
            icon="sparkles-outline"
            label="Allow AI mood reflection"
            sublabel="Sends chosen entries to the AI backend. Revocable at any time."
            right={
              <Switch
                value={aiConsent}
                onValueChange={handleToggleConsent}
                trackColor={{ false: colors.surfaceAlt, true: colors.accent }}
                accessibilityLabel="Toggle AI consent"
              />
            }
          />
          <View style={{ backgroundColor: colors.surfaceAlt, borderRadius: 8, padding: spacing.md }}>
            <AppText variant="caption" tone="muted">
              AI reflections are observations about your writing — not medical or clinical assessments. Only
              the entries you explicitly trigger are sent to our backend and Groq API for processing, and
              your data is never sold or used for ads.
            </AppText>
          </View>
        </Card>
      </View>

      {/* ── Data ── */}
      <View>
        <SectionHeader title="Data" />
        <Card style={{ gap: 0 }}>
          <SettingRow
            icon="download-outline"
            label={isExporting ? 'Exporting…' : 'Export data'}
            sublabel="JSON + optional Markdown of all entries"
            onPress={isExporting ? undefined : handleExport}
            accessibilityLabel="Export all journal data"
          />
          <Divider />
          <SettingRow
            icon="trash-outline"
            label="Delete all data"
            sublabel="Permanently erases everything"
            onPress={handleDeleteAll}
            destructive
            accessibilityLabel="Delete all journal data"
          />
        </Card>
      </View>

      {/* ── Research & Evaluation Mode ── */}
      <View>
        <SectionHeader title="Research & Evaluation" />
        <Card style={{ gap: spacing.md }}>
          <SettingRow
            icon="analytics-outline"
            label="Research evaluation mode"
            sublabel="Allows participating in usability studies with voluntary aggregate exports."
            right={
              <Switch
                value={researchMode}
                onValueChange={handleToggleResearchMode}
                trackColor={{ false: colors.surfaceAlt, true: colors.accent }}
                accessibilityLabel="Toggle research mode"
              />
            }
          />
          {researchMode && (
            <>
              <Divider />
              <SettingRow
                icon="document-text-outline"
                label={isExportingSummary ? 'Preparing…' : 'Export evaluation summary'}
                sublabel="Share voluntary anonymous counts & ratings. Never includes entry text."
                onPress={isExportingSummary ? undefined : handleExportEvaluationSummary}
                accessibilityLabel="Export evaluation summary"
              />
              <View style={{ backgroundColor: colors.surfaceAlt, borderRadius: 8, padding: spacing.md }}>
                <AppText variant="caption" tone="muted">
                  The evaluation summary contains only aggregate numbers (days active, count of entries, AI mood agreement percentage, star ratings). You can preview the full summary before choosing to share it.
                </AppText>
              </View>
            </>
          )}
        </Card>
      </View>

      {/* ── Privacy ── */}
      <View>
        <SectionHeader title="Support" />
        <NeedSupportCard />
        <Card style={{ marginTop: spacing.md }}>
          <SettingRow
            icon="chatbubble-ellipses-outline"
            label="Optional support prompt"
            sublabel="Off by default. Uses local word matching after saving."
            right={
              <Switch
                value={supportPromptEnabled}
                onValueChange={handleToggleSupportPrompt}
                trackColor={{ false: colors.surfaceAlt, true: colors.accent }}
                accessibilityLabel="Toggle optional support prompt"
              />
            }
          />
          <AppText variant="caption" tone="muted" style={{ marginTop: spacing.sm }}>
            {SUPPORT_PROMPT_MESSAGE} This is not a diagnosis or crisis detection.
          </AppText>
        </Card>
      </View>

      <View>
        <SectionHeader title="Privacy" />
        <Card style={{ gap: spacing.md }}>
          <SettingRow
            icon="shield-checkmark-outline"
            label="Privacy & Data Details"
            sublabel="Learn what is stored locally vs sent to AI"
            onPress={() => router.push('/privacy')}
            accessibilityLabel="Open Privacy & Data Details screen"
          />
          <Divider />
          {[
            'Your journal is stored only on this device using SQLite.',
            'Nothing is sent to an AI service without your explicit consent.',
            'When AI is used, only the selected entry excerpts are transmitted — never your full journal.',
            'AI mood suggestions are reflections, not medical or clinical assessments.',
            'Chat history is stored only on this device and can be cleared at any time.',
          ].map((p) => (
            <View key={p} style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
              <Ionicons name="checkmark-circle-outline" size={18} color={colors.accent} style={{ marginTop: 2 }} />
              <AppText variant="bodySmall" tone="muted" style={{ flex: 1 }}>{p}</AppText>
            </View>
          ))}
        </Card>
      </View>

      <AppText variant="caption" tone="faint" style={{ textAlign: 'center' }}>
        Habitlog AI · version 1.0.0
      </AppText>

      <TimePickerModal
        visible={showTimePicker}
        hour={reminderTime.hour}
        minute={reminderTime.minute}
        onConfirm={handleTimeConfirm}
        onCancel={() => setShowTimePicker(false)}
      />
    </Screen>
  );
}

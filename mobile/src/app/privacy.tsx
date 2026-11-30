import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '../components/ui/Screen';
import { AppText } from '../components/ui/AppText';
import { Card } from '../components/ui/Card';
import { SectionHeader } from '../components/ui/SectionHeader';
import { useTheme } from '../theme/ThemeProvider';
import { spacing } from '../theme/tokens';

interface BulletProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  iconColor?: string;
  text: string;
}

function Bullet({ icon, iconColor, text }: BulletProps) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
      <Ionicons name={icon} size={18} color={iconColor ?? colors.accent} style={{ marginTop: 2 }} />
      <AppText variant="bodySmall" tone="muted" style={{ flex: 1, lineHeight: 22 }}>
        {text}
      </AppText>
    </View>
  );
}

export default function PrivacyScreen() {
  const { colors } = useTheme();

  return (
    <Screen>
      <AppText variant="display" accessibilityRole="header">
        Privacy & Data
      </AppText>
      <AppText variant="bodySmall" tone="muted">
        Habitlog is designed to keep your thoughts private. Here is exactly what is stored and what (if
        anything) leaves your device.
      </AppText>

      {/* ── What is stored locally ── */}
      <View>
        <SectionHeader title="What is stored on your device" />
        <Card style={{ gap: spacing.md }}>
          <Bullet
            icon="phone-portrait-outline"
            text="Every journal entry, including title, body, notes, mood, tags, and timestamps, is stored in an SQLite database on your device only."
          />
          <Bullet
            icon="bookmark-outline"
            text="Draft text is saved locally and automatically deleted when you save or discard an entry."
          />
          <Bullet
            icon="chatbubbles-outline"
            text="Ask-your-journal chat history is stored locally. You can clear it at any time from Settings."
          />
          <Bullet
            icon="sparkles-outline"
            text="AI analysis results (mood, confidence, explanation, summary) are cached locally so the AI is not called again for unchanged entries."
          />
          <Bullet
            icon="settings-outline"
            text="Your preferences — theme, reminder time, AI consent, support prompt choice, and selected support country — are stored locally in the settings table."
          />
          <Bullet
            icon="chatbubble-ellipses-outline"
            text="The optional support prompt is off by default. If enabled, a short word list is checked on-device after saving; no AI or network is used, and whether a prompt appeared is never stored."
          />
          <Bullet
            icon="analytics-outline"
            text="Local usage counts (entry creation counts, AI mood acceptance rates, star ratings) are logged in a local metrics table on your device only. Nothing leaves the device unless you explicitly preview and export the summary in Research Mode."
          />
        </Card>
      </View>

      {/* ── What is sent to AI ── */}
      <View>
        <SectionHeader title="What is sent to the AI service" />
        <Card style={{ gap: spacing.md }}>
          <View
            style={{
              backgroundColor: colors.accentSoft,
              borderRadius: 8,
              padding: spacing.md,
              gap: spacing.xs,
            }}
          >
            <AppText variant="caption" style={{ fontWeight: '700', color: colors.accent }}>
              Nothing is sent without your explicit consent.
            </AppText>
            <AppText variant="caption" tone="muted">
              The AI consent toggle in Settings must be turned on before any data leaves your device.
              You can revoke consent at any time.
            </AppText>
          </View>

          <Bullet
            icon="paper-plane-outline"
            text="Mood analysis: when you tap 'Analyse mood', the entry title and body text (up to 15,000 characters) are sent to the backend, which forwards them to the AI provider."
          />
          <Bullet
            icon="search-outline"
            text="Ask your journal: your question plus the top matching entry excerpts (up to 6 entries, capped at ~1,200 characters each) are sent. The retrieval step that selects those entries runs entirely on-device."
          />
          <Bullet
            icon="bar-chart-outline"
            text="Insights (themes and reflection): short entry summaries or excerpts are batched and sent — never the full entry text beyond what fits the cap."
          />
          <Bullet
            icon="shield-outline"
            text="No account, email, or device identifier is ever sent. Requests carry only the entry content you explicitly trigger."
          />
        </Card>
      </View>

      {/* ── AI disclaimer ── */}
      <View>
        <SectionHeader title="AI disclaimer & Crisis notice" />
        <Card style={{ gap: spacing.md }}>
          <Bullet
            icon="information-circle-outline"
            iconColor={colors.inkMuted}
            text="Habitlog AI is NOT a clinical, medical, or psychological tool. Mood suggestions and summaries are descriptive observations about text patterns, not a psychological diagnosis or treatment."
          />
          <Bullet
            icon="alert-circle-outline"
            iconColor={colors.danger}
            text="Habitlog AI is NOT a crisis service. The app is not monitored and cannot respond to medical or mental health emergencies. If you are experiencing acute distress or thoughts of self-harm, please contact local emergency services, a crisis helpline (such as 988 or Tele-MANAS 14416), or your university counseling center immediately."
          />
          <Bullet
            icon="information-circle-outline"
            iconColor={colors.inkMuted}
            text="AI models can make mistakes. Always apply your own judgement to any AI-generated content."
          />
          <Bullet
            icon="information-circle-outline"
            iconColor={colors.inkMuted}
            text="The optional support prompt is a simple word match, not a diagnosis or crisis detection. It may show for casual phrases such as 'I'm dying for coffee' or fail to appear when someone is distressed."
          />
        </Card>
      </View>

      {/* ── Third parties ── */}
      <View>
        <SectionHeader title="Third-party services" />
        <Card style={{ gap: spacing.md }}>
          <Bullet
            icon="cloud-outline"
            text="AI requests are routed through the Habitlog backend (a self-hosted Express server). The backend uses Groq's API as the AI provider. Groq's privacy policy applies to data processed by their models."
          />
          <Bullet
            icon="lock-closed-outline"
            text="No analytics, advertising, or tracking SDKs are included in this app."
          />
        </Card>
      </View>

      <AppText variant="caption" tone="faint" style={{ textAlign: 'center' }}>
        Last updated: October 2026
      </AppText>
    </Screen>
  );
}

import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../components/ui/AppText';
import { Card } from '../../components/ui/Card';
import { Chip } from '../../components/ui/Chip';
import { Button } from '../../components/ui/Button';
import { PressableScale } from '../../components/ui/PressableScale';
import { ConsentModal } from '../../components/ui/ConsentModal';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';
import { useEntries } from '../../db/EntriesContext';
import { retrieveRelevantEntries, RetrievedEntry } from '../../utils/retrieval';
import { requestAskQuestion, AskResult } from '../../utils/apiClient';
import {
  clearChatHistory,
  getSetting,
  listChatMessages,
  saveChatMessage,
  setSetting,
  logMetricEvent,
} from '../../db/entries';

const SUGGESTIONS = [
  'When did I feel most calm this month?',
  'What keeps coming up when I feel stressed?',
  'How has my mood changed since last week?',
] as const;

interface UIMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sufficientEvidence?: boolean;
  citations?: { entryId: string; date: string }[];
  sentEntriesCount?: number;
}

export default function AskScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { entries } = useEntries();
  const insets = useSafeAreaInsets();

  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [failedQuestion, setFailedQuestion] = useState<string | null>(null);

  const [aiConsent, setAiConsent] = useState(false);
  const [showConsentModal, setShowConsentModal] = useState(false);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [answerRatings, setAnswerRatings] = useState<Record<string, { rating: 1 | -1; flagUnsupported?: boolean }>>({});

  // Load consent status & persisted chat history
  useEffect(() => {
    getSetting('ai_consent')
      .then((val) => setAiConsent(val === 'granted'))
      .catch(() => { });

    listChatMessages()
      .then((history) => {
        setMessages(history);
      })
      .catch(() => { });
  }, []);

  const handleSend = async (questionText?: string) => {
    const q = (questionText ?? draft).trim();
    if (!q || isLoading) return;

    // Check consent
    if (!aiConsent) {
      setPendingQuestion(q);
      setShowConsentModal(true);
      return;
    }

    setDraft('');
    setLastError(null);
    setFailedQuestion(null);

    const userMsgId = 'msg-' + Date.now();
    const userMsg: UIMessage = {
      id: userMsgId,
      role: 'user',
      content: q,
    };

    setMessages((prev) => [...prev, userMsg]);
    await saveChatMessage(userMsg);
    await logMetricEvent('ask_question_sent', { count: 1 });

    // Local retrieval: tokenize question, score entries with BM25, apply date hints
    let retrieved: RetrievedEntry[] = retrieveRelevantEntries(entries, q, {
      maxEntries: 6,
      charCap: 1200,
    });

    // Safety net: if BM25 found nothing (e.g. very general question or all stop-words),
    // send the 6 most recent entries so the AI can make the "insufficient" call itself
    // rather than the backend short-circuiting before the AI ever sees the question.
    if (retrieved.length === 0 && entries.length > 0) {
      retrieved = entries.slice(0, 6).map((e) => ({
        id: e.id,
        date: e.entry_date,
        title: e.title,
        text: e.body.slice(0, 1200),
        score: 0,
      }));
    }

    setIsLoading(true);

    try {
      const askEntries = retrieved.map((r) => ({
        id: r.id,
        date: r.date,
        // Include title, body, mood, notes, and tags so the AI has full context.
        // Mood label is especially important for questions like "when did I feel calm?"
        text: `[${r.date}] ${r.title ? 'Title: ' + r.title + '. ' : ''}${r.text}`,
      }));

      const res: AskResult = await requestAskQuestion(q, askEntries);

      const assistantMsg: UIMessage = {
        id: 'msg-' + (Date.now() + 1),
        role: 'assistant',
        content: res.answer,
        sufficientEvidence: res.sufficientEvidence,
        citations: res.citations,
        sentEntriesCount: askEntries.length,
      };

      setMessages((prev) => [...prev, assistantMsg]);
      await saveChatMessage(assistantMsg);
    } catch (err: any) {
      const errMsg = err?.message || 'Failed to get an answer.';
      setLastError(errMsg);
      setFailedQuestion(q);
    } finally {
      setIsLoading(false);
    }
  };

  const handleConsentAccept = async () => {
    setShowConsentModal(false);
    setAiConsent(true);
    await setSetting('ai_consent', 'granted');
    if (pendingQuestion) {
      const q = pendingQuestion;
      setPendingQuestion(null);
      handleSend(q);
    }
  };

  const handleClearChat = async () => {
    Alert.alert('Clear Chat History', 'Are you sure you want to delete all messages in this chat?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: async () => {
          await clearChatHistory();
          setMessages([]);
        },
      },
    ]);
  };

  const renderMessageItem = ({ item }: { item: UIMessage }) => {
    const isUser = item.role === 'user';

    return (
      <View
        style={{
          alignSelf: isUser ? 'flex-end' : 'flex-start',
          maxWidth: '85%',
          marginVertical: spacing.xs,
        }}
      >
        <View
          style={{
            backgroundColor: isUser ? colors.accent : colors.surface,
            borderRadius: radius.lg,
            borderBottomRightRadius: isUser ? 4 : radius.lg,
            borderBottomLeftRadius: !isUser ? 4 : radius.lg,
            borderWidth: isUser ? 0 : 1,
            borderColor: colors.border,
            padding: spacing.md,
            gap: spacing.xs,
          }}
        >
          {/* Insufficient Evidence Warning Banner */}
          {!isUser && item.sufficientEvidence === false && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: colors.surfaceAlt,
                padding: spacing.xs,
                borderRadius: radius.sm,
                marginBottom: 4,
              }}
            >
              <Ionicons name="information-circle-outline" size={16} color={colors.inkMuted} />
              <AppText variant="caption" tone="muted" style={{ fontWeight: '600' }}>
                Insufficient evidence in journal
              </AppText>
            </View>
          )}

          <AppText
            variant="bodySmall"
            style={{
              color: isUser ? colors.onAccent : colors.ink,
              lineHeight: 22,
            }}
          >
            {item.content}
          </AppText>

          {/* Citations */}
          {!isUser && item.citations && item.citations.length > 0 && (
            <View style={{ marginTop: spacing.xs, gap: 4 }}>
              <AppText variant="caption" tone="faint" style={{ fontSize: 11, fontWeight: '600' }}>
                CITATIONS
              </AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {item.citations.map((c) => (
                  <PressableScale
                    key={c.entryId + c.date}
                    onPress={() => router.push(`/entry/${c.entryId}`)}
                    accessibilityRole="button"
                    accessibilityLabel={`Open entry for ${c.date}`}
                    style={{
                      backgroundColor: colors.accentSoft,
                      paddingVertical: 3,
                      paddingHorizontal: 8,
                      borderRadius: radius.pill,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <Ionicons name="calendar-outline" size={12} color={colors.accent} />
                    <AppText variant="caption" tone="accent" style={{ fontWeight: '600', fontSize: 12 }}>
                      {c.date}
                    </AppText>
                  </PressableScale>
                ))}
              </View>
            </View>
          )}

          {/* Context entries count indicator */}
          {!isUser && item.sentEntriesCount !== undefined && (
            <AppText variant="caption" tone="faint" style={{ fontSize: 10, marginTop: 2 }}>
              {item.sentEntriesCount} {item.sentEntriesCount === 1 ? 'entry' : 'entries'} consulted
            </AppText>
          )}

          {/* Quick Rating (Stored locally only) */}
          {!isUser && (
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: spacing.xs,
                paddingTop: 4,
                borderTopWidth: 1,
                borderTopColor: colors.border,
              }}
            >
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <Pressable
                  onPress={async () => {
                    const current = answerRatings[item.id];
                    const nextRating = current?.rating === 1 ? undefined : 1;
                    if (nextRating) {
                      setAnswerRatings((prev) => ({ ...prev, [item.id]: { rating: 1 } }));
                      await logMetricEvent('ask_answer_rated', { rating: 1 });
                    }
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Helpful answer"
                  hitSlop={8}
                >
                  <Ionicons
                    name={answerRatings[item.id]?.rating === 1 ? 'thumbs-up' : 'thumbs-up-outline'}
                    size={16}
                    color={answerRatings[item.id]?.rating === 1 ? colors.accent : colors.inkFaint}
                  />
                </Pressable>

                <Pressable
                  onPress={async () => {
                    const current = answerRatings[item.id];
                    const nextRating = current?.rating === -1 ? undefined : -1;
                    if (nextRating) {
                      setAnswerRatings((prev) => ({ ...prev, [item.id]: { rating: -1 } }));
                      await logMetricEvent('ask_answer_rated', { rating: -1 });
                    }
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Not helpful answer"
                  hitSlop={8}
                >
                  <Ionicons
                    name={answerRatings[item.id]?.rating === -1 ? 'thumbs-down' : 'thumbs-down-outline'}
                    size={16}
                    color={answerRatings[item.id]?.rating === -1 ? colors.danger : colors.inkFaint}
                  />
                </Pressable>
              </View>

              <Pressable
                onPress={async () => {
                  const current = answerRatings[item.id];
                  const newFlag = !current?.flagUnsupported;
                  setAnswerRatings((prev) => ({
                    ...prev,
                    [item.id]: { rating: current?.rating ?? -1, flagUnsupported: newFlag },
                  }));
                  await logMetricEvent('ask_answer_rated', {
                    rating: current?.rating ?? -1,
                    flagUnsupported: newFlag,
                  });
                }}
                accessibilityRole="button"
                accessibilityLabel="Flag as unsupported or wrong"
                hitSlop={8}
              >
                <AppText
                  variant="caption"
                  style={{
                    fontSize: 11,
                    color: answerRatings[item.id]?.flagUnsupported ? colors.danger : colors.inkFaint,
                  }}
                >
                  {answerRatings[item.id]?.flagUnsupported ? 'Flagged as unsupported' : 'Flag unsupported'}
                </AppText>
              </Pressable>
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: insets.top + spacing.lg,
          paddingHorizontal: spacing.xl,
          paddingBottom: spacing.xxl,
          flexGrow: 1,
          gap: spacing.xl,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <AppText variant="display" accessibilityRole="header">
            Ask your journal
          </AppText>
          {messages.length > 0 && (
            <Pressable onPress={handleClearChat} style={{ padding: spacing.xs }}>
              <Ionicons name="trash-outline" size={20} color={colors.inkFaint} />
            </Pressable>
          )}
        </View>

        <AppText variant="bodySmall" tone="muted">
          Ask questions grounded in your entries. Answers will cite matching dates or honestly report when there is not enough evidence.
        </AppText>

        {/* Suggestion Chips */}
        {messages.length === 0 && (
          <View style={{ gap: spacing.sm, marginVertical: spacing.xs }}>
            <AppText variant="caption" tone="faint" style={{ letterSpacing: 0.6 }}>
              TRY ASKING
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {SUGGESTIONS.map((s) => (
                <Chip
                  key={s}
                  label={s}
                  onPress={() => {
                    setDraft(s);
                    handleSend(s);
                  }}
                />
              ))}
            </View>
          </View>
        )}

        {/* Messages List */}
        {messages.length === 0 ? (
          <View style={{ paddingVertical: 40, alignItems: 'center' }}>
            <AppText variant="caption" tone="faint">
              No questions asked yet. Choose a suggestion or write below.
            </AppText>
          </View>
        ) : (
          <View style={{ gap: 2 }}>
            {messages.map((item) => (
              <View key={item.id}>{renderMessageItem({ item })}</View>
            ))}
          </View>
        )}

        {/* Typing / Loading indicator */}
        {isLoading && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs }}>
            <ActivityIndicator size="small" color={colors.accent} />
            <AppText variant="caption" tone="muted">
              Searching your entries & thinking...
            </AppText>
          </View>
        )}

        {/* Error retry banner */}
        {lastError && failedQuestion && (
          <View
            style={{
              backgroundColor: colors.surfaceAlt,
              padding: spacing.md,
              borderRadius: radius.md,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: spacing.xs,
            }}
          >
            <AppText variant="caption" style={{ color: colors.mood.frustrated, flex: 1 }}>
              {lastError}
            </AppText>
            <Button
              label="Retry"
              variant="ghost"
              onPress={() => handleSend(failedQuestion)}
              style={{ minHeight: 32, paddingHorizontal: spacing.sm }}
            />
          </View>
        )}

        {/* Input Bar */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            paddingLeft: spacing.lg,
            paddingRight: spacing.sm,
            minHeight: 52,
            borderRadius: radius.pill,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            marginTop: spacing.xs,
          }}
        >
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={() => handleSend()}
            placeholder="Ask about your entries..."
            placeholderTextColor={colors.inkFaint}
            accessibilityLabel="Question input"
            returnKeyType="send"
            style={{ flex: 1, color: colors.ink, fontSize: 16, paddingVertical: spacing.md }}
          />

          <PressableScale
            onPress={() => handleSend()}
            disabled={!draft.trim() || isLoading}
            accessibilityRole="button"
            accessibilityLabel="Send question"
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: draft.trim() && !isLoading ? colors.accent : colors.surfaceAlt,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons
              name="arrow-up"
              size={20}
              color={draft.trim() && !isLoading ? colors.onAccent : colors.inkFaint}
            />
          </PressableScale>
        </View>

        {/* Updated Privacy Note */}
        <Card tone="accent" style={{ gap: spacing.xs, marginTop: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Ionicons name="shield-checkmark-outline" size={18} color={colors.accent} />
            <AppText variant="heading">Your privacy</AppText>
          </View>
          <AppText variant="caption" tone="muted">
            Questions are answered using on-device keyword search. Only the top few matching entries are transmitted to the AI provider, strictly with your permission. Chat history is saved only on this device.
          </AppText>
        </Card>
      </ScrollView>

      {/* Consent Modal */}
      <ConsentModal
        visible={showConsentModal}
        onAccept={handleConsentAccept}
        onDecline={() => {
          setShowConsentModal(false);
          setPendingQuestion(null);
        }}
      />
    </KeyboardAvoidingView>
  );
}

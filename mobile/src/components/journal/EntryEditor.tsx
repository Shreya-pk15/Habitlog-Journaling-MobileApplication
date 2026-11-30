import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { AppText } from '../../components/ui/AppText';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { ConsentModal } from '../../components/ui/ConsentModal';
import { SuggestionCard } from './SuggestionCard';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';
import { MOODS, type Mood } from '../../types';
import { MOOD_LABELS } from '../../constants/moods';
import { Entry, DraftPayload, AIAnalysis, MoodSource } from '../../db/types';
import { deleteDraft, getDraft, getSetting, saveDraft, setSetting, saveAIAnalysis, logMetricEvent } from '../../db/entries';
import { computeContentHash, requestEntryAnalysis } from '../../utils/apiClient';
import { shouldOfferSupportPrompt, SUPPORT_PROMPT_MESSAGE } from '../../utils/support';

const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 30;
const MAX_TITLE_LENGTH = 120;
const MAX_BODY_LENGTH = 10000;
const MAX_NOTES_LENGTH = 2000;

function normalizeTag(raw: string): string {
  return raw.replace(/^#+/, '').trim().toLowerCase().slice(0, MAX_TAG_LENGTH);
}

interface EntryEditorProps {
  initialEntry?: Entry | null;
  prompt?: string;
  isNew?: boolean;
  onSave: (data: {
    title: string;
    body: string;
    notes: string;
    mood: Mood | null;
    mood_source: MoodSource | null;
    tags: string[];
    aiAnalysis?: AIAnalysis | null;
  }) => Promise<void>;
  onDelete?: () => Promise<void>;
}

export function EntryEditor({
  initialEntry,
  prompt,
  isNew = false,
  onSave,
  onDelete,
}: EntryEditorProps) {
  const router = useRouter();
  const { colors } = useTheme();

  const draftKey = isNew ? 'new' : initialEntry?.id ?? 'unknown';

  const [title, setTitle] = useState(initialEntry?.title ?? '');
  const [body, setBody] = useState(initialEntry?.body ?? '');
  const [notes, setNotes] = useState(initialEntry?.notes ?? '');
  const [mood, setMood] = useState<Mood | null>(initialEntry?.mood ?? null);
  const [moodSource, setMoodSource] = useState<MoodSource | null>(initialEntry?.mood_source ?? null);
  const [tags, setTags] = useState<string[]>(initialEntry?.tags ?? []);
  const [tagDraft, setTagDraft] = useState('');

  const [aiAnalysis, setAiAnalysis] = useState<AIAnalysis | null>(initialEntry?.ai_analysis ?? null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [showConsentModal, setShowConsentModal] = useState(false);
  const [dismissedSuggestion, setDismissedSuggestion] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDraftLoaded, setIsDraftLoaded] = useState(false);
  const [hasRestoredDraft, setHasRestoredDraft] = useState(false);

  const autosaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isDiscardedOrSavedRef = useRef<boolean>(false);

  // Load draft on mount
  useEffect(() => {
    let isMounted = true;
    getDraft(draftKey)
      .then((draft) => {
        if (!isMounted) return;
        if (draft) {
          // If editing an existing entry, check if draft has changes over initialEntry
          if (!initialEntry || draft.body || draft.title || draft.notes || draft.mood || draft.tags?.length) {
            setTitle(draft.title ?? '');
            setBody(draft.body ?? '');
            setNotes(draft.notes ?? '');
            setMood(draft.mood ?? null);
            setTags(draft.tags ?? []);
            setHasRestoredDraft(true);
          }
        }
      })
      .finally(() => {
        if (isMounted) setIsDraftLoaded(true);
      });

    return () => {
      isMounted = false;
    };
  }, [draftKey]);

  // Debounced autosave (~800ms)
  useEffect(() => {
    if (!isDraftLoaded || isDiscardedOrSavedRef.current) return;

    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
    }

    autosaveTimerRef.current = setTimeout(async () => {
      if (isDiscardedOrSavedRef.current) return;
      const payload: DraftPayload = {
        title,
        body,
        notes,
        mood,
        tags,
      };

      // Only save if there's any non-empty data or if editing existing
      const hasContent = Boolean(
        title.trim() || body.trim() || notes.trim() || mood || tags.length
      );
      if (hasContent) {
        await saveDraft(draftKey, payload).catch(() => {});
      } else {
        await deleteDraft(draftKey).catch(() => {});
      }
    }, 800);

    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
    };
  }, [title, body, notes, mood, tags, isDraftLoaded, draftKey]);

  const triggerAnalysis = async () => {
    const trimmedBody = body.trim();
    if (!trimmedBody) {
      Alert.alert('Empty Entry', 'Please write something before requesting mood analysis.');
      return;
    }

    // Check if consent has been granted
    const consent = await getSetting('ai_consent');
    if (consent !== 'granted') {
      setShowConsentModal(true);
      return;
    }

    await performAnalysis();
  };

  const performAnalysis = async () => {
    const currentHash = computeContentHash(title, body);

    // Skip re-analysis if content hasn't changed and analysis already exists
    if (aiAnalysis && aiAnalysis.content_hash === currentHash) {
      setDismissedSuggestion(false);
      Alert.alert('Already Analyzed', 'Analysis is up to date for this text content.');
      return;
    }

    try {
      setIsAnalyzing(true);
      const res = await requestEntryAnalysis(body, title);
      const newAnalysis: AIAnalysis = {
        entry_id: initialEntry?.id || 'temp',
        mood: res.analysis.mood,
        confidence: res.analysis.confidence,
        explanation: res.analysis.explanation,
        summary: res.analysis.summary,
        model: res.model,
        content_hash: currentHash,
        analyzed_at: Date.now(),
      };

      setAiAnalysis(newAnalysis);
      setDismissedSuggestion(false);
      await logMetricEvent('ai_mood_suggested', {
        suggestedMood: res.analysis.mood,
      });
    } catch (err: any) {
      Alert.alert('Analysis Failed', err?.message || 'Could not reach AI reflection service.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleConsentAccept = async () => {
    setShowConsentModal(false);
    await setSetting('ai_consent', 'granted');
    await performAnalysis();
  };

  const commitTag = (raw: string) => {
    const tag = normalizeTag(raw);
    if (tag && !tags.includes(tag) && tags.length < MAX_TAGS) setTags((t) => [...t, tag]);
    setTagDraft('');
  };

  const onTagChange = (text: string) => {
    if (/[,\s]$/.test(text)) commitTag(text);
    else setTagDraft(text);
  };

  const handleSave = async () => {
    const trimmedBody = body.trim();
    if (!trimmedBody) {
      Alert.alert('Body is required', 'Please write something before saving your entry.');
      return;
    }
    if (body.length > MAX_BODY_LENGTH) {
      Alert.alert('Body too long', `Maximum allowed length is ${MAX_BODY_LENGTH} characters.`);
      return;
    }
    if (title.length > MAX_TITLE_LENGTH) {
      Alert.alert('Title too long', `Maximum allowed length is ${MAX_TITLE_LENGTH} characters.`);
      return;
    }
    if (notes.length > MAX_NOTES_LENGTH) {
      Alert.alert('Notes too long', `Maximum allowed length is ${MAX_NOTES_LENGTH} characters.`);
      return;
    }

    try {
      setIsSaving(true);
      isDiscardedOrSavedRef.current = true;
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);

      await onSave({
        title: title.trim(),
        body: trimmedBody,
        notes: notes.trim(),
        mood,
        mood_source: moodSource,
        tags,
        aiAnalysis,
      });

      // Delete the saved draft on successful save
      await deleteDraft(draftKey).catch(() => {});
      let offerSupportPrompt = false;
      try {
        const promptEnabled = await getSetting('support_prompt_enabled');
        offerSupportPrompt = promptEnabled === 'true'
          && shouldOfferSupportPrompt([title, trimmedBody, notes].join(' '));
      } catch (error) {
        console.error('Could not read the optional support prompt setting.', error);
      }

      if (offerSupportPrompt) {
        Alert.alert(
          'Need support?',
          SUPPORT_PROMPT_MESSAGE,
          [
            { text: 'Not now', style: 'cancel', onPress: () => router.back() },
            { text: 'See support options', onPress: () => router.replace('/support') },
          ],
          { cancelable: false },
        );
      } else {
        router.back();
      }
    } catch (err: any) {
      isDiscardedOrSavedRef.current = false;
      Alert.alert('Error', err?.message || 'Failed to save entry.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDiscard = () => {
    Alert.alert(
      'Discard draft?',
      'Any unsaved changes will be permanently discarded.',
      [
        { text: 'Keep editing', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: async () => {
            isDiscardedOrSavedRef.current = true;
            if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
            await deleteDraft(draftKey).catch(() => {});
            router.back();
          },
        },
      ]
    );
  };

  const handleDelete = () => {
    if (!onDelete) return;
    Alert.alert(
      'Delete entry',
      'Are you sure you want to permanently delete this entry? This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setIsDeleting(true);
              isDiscardedOrSavedRef.current = true;
              if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
              await deleteDraft(draftKey).catch(() => {});
              await onDelete();
              router.back();
            } catch (err: any) {
              isDiscardedOrSavedRef.current = false;
              Alert.alert('Error', err?.message || 'Failed to delete entry.');
            } finally {
              setIsDeleting(false);
            }
          },
        },
      ]
    );
  };

  const words = body.trim() ? body.trim().split(/\s+/).length : 0;
  const isSaveDisabled = isSaving || !body.trim();

  const inputStyle = {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.lg,
    color: colors.ink,
    fontSize: 16,
  } as const;

  if (!isDraftLoaded) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={{ padding: spacing.xl, gap: spacing.lg, paddingBottom: spacing.xxxl }}
        keyboardShouldPersistTaps="handled"
      >
        {hasRestoredDraft && (
          <View
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.accent,
              borderWidth: 1,
              borderRadius: radius.md,
              padding: spacing.md,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <AppText variant="caption" tone="accent">
              Restored unsaved draft
            </AppText>
            <AppText
              variant="caption"
              tone="faint"
              style={{ textDecorationLine: 'underline' }}
              onPress={handleDiscard}
            >
              Discard draft
            </AppText>
          </View>
        )}

        {prompt ? (
          <View style={{ backgroundColor: colors.accentSoft, borderRadius: radius.md, padding: spacing.lg }}>
            <AppText variant="prompt" tone="accent" style={{ fontSize: 17, lineHeight: 24 }}>
              {prompt}
            </AppText>
          </View>
        ) : null}

        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Title"
          placeholderTextColor={colors.inkFaint}
          accessibilityLabel="Title"
          maxLength={MAX_TITLE_LENGTH}
          style={[inputStyle, { fontSize: 22, fontWeight: '600' }]}
        />

        <View style={{ gap: spacing.sm }}>
          <AppText variant="caption" tone="muted">
            💡 Not sure what to write? Try: how your day felt, one thing on your mind, or a small win today.
          </AppText>
          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder="Write freely. This stays on your device."
            placeholderTextColor={colors.inkFaint}
            accessibilityLabel="Entry text"
            multiline
            textAlignVertical="top"
            maxLength={MAX_BODY_LENGTH}
            style={[inputStyle, { minHeight: 220, lineHeight: 24 }]}
          />
          <AppText variant="caption" tone="faint" style={{ textAlign: 'right' }}>
            {words} {words === 1 ? 'word' : 'words'}
          </AppText>
        </View>

        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <AppText variant="heading">How are you feeling?</AppText>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              {moodSource === 'ai' ? (
                <Button
                  label="Change"
                  variant="secondary"
                  onPress={() => setMoodSource('user')}
                  style={{ minHeight: 36, paddingHorizontal: spacing.md }}
                />
              ) : null}
              <Button
                label={isAnalyzing ? 'Reflecting...' : 'Analyze mood'}
                variant="secondary"
                icon="sparkles"
                disabled={isAnalyzing || !body.trim()}
                onPress={triggerAnalysis}
                style={{ minHeight: 36, paddingHorizontal: spacing.md }}
              />
            </View>
          </View>

          {/* AI Suggestion Card */}
          {aiAnalysis && !dismissedSuggestion ? (
            <SuggestionCard
              mood={aiAnalysis.mood}
              confidence={aiAnalysis.confidence}
              explanation={aiAnalysis.explanation}
              summary={aiAnalysis.summary}
              onAccept={() => {
                setMood(aiAnalysis.mood);
                setMoodSource('ai');
                setDismissedSuggestion(true);
                logMetricEvent('ai_mood_accepted', {
                  suggestedMood: aiAnalysis.mood,
                  chosenMood: aiAnalysis.mood,
                });
              }}
              onChange={() => {
                setMoodSource('user');
                setDismissedSuggestion(true);
                logMetricEvent('ai_mood_changed', {
                  suggestedMood: aiAnalysis.mood,
                });
              }}
              onDismiss={() => setDismissedSuggestion(true)}
            />
          ) : null}

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {MOODS.map((m) => (
              <Chip
                key={m}
                label={MOOD_LABELS[m]}
                dotColor={colors.mood[m]}
                selected={mood === m}
                onPress={
                  moodSource === 'ai'
                    ? undefined
                    : () => {
                        setMood(mood === m ? null : m);
                        setMoodSource('user');
                      }
                }
              />
            ))}
          </View>
          <AppText variant="caption" tone="faint">
            You choose your mood. AI suggestions will be optional and always editable.
          </AppText>
        </View>

        <View style={{ gap: spacing.sm }}>
          <AppText variant="heading">Tags</AppText>
          {tags.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {tags.map((t) => (
                <Chip
                  key={t}
                  label={`#${t}  ×`}
                  selected
                  onPress={() => setTags((cur) => cur.filter((x) => x !== t))}
                />
              ))}
            </View>
          ) : null}
          <TextInput
            value={tagDraft}
            onChangeText={onTagChange}
            onSubmitEditing={() => commitTag(tagDraft)}
            placeholder={tags.length >= MAX_TAGS ? 'Tag limit reached' : 'Add a tag, then comma or space'}
            placeholderTextColor={colors.inkFaint}
            accessibilityLabel="Add tag"
            autoCapitalize="none"
            autoCorrect={false}
            editable={tags.length < MAX_TAGS}
            style={inputStyle}
          />
        </View>

        <View style={{ gap: spacing.sm }}>
          <AppText variant="heading">Notes (optional)</AppText>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Anything to remember about this entry"
            placeholderTextColor={colors.inkFaint}
            accessibilityLabel="Notes"
            multiline
            textAlignVertical="top"
            maxLength={MAX_NOTES_LENGTH}
            style={[inputStyle, { minHeight: 80 }]}
          />
        </View>

        <View style={{ gap: spacing.md, marginTop: spacing.md }}>
          <Button
            label={isSaving ? 'Saving...' : 'Save entry'}
            icon="checkmark"
            disabled={isSaveDisabled}
            onPress={handleSave}
          />

          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <Button
              label="Discard"
              variant="ghost"
              onPress={handleDiscard}
              style={{ flex: 1 }}
            />

            {!isNew && onDelete ? (
              <Button
                label={isDeleting ? 'Deleting...' : 'Delete'}
                variant="ghost"
                icon="trash-outline"
                disabled={isDeleting}
                onPress={handleDelete}
                style={{ flex: 1, backgroundColor: colors.mood.frustrated }}
              />
            ) : null}
          </View>
        </View>
      </ScrollView>

      {/* Consent Modal */}
      <ConsentModal
        visible={showConsentModal}
        onAccept={handleConsentAccept}
        onDecline={() => setShowConsentModal(false)}
      />
    </KeyboardAvoidingView>
  );
}

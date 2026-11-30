import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { EntryEditor } from '../../components/journal/EntryEditor';
import { useEntry } from '../../db/EntriesContext';
import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from '../../components/ui/AppText';
import { Button } from '../../components/ui/Button';
import { saveAIAnalysis } from '../../db/entries';

export default function EditEntryScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { entry, isLoading, update, remove } = useEntry(id);

  if (isLoading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: colors.bg,
        }}
      >
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  if (!entry || !entry.id) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: colors.bg,
          padding: 24,
          gap: 16,
        }}
      >
        <AppText variant="title">Entry not found</AppText>
        <AppText variant="bodySmall" tone="muted">
          This entry may have been deleted.
        </AppText>
        <Button label="Go back" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <EntryEditor
      key={entry.id}
      initialEntry={entry}
      onSave={async (data) => {
        await update({
          title: data.title,
          body: data.body,
          notes: data.notes,
          mood: data.mood,
          mood_source: data.mood_source,
          tags: data.tags,
        });

        if (data.aiAnalysis) {
          await saveAIAnalysis({
            ...data.aiAnalysis,
            entry_id: entry.id,
          });
        }
      }}
      onDelete={async () => {
        await remove();
      }}
    />
  );
}


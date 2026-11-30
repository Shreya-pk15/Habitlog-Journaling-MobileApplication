import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { EntryEditor } from '../../components/journal/EntryEditor';
import { useEntries } from '../../db/EntriesContext';
import { logMetricEvent, saveAIAnalysis } from '../../db/entries';

export default function NewEntryScreen() {
  const { prompt } = useLocalSearchParams<{ prompt?: string }>();
  const { create } = useEntries();

  return (
    <EntryEditor
      isNew
      prompt={prompt}
      onSave={async (data) => {
        const created = await create({
          title: data.title,
          body: data.body,
          notes: data.notes,
          mood: data.mood,
          mood_source: data.mood_source,
          tags: data.tags,
        });

        if (data.aiAnalysis && created?.id) {
          await saveAIAnalysis({
            ...data.aiAnalysis,
            entry_id: created.id,
          });
        }

        // Log privacy-safe metrics (never text)
        await logMetricEvent('entry_created', {
          entryId: created?.id,
          chosenMood: data.mood ?? undefined,
        });
      }}
    />
  );
}

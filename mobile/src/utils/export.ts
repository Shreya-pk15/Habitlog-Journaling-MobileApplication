import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { getDatabase } from '../db/index';

interface ExportEntry {
  id: string;
  title: string;
  body: string;
  notes: string;
  mood: string | null;
  mood_source: string | null;
  entry_date: string;
  created_at: number;
  updated_at: number;
  tags: string[];
  ai_analysis?: {
    mood: string;
    confidence: number;
    explanation: string;
    summary: string;
    model: string;
    analyzed_at: number;
  } | null;
}

export async function exportData(): Promise<void> {
  const db = await getDatabase();

  // Gather all entries
  const entryRows = await db.getAllAsync<{
    id: string; title: string; body: string; notes: string;
    mood: string | null; mood_source: string | null;
    entry_date: string; created_at: number; updated_at: number;
  }>('SELECT * FROM entries ORDER BY entry_date DESC;');

  // Gather tags for each entry
  const allTagLinks = await db.getAllAsync<{ entry_id: string; name: string }>(
    `SELECT et.entry_id, t.name
     FROM entry_tags et JOIN tags t ON t.id = et.tag_id;`
  );

  // Gather AI analyses
  const allAnalyses = await db.getAllAsync<{
    entry_id: string; mood: string; confidence: number; explanation: string;
    summary: string; model: string; analyzed_at: number;
  }>('SELECT * FROM ai_analysis;');

  const tagMap: Record<string, string[]> = {};
  for (const link of allTagLinks) {
    (tagMap[link.entry_id] ??= []).push(link.name);
  }

  const analysisMap: Record<string, typeof allAnalyses[0]> = {};
  for (const a of allAnalyses) {
    analysisMap[a.entry_id] = a;
  }

  const entries: ExportEntry[] = entryRows.map((r) => ({
    ...r,
    tags: tagMap[r.id] ?? [],
    ai_analysis: analysisMap[r.id]
      ? {
          mood: analysisMap[r.id]!.mood,
          confidence: analysisMap[r.id]!.confidence,
          explanation: analysisMap[r.id]!.explanation,
          summary: analysisMap[r.id]!.summary,
          model: analysisMap[r.id]!.model,
          analyzed_at: analysisMap[r.id]!.analyzed_at,
        }
      : null,
  }));

  // ── JSON export ───────────────────────────────────────────────────────────
  const exportPayload = {
    exported_at: new Date().toISOString(),
    entry_count: entries.length,
    entries,
  };

  const dateStr = new Date().toISOString().slice(0, 10);
  const jsonPath = `${FileSystem.cacheDirectory}habitlog-export-${dateStr}.json`;
  await FileSystem.writeAsStringAsync(jsonPath, JSON.stringify(exportPayload, null, 2));

  // ── Markdown export ───────────────────────────────────────────────────────
  const mdLines: string[] = [
    `# Habitlog Export — ${dateStr}`,
    '',
    `*Exported ${entries.length} entries on ${new Date().toLocaleString()}*`,
    '',
  ];

  for (const e of entries) {
    mdLines.push(`## ${e.entry_date}${e.title ? ` — ${e.title}` : ''}`);
    if (e.mood) mdLines.push(`> **Mood:** ${e.mood}${e.mood_source === 'ai' ? ' *(AI suggestion)*' : ''}`);
    if (e.tags.length) mdLines.push(`> **Tags:** ${e.tags.join(', ')}`);
    mdLines.push('');
    mdLines.push(e.body);
    if (e.notes) { mdLines.push(''); mdLines.push(`**Notes:** ${e.notes}`); }
    if (e.ai_analysis?.summary) { mdLines.push(''); mdLines.push(`*AI summary: ${e.ai_analysis.summary}*`); }
    mdLines.push('');
    mdLines.push('---');
    mdLines.push('');
  }

  const mdPath = `${FileSystem.cacheDirectory}habitlog-export-${dateStr}.md`;
  await FileSystem.writeAsStringAsync(mdPath, mdLines.join('\n'));

  // ── Share ─────────────────────────────────────────────────────────────────
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('Sharing is not available on this device.');
  }
  // Share the JSON file; the user can then open or save it via the system share sheet
  await Sharing.shareAsync(jsonPath, {
    mimeType: 'application/json',
    dialogTitle: 'Export Habitlog data',
    UTI: 'public.json',
  });
}

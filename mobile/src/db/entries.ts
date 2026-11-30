import { getDatabase } from './index';
import { DatabaseAdapter } from './migrations';
import {
  AIAnalysis,
  CreateEntryInput,
  Draft,
  DraftPayload,
  Entry,
  EntryRow,
  ListEntriesFilter,
  UpdateEntryInput,
} from './types';
import { toDateKey } from '../utils/dates';
import { Mood } from '../types';

export function generateUUID(): string {
  // RFC4122 v4 UUID generator that works reliably across React Native and Node/Jest
  try {
    const cryptoModule = require('expo-crypto');
    if (cryptoModule && typeof cryptoModule.randomUUID === 'function') {
      return cryptoModule.randomUUID();
    }
  } catch {}

  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function normalizeTagName(raw: string): string {
  return raw
    .replace(/^#+/, '')
    .trim()
    .toLowerCase()
    .slice(0, 30);
}

/**
 * Ensures tags exist in the tags table and links them to entry_id.
 * Deduplicates tags and runs inside the current or provided transaction.
 */
async function syncEntryTags(
  db: DatabaseAdapter,
  entryId: string,
  rawTags: string[]
): Promise<string[]> {
  const normalized = Array.from(
    new Set(
      rawTags
        .map(normalizeTagName)
        .filter((t) => t.length > 0)
    )
  ).slice(0, 10);

  // Remove existing links
  await db.runAsync('DELETE FROM entry_tags WHERE entry_id = ?;', [entryId]);

  if (normalized.length === 0) {
    return [];
  }

  for (const tagName of normalized) {
    // Insert tag or ignore if it already exists (COLLATE NOCASE unique)
    await db.runAsync('INSERT OR IGNORE INTO tags (name) VALUES (?);', [tagName]);
    const tagRow = await db.getFirstAsync<{ id: number }>('SELECT id FROM tags WHERE name = ? COLLATE NOCASE;', [
      tagName,
    ]);
    if (tagRow) {
      await db.runAsync('INSERT OR IGNORE INTO entry_tags (entry_id, tag_id) VALUES (?, ?);', [
        entryId,
        tagRow.id,
      ]);
    }
  }

  return normalized;
}

export async function createEntry(
  input: CreateEntryInput,
  customDb?: DatabaseAdapter
): Promise<Entry> {
  const db = customDb ?? (await getDatabase());
  const now = Date.now();
  const id = input.id ?? generateUUID();
  const title = input.title?.trim() ?? '';
  const body = input.body;
  const notes = input.notes?.trim() ?? '';
  const mood = input.mood ?? null;
  const mood_source = input.mood_source ?? (mood ? 'user' : null);
  const entry_date = input.entry_date ?? toDateKey(new Date());
  const tags = input.tags ?? [];

  return await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO entries (id, title, body, notes, mood, mood_source, entry_date, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [id, title, body, notes, mood, mood_source, entry_date, now, now]
    );

    const savedTags = await syncEntryTags(db, id, tags);

    return {
      id,
      title,
      body,
      notes,
      mood: mood as Mood | null,
      mood_source,
      entry_date,
      created_at: now,
      updated_at: now,
      tags: savedTags,
    };
  });
}

export async function updateEntry(
  id: string,
  input: UpdateEntryInput,
  customDb?: DatabaseAdapter
): Promise<Entry | null> {
  const db = customDb ?? (await getDatabase());
  const existing = await getEntry(id, db);
  if (!existing) return null;

  const now = Date.now();
  const title = input.title !== undefined ? input.title.trim() : existing.title;
  const body = input.body !== undefined ? input.body : existing.body;
  const notes = input.notes !== undefined ? input.notes.trim() : existing.notes;
  const mood = input.mood !== undefined ? input.mood : existing.mood;
  const mood_source =
    input.mood_source !== undefined
      ? input.mood_source
      : mood !== existing.mood
      ? mood
        ? 'user'
        : null
      : existing.mood_source;
  const entry_date = input.entry_date !== undefined ? input.entry_date : existing.entry_date;

  return await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE entries
       SET title = ?, body = ?, notes = ?, mood = ?, mood_source = ?, entry_date = ?, updated_at = ?
       WHERE id = ?;`,
      [title, body, notes, mood, mood_source, entry_date, now, id]
    );

    let savedTags = existing.tags;
    if (input.tags !== undefined) {
      savedTags = await syncEntryTags(db, id, input.tags);
    }

    return {
      id,
      title,
      body,
      notes,
      mood: mood as Mood | null,
      mood_source,
      entry_date,
      created_at: existing.created_at,
      updated_at: now,
      tags: savedTags,
    };
  });
}

export async function deleteEntry(id: string, customDb?: DatabaseAdapter): Promise<boolean> {
  const db = customDb ?? (await getDatabase());
  return await db.withTransactionAsync(async () => {
    // Delete entry tags
    await db.runAsync('DELETE FROM entry_tags WHERE entry_id = ?;', [id]);
    const res = await db.runAsync('DELETE FROM entries WHERE id = ?;', [id]);
    // Also delete any draft associated with this entry id
    await db.runAsync('DELETE FROM drafts WHERE key = ?;', [id]);
    return res.changes > 0;
  });
}

export async function getEntry(id: string, customDb?: DatabaseAdapter): Promise<Entry | null> {
  const db = customDb ?? (await getDatabase());
  const row = await db.getFirstAsync<EntryRow>('SELECT * FROM entries WHERE id = ?;', [id]);
  if (!row) return null;

  const tagRows = await db.getAllAsync<{ name: string }>(
    `SELECT t.name FROM tags t
     INNER JOIN entry_tags et ON et.tag_id = t.id
     WHERE et.entry_id = ?
     ORDER BY t.name ASC;`,
    [id]
  );

  const aiRow = await db.getFirstAsync<AIAnalysis>(
    'SELECT * FROM ai_analysis WHERE entry_id = ?;',
    [id]
  );

  return {
    id: row.id,
    title: row.title,
    body: row.body,
    notes: row.notes,
    mood: (row.mood as Mood) || null,
    mood_source: (row.mood_source as 'user' | 'ai') || null,
    entry_date: row.entry_date,
    created_at: row.created_at,
    updated_at: row.updated_at,
    tags: tagRows.map((t) => t.name),
    ai_analysis: aiRow ?? null,
  };
}

export async function listEntries(
  filter: ListEntriesFilter = {},
  customDb?: DatabaseAdapter
): Promise<Entry[]> {
  const db = customDb ?? (await getDatabase());
  const conditions: string[] = [];
  const params: any[] = [];

  if (filter.mood !== undefined) {
    if (filter.mood === null) {
      conditions.push('e.mood IS NULL');
    } else {
      conditions.push('e.mood = ?');
      params.push(filter.mood);
    }
  }

  if (filter.startDate) {
    conditions.push('e.entry_date >= ?');
    params.push(filter.startDate);
  }

  if (filter.endDate) {
    conditions.push('e.entry_date <= ?');
    params.push(filter.endDate);
  }

  if (filter.search && filter.search.trim().length > 0) {
    const searchPattern = `%${filter.search.trim()}%`;
    conditions.push(
      `(e.title LIKE ? OR e.body LIKE ? OR EXISTS (
        SELECT 1 FROM entry_tags et
        JOIN tags t ON et.tag_id = t.id
        WHERE et.entry_id = e.id AND t.name LIKE ?
      ))`
    );
    params.push(searchPattern, searchPattern, searchPattern);
  }

  if (filter.tags && filter.tags.length > 0) {
    for (const tag of filter.tags) {
      const normalized = normalizeTagName(tag);
      conditions.push(
        `EXISTS (
          SELECT 1 FROM entry_tags et
          JOIN tags t ON et.tag_id = t.id
          WHERE et.entry_id = e.id AND t.name = ? COLLATE NOCASE
        )`
      );
      params.push(normalized);
    }
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const limitClause = filter.limit ? `LIMIT ${filter.limit}` : '';
  const offsetClause = filter.offset ? `OFFSET ${filter.offset}` : '';

  const query = `
    SELECT e.* FROM entries e
    ${whereClause}
    ORDER BY e.created_at DESC
    ${limitClause} ${offsetClause};
  `;

  const rows = await db.getAllAsync<EntryRow>(query, params);
  if (rows.length === 0) return [];

  // Fetch all tags for matching entries
  const entryIds = rows.map((r) => r.id);
  const placeholders = entryIds.map(() => '?').join(',');
  const allTags = await db.getAllAsync<{ entry_id: string; name: string }>(
    `SELECT et.entry_id, t.name
     FROM entry_tags et
     JOIN tags t ON et.tag_id = t.id
     WHERE et.entry_id IN (${placeholders})
     ORDER BY t.name ASC;`,
    entryIds
  );

  const allAi = await db.getAllAsync<AIAnalysis>(
    `SELECT * FROM ai_analysis WHERE entry_id IN (${placeholders});`,
    entryIds
  );

  const aiByEntry = new Map<string, AIAnalysis>();
  for (const ai of allAi) {
    aiByEntry.set(ai.entry_id, ai);
  }

  const tagsByEntry = new Map<string, string[]>();
  for (const tag of allTags) {
    const list = tagsByEntry.get(tag.entry_id) ?? [];
    list.push(tag.name);
    tagsByEntry.set(tag.entry_id, list);
  }

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    notes: r.notes,
    mood: (r.mood as Mood) || null,
    mood_source: (r.mood_source as 'user' | 'ai') || null,
    entry_date: r.entry_date,
    created_at: r.created_at,
    updated_at: r.updated_at,
    tags: tagsByEntry.get(r.id) ?? [],
    ai_analysis: aiByEntry.get(r.id) ?? null,
  }));
}

export async function listTags(customDb?: DatabaseAdapter): Promise<string[]> {
  const db = customDb ?? (await getDatabase());
  const rows = await db.getAllAsync<{ name: string }>(
    'SELECT DISTINCT name FROM tags ORDER BY name ASC;'
  );
  return rows.map((r) => r.name);
}

/* ==================== AI ANALYSIS ==================== */

export async function saveAIAnalysis(
  analysis: AIAnalysis,
  customDb?: DatabaseAdapter
): Promise<void> {
  const db = customDb ?? (await getDatabase());
  await db.runAsync(
    `INSERT INTO ai_analysis (entry_id, mood, confidence, explanation, summary, model, content_hash, analyzed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(entry_id) DO UPDATE SET
       mood = excluded.mood,
       confidence = excluded.confidence,
       explanation = excluded.explanation,
       summary = excluded.summary,
       model = excluded.model,
       content_hash = excluded.content_hash,
       analyzed_at = excluded.analyzed_at;`,
    [
      analysis.entry_id,
      analysis.mood,
      analysis.confidence,
      analysis.explanation,
      analysis.summary,
      analysis.model,
      analysis.content_hash,
      analysis.analyzed_at,
    ]
  );
}

export async function getAIAnalysis(
  entryId: string,
  customDb?: DatabaseAdapter
): Promise<AIAnalysis | null> {
  const db = customDb ?? (await getDatabase());
  const row = await db.getFirstAsync<AIAnalysis>(
    'SELECT * FROM ai_analysis WHERE entry_id = ?;',
    [entryId]
  );
  return row ?? null;
}

/* ==================== INSIGHTS CACHE ==================== */

export async function saveInsightsCache(
  periodType: 'week' | 'month',
  periodStart: string,
  kind: 'themes' | 'reflection',
  payload: any,
  contentHash: string,
  customDb?: DatabaseAdapter
): Promise<void> {
  const db = customDb ?? (await getDatabase());
  const json = JSON.stringify(payload);
  const now = Date.now();
  await db.runAsync(
    `INSERT INTO insights_cache (period_type, period_start, kind, payload, content_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(period_type, period_start, kind) DO UPDATE SET
       payload = excluded.payload,
       content_hash = excluded.content_hash,
       created_at = excluded.created_at;`,
    [periodType, periodStart, kind, json, contentHash, now]
  );
}

export async function getInsightsCache<T = any>(
  periodType: 'week' | 'month',
  periodStart: string,
  kind: 'themes' | 'reflection',
  customDb?: DatabaseAdapter
): Promise<{ payload: T; contentHash: string; createdAt: number } | null> {
  const db = customDb ?? (await getDatabase());
  const row = await db.getFirstAsync<{
    payload: string;
    content_hash: string;
    created_at: number;
  }>(
    'SELECT payload, content_hash, created_at FROM insights_cache WHERE period_type = ? AND period_start = ? AND kind = ?;',
    [periodType, periodStart, kind]
  );
  if (!row) return null;
  try {
    return {
      payload: JSON.parse(row.payload) as T,
      contentHash: row.content_hash,
      createdAt: row.created_at,
    };
  } catch {
    return null;
  }
}

/* ==================== CHAT MESSAGES ==================== */

export async function saveChatMessage(
  message: {
    id?: string;
    role: 'user' | 'assistant';
    content: string;
    sufficientEvidence?: boolean;
    citations?: { entryId: string; date: string }[];
    sentEntriesCount?: number;
  },
  customDb?: DatabaseAdapter
): Promise<void> {
  const db = customDb ?? (await getDatabase());
  const id = message.id ?? generateUUID();
  const now = Date.now();
  const citationsJson = message.citations ? JSON.stringify(message.citations) : null;
  const sufficientVal =
    message.sufficientEvidence === undefined ? null : message.sufficientEvidence ? 1 : 0;

  await db.runAsync(
    `INSERT INTO chat_messages (id, role, content, sufficient_evidence, citations, sent_entries_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?);`,
    [
      id,
      message.role,
      message.content,
      sufficientVal,
      citationsJson,
      message.sentEntriesCount ?? null,
      now,
    ]
  );
}

export async function listChatMessages(
  customDb?: DatabaseAdapter
): Promise<
  {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    sufficientEvidence?: boolean;
    citations?: { entryId: string; date: string }[];
    sentEntriesCount?: number;
    createdAt: number;
  }[]
> {
  const db = customDb ?? (await getDatabase());
  const rows = await db.getAllAsync<{
    id: string;
    role: 'user' | 'assistant';
    content: string;
    sufficient_evidence: number | null;
    citations: string | null;
    sent_entries_count: number | null;
    created_at: number;
  }>('SELECT * FROM chat_messages ORDER BY created_at ASC;');

  return rows.map((r) => ({
    id: r.id,
    role: r.role,
    content: r.content,
    sufficientEvidence: r.sufficient_evidence === null ? undefined : r.sufficient_evidence === 1,
    citations: r.citations ? JSON.parse(r.citations) : undefined,
    sentEntriesCount: r.sent_entries_count ?? undefined,
    createdAt: r.created_at,
  }));
}

export async function clearChatHistory(customDb?: DatabaseAdapter): Promise<void> {
  const db = customDb ?? (await getDatabase());
  await db.runAsync('DELETE FROM chat_messages;');
}

/* ==================== DRAFTS ==================== */

export async function saveDraft(
  key: string, // 'new' or entry id
  payload: DraftPayload,
  customDb?: DatabaseAdapter
): Promise<void> {
  const db = customDb ?? (await getDatabase());
  const now = Date.now();
  const json = JSON.stringify(payload);
  await db.runAsync(
    `INSERT INTO drafts (key, payload, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at;`,
    [key, json, now]
  );
}

export async function getDraft(
  key: string,
  customDb?: DatabaseAdapter
): Promise<DraftPayload | null> {
  const db = customDb ?? (await getDatabase());
  const row = await db.getFirstAsync<Draft>('SELECT * FROM drafts WHERE key = ?;', [key]);
  if (!row) return null;
  try {
    return JSON.parse(row.payload) as DraftPayload;
  } catch {
    return null;
  }
}

export async function deleteDraft(key: string, customDb?: DatabaseAdapter): Promise<void> {
  const db = customDb ?? (await getDatabase());
  await db.runAsync('DELETE FROM drafts WHERE key = ?;', [key]);
}

/* ==================== SETTINGS ==================== */

export async function getSetting(
  key: string,
  customDb?: DatabaseAdapter
): Promise<string | null> {
  const db = customDb ?? (await getDatabase());
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?;', [
    key,
  ]);
  return row ? row.value : null;
}

export async function setSetting(
  key: string,
  value: string,
  customDb?: DatabaseAdapter
): Promise<void> {
  const db = customDb ?? (await getDatabase());
  await db.runAsync(
    `INSERT INTO settings (key, value)
     VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
    [key, value]
  );
}

/* ==================== USAGE METRICS ==================== */

export async function logMetricEvent(
  type: import('./types').MetricsEventType,
  meta: import('./types').MetricsEventMeta = {},
  customDb?: DatabaseAdapter
): Promise<void> {
  try {
    const db = customDb ?? (await getDatabase());
    const id = generateUUID();
    const now = Date.now();
    // Safety check: ensure only allowed keys and strictly no body/text
    const cleanMeta: Record<string, any> = {};
    if (meta.entryId) cleanMeta.entryId = meta.entryId;
    if (meta.suggestedMood) cleanMeta.suggestedMood = meta.suggestedMood;
    if (meta.chosenMood) cleanMeta.chosenMood = meta.chosenMood;
    if (typeof meta.rating === 'number') cleanMeta.rating = meta.rating;
    if (typeof meta.flagUnsupported === 'boolean') cleanMeta.flagUnsupported = meta.flagUnsupported;
    if (typeof meta.count === 'number') cleanMeta.count = meta.count;
    if (meta.periodType) cleanMeta.periodType = meta.periodType;
    if (typeof meta.sufficientEvidence === 'boolean') cleanMeta.sufficientEvidence = meta.sufficientEvidence;

    const metaJson = JSON.stringify(cleanMeta);
    await db.runAsync(
      `INSERT INTO metrics_events (id, type, created_at, meta) VALUES (?, ?, ?, ?);`,
      [id, type, now, metaJson]
    );
  } catch (err) {
    // Best effort - never crash or break user screen
    console.warn('[logMetricEvent] failed:', err);
  }
}

export async function listMetricEvents(
  customDb?: DatabaseAdapter
): Promise<import('./types').MetricsEvent[]> {
  try {
    const db = customDb ?? (await getDatabase());
    return await db.getAllAsync<import('./types').MetricsEvent>(
      'SELECT id, type, created_at, meta FROM metrics_events ORDER BY created_at ASC;'
    );
  } catch {
    return [];
  }
}

import { runMigrations } from '../migrations';
import {
  createEntry,
  updateEntry,
  deleteEntry,
  getEntry,
  listEntries,
  listTags,
  saveDraft,
  getDraft,
  deleteDraft,
  getSetting,
  setSetting,
  saveChatMessage,
  listChatMessages,
  clearChatHistory,
  logMetricEvent,
  listMetricEvents,
} from '../entries';
import { createMockDatabase } from '../mockDatabase';
import { DatabaseAdapter } from '../migrations';

describe('Database & Migrations', () => {
  let db: DatabaseAdapter;

  beforeEach(async () => {
    db = createMockDatabase();
    await runMigrations(db);
  });

  test('runs migrations 1–5 and sets PRAGMA user_version to 5', async () => {
    const versionRow = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
    expect(versionRow?.user_version).toBe(5);

    // Verify all tables exist
    const tables = await db.getAllAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type='table';"
    );
    const tableNames = tables.map((t) => t.name);
    expect(tableNames).toContain('entries');
    expect(tableNames).toContain('tags');
    expect(tableNames).toContain('entry_tags');
    expect(tableNames).toContain('drafts');
    expect(tableNames).toContain('settings');
    expect(tableNames).toContain('ai_analysis');
    expect(tableNames).toContain('insights_cache');
    expect(tableNames).toContain('chat_messages');
    expect(tableNames).toContain('metrics_events');
  });

  test('tag deduplication and transactional tagging', async () => {
    const entry1 = await createEntry(
      {
        title: 'Morning Walk',
        body: 'Walked 5 miles in the park.',
        tags: ['Health', 'health', '#HEALTH', 'walk', 'Walk '],
      },
      db
    );

    // Tags should be lowercased and deduplicated
    expect(entry1.tags.sort()).toEqual(['health', 'walk']);

    const allTags = await listTags(db);
    expect(allTags.sort()).toEqual(['health', 'walk']);

    // Check entry_tags association table
    const associations = await db.getAllAsync(
      'SELECT * FROM entry_tags WHERE entry_id = ?;',
      [entry1.id]
    );
    expect(associations.length).toBe(2);

    // Add new entry with overlapping tags
    const entry2 = await createEntry(
      {
        title: 'Evening Run',
        body: 'Running fast',
        tags: ['HEALTH', 'running'],
      },
      db
    );

    const updatedTags = await listTags(db);
    expect(updatedTags.sort()).toEqual(['health', 'running', 'walk']);
  });

  test('search over title, body, and tags', async () => {
    await createEntry(
      {
        title: 'Morning meditation session',
        body: 'Peaceful breathing and focus.',
        entry_date: '2026-10-15',
        tags: ['mindfulness', 'morning'],
      },
      db
    );

    await createEntry(
      {
        title: 'Reading book',
        body: 'Finished reading habit tracking architecture.',
        entry_date: '2026-10-20',
        tags: ['books', 'study'],
      },
      db
    );

    // Search by title
    const titleResults = await listEntries({ search: 'meditation' }, db);
    expect(titleResults.length).toBe(1);
    expect(titleResults[0].title).toBe('Morning meditation session');

    // Search by body
    const bodyResults = await listEntries({ search: 'architecture' }, db);
    expect(bodyResults.length).toBe(1);
    expect(bodyResults[0].title).toBe('Reading book');

    // Search by tag
    const tagResults = await listEntries({ search: 'mindfulness' }, db);
    expect(tagResults.length).toBe(1);
    expect(tagResults[0].title).toBe('Morning meditation session');

    // Case-insensitive / partial search
    const partialResults = await listEntries({ search: 'MORN' }, db);
    expect(partialResults.length).toBe(1);
    expect(partialResults[0].title).toBe('Morning meditation session');

    // Filter by date range (using indexed entry_date column)
    const inRange = await listEntries({ startDate: '2026-10-14', endDate: '2026-10-16' }, db);
    expect(inRange.length).toBe(1);
    expect(inRange[0].title).toBe('Morning meditation session');

    const outOfRange = await listEntries({ startDate: '2026-10-25' }, db);
    expect(outOfRange.length).toBe(0);
  });

  test('draft saving, restoring, and deletion', async () => {
    const draftPayload = {
      title: 'Draft Title',
      body: 'Draft body content that is unsaved...',
      notes: 'Remember to revise later',
      mood: 'calm' as const,
      tags: ['draft', 'idea'],
    };

    // Save draft for 'new'
    await saveDraft('new', draftPayload, db);

    // Restore draft
    const restored = await getDraft('new', db);
    expect(restored).toEqual(draftPayload);

    // Delete draft
    await deleteDraft('new', db);
    const afterDelete = await getDraft('new', db);
    expect(afterDelete).toBeNull();
  });

  test('entry CRUD operations', async () => {
    const entry = await createEntry(
      {
        title: 'Original Title',
        body: 'Original Body',
        notes: 'Original Notes',
        mood: 'happy',
        tags: ['tag1', 'tag2'],
      },
      db
    );

    expect(entry.id).toBeDefined();
    expect(entry.title).toBe('Original Title');

    // Get
    const fetched = await getEntry(entry.id, db);
    expect(fetched?.title).toBe('Original Title');
    expect(fetched?.tags.sort()).toEqual(['tag1', 'tag2']);

    // Update
    const updated = await updateEntry(
      entry.id,
      {
        title: 'Updated Title',
        tags: ['tag2', 'tag3'],
      },
      db
    );
    expect(updated?.title).toBe('Updated Title');
    expect(updated?.body).toBe('Original Body');
    expect(updated?.tags.sort()).toEqual(['tag2', 'tag3']);

    // Delete
    const deleted = await deleteEntry(entry.id, db);
    expect(deleted).toBe(true);

    const fetchedAfterDelete = await getEntry(entry.id, db);
    expect(fetchedAfterDelete).toBeNull();

    // Verify cascading tag links removed
    const tagsAfterDelete = await db.getAllAsync(
      'SELECT * FROM entry_tags WHERE entry_id = ?;',
      [entry.id]
    );
    expect(tagsAfterDelete.length).toBe(0);
  });

  test('settings table persistence (e.g. theme preference)', async () => {
    await setSetting('theme_mode', 'dark', db);
    const theme = await getSetting('theme_mode', db);
    expect(theme).toBe('dark');

    await setSetting('theme_mode', 'light', db);
    const updatedTheme = await getSetting('theme_mode', db);
    expect(updatedTheme).toBe('light');
  });

  test('ai_analysis table saves and retrieves entry analysis', async () => {
    const entry = await createEntry(
      {
        title: 'Reflective Day',
        body: 'Today was full of quiet insights.',
      },
      db
    );

    await db.runAsync(
      `INSERT INTO ai_analysis (entry_id, mood, confidence, explanation, summary, model, content_hash, analyzed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        entry.id,
        'calm',
        0.95,
        'The entry conveys a serene, peaceful tone.',
        'Reflecting on a quiet day.',
        'llama-3.3-70b-versatile',
        'test-hash-123',
        Date.now(),
      ]
    );

    const retrieved = await getEntry(entry.id, db);
    expect(retrieved?.ai_analysis).toBeDefined();
    expect(retrieved?.ai_analysis?.mood).toBe('calm');
    expect(retrieved?.ai_analysis?.confidence).toBe(0.95);
    expect(retrieved?.ai_analysis?.summary).toBe('Reflecting on a quiet day.');
  });

  test('insights_cache table saves and retrieves cached payloads', async () => {
    const payload = { reflection: 'Great week', observations: ['A', 'B'], suggestion: 'Rest' };
    await db.runAsync(
      `INSERT INTO insights_cache (period_type, period_start, kind, payload, content_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?);`,
      ['week', '2026-10-20', 'reflection', JSON.stringify(payload), 'hash123', Date.now()]
    );

    const row = await db.getFirstAsync<{ payload: string; content_hash: string }>(
      'SELECT payload, content_hash FROM insights_cache WHERE period_type = ? AND period_start = ? AND kind = ?;',
      ['week', '2026-10-20', 'reflection']
    );

    expect(row).toBeDefined();
    expect(row?.content_hash).toBe('hash123');
    expect(JSON.parse(row!.payload)).toEqual(payload);
  });

  test('chat_messages table saves, retrieves, and clears chat history', async () => {
    await saveChatMessage(
      {
        role: 'user',
        content: 'When did I feel calm?',
      },
      db
    );

    await saveChatMessage(
      {
        role: 'assistant',
        content: 'You felt calm on October 10 during yoga.',
        sufficientEvidence: true,
        citations: [{ entryId: 'e1', date: '2026-10-10' }],
        sentEntriesCount: 3,
      },
      db
    );

    const history = await listChatMessages(db);
    expect(history.length).toBe(2);
    expect(history[0].role).toBe('user');
    expect(history[1].role).toBe('assistant');
    expect(history[1].sufficientEvidence).toBe(true);
    expect(history[1].citations).toEqual([{ entryId: 'e1', date: '2026-10-10' }]);
    expect(history[1].sentEntriesCount).toBe(3);

    await clearChatHistory(db);
    const emptyHistory = await listChatMessages(db);
    expect(emptyHistory.length).toBe(0);
  });

  // ─── Metrics Events ───────────────────────────────────────────────────────

  test('logMetricEvent writes rows and listMetricEvents reads them back', async () => {
    // Should start empty
    const before = await listMetricEvents(db);
    expect(before.length).toBe(0);

    // Log several event types
    await logMetricEvent('entry_created', { entryId: 'e1', chosenMood: 'calm' }, db);
    await logMetricEvent('ai_mood_suggested', { suggestedMood: 'anxious' }, db);
    await logMetricEvent('ai_mood_accepted', { entryId: 'e1', chosenMood: 'calm' }, db);
    await logMetricEvent('reflection_rated', { rating: 4, periodType: 'week' }, db);
    await logMetricEvent('ask_answer_rated', { rating: 1, flagUnsupported: false }, db);

    const events = await listMetricEvents(db);
    expect(events.length).toBe(5);
    expect(events.map((e) => e.type)).toEqual([
      'entry_created',
      'ai_mood_suggested',
      'ai_mood_accepted',
      'reflection_rated',
      'ask_answer_rated',
    ]);
  });

  test('logMetricEvent strips forbidden text fields from meta', async () => {
    // @ts-expect-error — intentionally passing forbidden keys to test runtime sanitisation
    await logMetricEvent('entry_created', { entryId: 'e2', body: 'secret text', question: 'what?' }, db);

    const events = await listMetricEvents(db);
    const last = events[events.length - 1];
    const meta = JSON.parse(last.meta);
    expect(meta).not.toHaveProperty('body');
    expect(meta).not.toHaveProperty('question');
    expect(meta.entryId).toBe('e2');
  });

  test('logMetricEvent is best-effort and never throws', async () => {
    await expect(
      logMetricEvent('ask_question_sent', { count: 1 }, db)
    ).resolves.toBeUndefined();
  });
});

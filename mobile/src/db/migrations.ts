export interface DatabaseAdapter {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params?: any[]): Promise<{ lastInsertRowId: number; changes: number }>;
  getAllAsync<T = any>(sql: string, params?: any[]): Promise<T[]>;
  getFirstAsync<T = any>(sql: string, params?: any[]): Promise<T | null>;
  withTransactionAsync<T>(task: () => Promise<T>): Promise<T>;
}

export type MigrationFunction = (db: DatabaseAdapter) => Promise<void>;

export interface Migration {
  version: number;
  up: MigrationFunction;
}

export const migrations: Migration[] = [
  {
    version: 1,
    up: async (db) => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS entries (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL DEFAULT '',
          body TEXT NOT NULL,
          notes TEXT NOT NULL DEFAULT '',
          mood TEXT NULL,
          mood_source TEXT NULL CHECK (mood_source IN ('user', 'ai') OR mood_source IS NULL),
          entry_date TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS tags (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT UNIQUE NOT NULL COLLATE NOCASE
        );

        CREATE TABLE IF NOT EXISTS entry_tags (
          entry_id TEXT NOT NULL,
          tag_id INTEGER NOT NULL,
          PRIMARY KEY (entry_id, tag_id),
          FOREIGN KEY (entry_id) REFERENCES entries (id) ON DELETE CASCADE,
          FOREIGN KEY (tag_id) REFERENCES tags (id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS drafts (
          key TEXT PRIMARY KEY NOT NULL,
          payload TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_entries_entry_date ON entries (entry_date);
        CREATE INDEX IF NOT EXISTS idx_entries_created_at ON entries (created_at);
        CREATE INDEX IF NOT EXISTS idx_entries_mood ON entries (mood);
        CREATE INDEX IF NOT EXISTS idx_entry_tags_tag_id ON entry_tags (tag_id);
      `);
    },
  },
  {
    version: 2,
    up: async (db) => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS ai_analysis (
          entry_id TEXT PRIMARY KEY NOT NULL,
          mood TEXT NOT NULL,
          confidence REAL NOT NULL,
          explanation TEXT NOT NULL,
          summary TEXT NOT NULL,
          model TEXT NOT NULL,
          content_hash TEXT NOT NULL,
          analyzed_at INTEGER NOT NULL,
          FOREIGN KEY (entry_id) REFERENCES entries (id) ON DELETE CASCADE
        );
      `);
    },
  },
  {
    version: 3,
    up: async (db) => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS insights_cache (
          period_type TEXT NOT NULL,
          period_start TEXT NOT NULL,
          kind TEXT NOT NULL,
          payload TEXT NOT NULL,
          content_hash TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          PRIMARY KEY (period_type, period_start, kind)
        );
      `);
    },
  },
  {
    version: 4,
    up: async (db) => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS chat_messages (
          id TEXT PRIMARY KEY NOT NULL,
          role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
          content TEXT NOT NULL,
          sufficient_evidence INTEGER NULL,
          citations TEXT NULL,
          sent_entries_count INTEGER NULL,
          created_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_chat_messages_created_at ON chat_messages (created_at);
      `);
    },
  },
  {
    version: 5,
    up: async (db) => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS metrics_events (
          id TEXT PRIMARY KEY NOT NULL,
          type TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          meta TEXT NOT NULL DEFAULT '{}'
        );
        CREATE INDEX IF NOT EXISTS idx_metrics_events_type ON metrics_events (type);
        CREATE INDEX IF NOT EXISTS idx_metrics_events_created_at ON metrics_events (created_at);
      `);
    },
  },
];

export async function runMigrations(db: DatabaseAdapter): Promise<number> {
  // Ensure foreign keys are on
  await db.execAsync('PRAGMA foreign_keys = ON;');

  // Inspect existing entry_tags table if it was created previously with a different schema
  try {
    const entryTagsInfo = await db.getAllAsync<{ cid: number; name: string }>(
      'PRAGMA table_info(entry_tags);'
    );
    if (entryTagsInfo && entryTagsInfo.length > 0) {
      const hasTagId = entryTagsInfo.some((col) => col.name === 'tag_id');
      if (!hasTagId) {
        // Drop the legacy table so migration 1 recreates the proper schema
        await db.execAsync('DROP TABLE IF EXISTS entry_tags;');
      }
    }
  } catch {}

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
  const currentVersion = row?.user_version ?? 0;

  const pending = migrations
    .filter((m) => m.version > currentVersion)
    .sort((a, b) => a.version - b.version);

  let newVersion = currentVersion;

  for (const m of pending) {
    await db.withTransactionAsync(async () => {
      await m.up(db);
      await db.execAsync(`PRAGMA user_version = ${m.version};`);
    });
    newVersion = m.version;
  }

  // Ensure entry_tags table exists with tag_id column even if migration 1 already ran previously
  try {
    const entryTagsInfo = await db.getAllAsync<{ cid: number; name: string }>(
      'PRAGMA table_info(entry_tags);'
    );
    const hasTagId = entryTagsInfo && entryTagsInfo.some((col) => col.name === 'tag_id');
    if (!hasTagId) {
      await db.execAsync(`
        DROP TABLE IF EXISTS entry_tags;
        CREATE TABLE IF NOT EXISTS entry_tags (
          entry_id TEXT NOT NULL,
          tag_id INTEGER NOT NULL,
          PRIMARY KEY (entry_id, tag_id),
          FOREIGN KEY (entry_id) REFERENCES entries (id) ON DELETE CASCADE,
          FOREIGN KEY (tag_id) REFERENCES tags (id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_entry_tags_tag_id ON entry_tags (tag_id);
      `);
    }
  } catch {}

  return newVersion;
}


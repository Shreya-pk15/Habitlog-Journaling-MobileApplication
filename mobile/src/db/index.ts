import { runMigrations, DatabaseAdapter } from './migrations';

const DB_NAME = 'habitlog.db';

let dbInstance: any = null;
let initPromise: Promise<any> | null = null;

export async function getDatabase(): Promise<DatabaseAdapter> {
  if (dbInstance) return dbInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const SQLite = await import('expo-sqlite');
    const db = await SQLite.openDatabaseAsync(DB_NAME);
    const adapter = db as unknown as DatabaseAdapter;
    await runMigrations(adapter);
    dbInstance = adapter;
    return adapter;
  })();

  return initPromise;
}

export async function resetDatabaseForTests(db: DatabaseAdapter): Promise<void> {
  await db.execAsync(`
    PRAGMA foreign_keys = OFF;
    DROP TABLE IF EXISTS entry_tags;
    DROP TABLE IF EXISTS entries;
    DROP TABLE IF EXISTS tags;
    DROP TABLE IF EXISTS drafts;
    DROP TABLE IF EXISTS settings;
    PRAGMA user_version = 0;
    PRAGMA foreign_keys = ON;
  `);
  await runMigrations(db);
}

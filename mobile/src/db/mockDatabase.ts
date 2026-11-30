import Database from 'better-sqlite3';
import { DatabaseAdapter } from './migrations';

export function createMockDatabase(): DatabaseAdapter {
  const db = new Database(':memory:');

  return {
    async execAsync(sql: string): Promise<void> {
      db.exec(sql);
    },
    async runAsync(sql: string, params: any[] = []): Promise<{ lastInsertRowId: number; changes: number }> {
      const stmt = db.prepare(sql);
      const info = stmt.run(...params);
      return {
        lastInsertRowId: Number(info.lastInsertRowid),
        changes: info.changes,
      };
    },
    async getAllAsync<T = any>(sql: string, params: any[] = []): Promise<T[]> {
      const stmt = db.prepare(sql);
      return stmt.all(...params) as T[];
    },
    async getFirstAsync<T = any>(sql: string, params: any[] = []): Promise<T | null> {
      const stmt = db.prepare(sql);
      const row = stmt.get(...params);
      return (row as T) ?? null;
    },
    async withTransactionAsync<T>(task: () => Promise<T>): Promise<T> {
      db.exec('BEGIN TRANSACTION;');
      try {
        const result = await task();
        db.exec('COMMIT;');
        return result;
      } catch (err) {
        db.exec('ROLLBACK;');
        throw err;
      }
    },
  };
}


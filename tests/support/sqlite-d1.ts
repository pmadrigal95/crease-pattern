import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { D1Database, D1Statement } from '../../worker/d1';

/** D1's prepare/bind/first/all/run over node:sqlite, enough for worker/d1.ts. */
export const sqliteD1 = (db: DatabaseSync): D1Database => ({
  prepare(query) {
    const statement = (values: unknown[]): D1Statement => ({
      bind: (...next) => statement(next),
      first: async <T>() => (db.prepare(query).get(...(values as never[])) as T | undefined) ?? null,
      all: async <T>() => ({ results: db.prepare(query).all(...(values as never[])) as T[] }),
      run: async () => db.prepare(query).run(...(values as never[])),
    });
    return statement([]);
  },
});

/** A database in memory with the Worker's real migrations applied, in order. */
export const migratedDb = (...migrations: string[]) => {
  const db = new DatabaseSync(':memory:');
  for (const name of migrations) db.exec(readFileSync(`worker/migrations/${name}`, 'utf8'));
  return db;
};

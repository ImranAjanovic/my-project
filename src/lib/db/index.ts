import path from 'node:path';
import fs from 'node:fs';
import { PGlite, type Transaction } from '@electric-sql/pglite';
import { SCHEMA_SQL } from './schema';

const DATA_DIR = path.join(process.cwd(), 'data', 'pgdata');

type GlobalWithDb = typeof globalThis & {
  __terminDbPromise?: Promise<PGlite>;
};

async function initDb(): Promise<PGlite> {
  fs.mkdirSync(path.dirname(DATA_DIR), { recursive: true });
  const db = new PGlite(DATA_DIR);
  await db.waitReady;
  await db.exec(SCHEMA_SQL);
  return db;
}

export async function getDb(): Promise<PGlite> {
  const g = globalThis as GlobalWithDb;
  if (!g.__terminDbPromise) {
    g.__terminDbPromise = initDb().catch((err) => {
      g.__terminDbPromise = undefined;
      throw err;
    });
  }
  return g.__terminDbPromise;
}

export async function withUserContext<T>(
  userId: string,
  fn: (tx: Transaction) => Promise<T>
): Promise<T> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    await tx.exec('SET LOCAL ROLE app_user');
    await tx.query(`SELECT set_config('app.user_id', $1, true)`, [userId]);
    return fn(tx);
  });
}

export async function withSystemContext<T>(
  fn: (tx: Transaction) => Promise<T>
): Promise<T> {
  const db = await getDb();
  return db.transaction(async (tx) => fn(tx));
}

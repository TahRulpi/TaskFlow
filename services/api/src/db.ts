import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

// Return DATE columns as plain 'YYYY-MM-DD' strings instead of JS Dates
// (avoids timezone shifts on due dates).
pg.types.setTypeParser(1082, (value) => value);

export function createPool(connectionString: string) {
  return new pg.Pool({ connectionString, max: 10 });
}

/** Runs every db/*.sql file in name order. Each file is idempotent. */
export async function migrate(pool: pg.Pool) {
  const dir = fileURLToPath(new URL('../db/', import.meta.url));
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    await pool.query(await readFile(join(dir, file), 'utf8'));
  }
}

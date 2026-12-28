import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { pool, closePool } from '../lib/db.js';

const here = dirname(fileURLToPath(import.meta.url));

async function run(file) {
  const sql = await readFile(join(here, file), 'utf8');
  await pool.query(sql);
  console.log(`applied ${file}`);
}

try {
  await run('schema.sql');
  await run('seed.sql');

  const { rows } = await pool.query(`
    SELECT 'gardens' AS table_name, count(*)::int AS rows FROM gardens
    UNION ALL SELECT 'caretakers', count(*)::int FROM caretakers
    UNION ALL SELECT 'plants', count(*)::int FROM plants
    UNION ALL SELECT 'care_logs', count(*)::int FROM care_logs
  `);
  console.table(rows);
} catch (error) {
  console.error('[db:setup] failed:', error.message);
  process.exitCode = 1;
} finally {
  await closePool();
}

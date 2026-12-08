/**
 * History persistence for data/history.json.
 *
 * Two things matter here:
 *
 * 1. Only fs/promises with await. A readFileSync inside a request handler
 *    blocks the single event-loop thread, so every other pending request waits
 *    for the disk. With 100 concurrent users that is a stalled server.
 *
 * 2. Reads and writes go through a promise queue. Without it, two overlapping
 *    POSTs both read the same array, both append their own entry, and the
 *    second write overwrites the first - one calculation is silently lost.
 *    The queue serialises the read-modify-write cycle.
 */

import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(here, '..', 'data');
const HISTORY_FILE = join(DATA_DIR, 'history.json');
const TEMP_FILE = join(DATA_DIR, 'history.json.tmp');

/**
 * Thrown when history.json exists but does not contain a JSON array.
 * server.js maps this to a 500 with a generic message - the parse error itself
 * is logged on the server and never sent to the client.
 */
export class HistoryCorruptedError extends Error {
  constructor(cause) {
    super('history.json is not valid JSON');
    this.name = 'HistoryCorruptedError';
    this.cause = cause;
  }
}

// The tail of the queue. Every task chains onto it, so tasks run one at a time
// in arrival order. The .catch keeps a failed task from breaking the chain for
// everyone behind it.
let queue = Promise.resolve();

function enqueue(task) {
  const result = queue.then(task, task);
  queue = result.catch(() => {});
  return result;
}

/**
 * Reads the whole history. A missing file is a normal first-run state, so
 * ENOENT returns an empty array rather than throwing.
 */
async function readHistoryUnsafe() {
  let text;
  try {
    text = await readFile(HISTORY_FILE, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }

  // A zero-byte file is treated as empty rather than corrupt; it is what an
  // interrupted first write leaves behind.
  if (text.trim() === '') return [];

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new HistoryCorruptedError(error);
  }

  if (!Array.isArray(parsed)) throw new HistoryCorruptedError();

  return parsed;
}

/**
 * Writes to a temp file and renames it over the target. rename is atomic on
 * the same filesystem, so a crash mid-write cannot leave a half-written
 * history.json behind.
 */
async function writeHistoryUnsafe(entries) {
  // git does not track empty directories, so data/ is absent on a fresh clone
  // and the first write would fail with ENOENT. recursive: true also makes
  // this a no-op once the directory exists.
  await mkdir(DATA_DIR, { recursive: true });

  await writeFile(TEMP_FILE, JSON.stringify(entries, null, 2), 'utf8');
  await rename(TEMP_FILE, HISTORY_FILE);
}

/** Returns the newest `limit` entries, newest first. */
export function getHistory(limit = 20) {
  return enqueue(async () => {
    const entries = await readHistoryUnsafe();
    return entries.slice(-limit).reverse();
  });
}

/** Appends one calculation and returns the stored entry. */
export function addEntry(input, result) {
  return enqueue(async () => {
    const entries = await readHistoryUnsafe();

    const entry = {
      id: randomUUID(),
      input,
      result,
      createdAt: new Date().toISOString(),
    };

    entries.push(entry);
    await writeHistoryUnsafe(entries);

    return entry;
  });
}

/** Empties the history. Used by DELETE /api/history. */
export function clearHistory() {
  return enqueue(() => writeHistoryUnsafe([]));
}

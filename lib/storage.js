import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(here, '..', 'data');
const HISTORY_FILE = join(DATA_DIR, 'history.json');
const TEMP_FILE = join(DATA_DIR, 'history.json.tmp');

export class HistoryCorruptedError extends Error {
  constructor(cause) {
    super('history.json is not valid JSON');
    this.name = 'HistoryCorruptedError';
    this.cause = cause;
  }
}

let queue = Promise.resolve();

function enqueue(task) {
  const result = queue.then(task, task);
  queue = result.catch(() => {});
  return result;
}

async function readHistoryUnsafe() {
  let text;
  try {
    text = await readFile(HISTORY_FILE, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }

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

async function writeHistoryUnsafe(entries) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(TEMP_FILE, JSON.stringify(entries, null, 2), 'utf8');
  await rename(TEMP_FILE, HISTORY_FILE);
}

export function getHistory(limit = 20) {
  return enqueue(async () => {
    const entries = await readHistoryUnsafe();
    return entries.slice(-limit).reverse();
  });
}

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

export function clearHistory() {
  return enqueue(() => writeHistoryUnsafe([]));
}

import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

const FILE = process.env.PLANTS_FILE
  ? process.env.PLANTS_FILE
  : join(here, '..', 'data', 'plants.json');

const DATA_DIR = dirname(FILE);
const TEMP_FILE = `${FILE}.tmp`;

let queue = Promise.resolve();

function enqueue(task) {
  const result = queue.then(task, task);
  queue = result.catch(() => {});
  return result;
}

async function readAllUnsafe() {
  let text;
  try {
    text = await readFile(FILE, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }

  if (text.trim() === '') return [];

  const parsed = JSON.parse(text);
  if (!Array.isArray(parsed)) throw new Error('plants.json is not an array');

  return parsed;
}

async function writeAllUnsafe(plants) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(TEMP_FILE, JSON.stringify(plants, null, 2), 'utf8');
  await rename(TEMP_FILE, FILE);
}

export function findAll() {
  return enqueue(readAllUnsafe);
}

export function findById(id) {
  return enqueue(async () => {
    const plants = await readAllUnsafe();
    return plants.find((plant) => plant.id === id) ?? null;
  });
}

export function findByNickname(nickname) {
  return enqueue(async () => {
    const plants = await readAllUnsafe();
    const needle = String(nickname).trim().toLowerCase();
    return plants.find((plant) => plant.nickname.toLowerCase() === needle) ?? null;
  });
}

export function insert(plant) {
  return enqueue(async () => {
    const plants = await readAllUnsafe();
    plants.push(plant);
    await writeAllUnsafe(plants);
    return plant;
  });
}

export function update(id, changes) {
  return enqueue(async () => {
    const plants = await readAllUnsafe();
    const index = plants.findIndex((plant) => plant.id === id);
    if (index === -1) return null;

    plants[index] = { ...plants[index], ...changes };
    await writeAllUnsafe(plants);
    return plants[index];
  });
}

export function remove(id) {
  return enqueue(async () => {
    const plants = await readAllUnsafe();
    const index = plants.findIndex((plant) => plant.id === id);
    if (index === -1) return false;

    plants.splice(index, 1);
    await writeAllUnsafe(plants);
    return true;
  });
}

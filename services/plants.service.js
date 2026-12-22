import { randomUUID } from 'node:crypto';

import * as repository from '../models/plants.repository.js';
import { ConflictError, NotFoundError, ValidationError } from '../lib/errors.js';

export const SUNLIGHT_LEVELS = ['low', 'medium', 'bright', 'direct'];
export const LOCATIONS = ['indoor', 'outdoor'];
export const SORTABLE_FIELDS = ['nickname', 'species', 'potVolumeL', 'lastWateredAt', 'createdAt'];
export const SORT_ORDERS = ['asc', 'desc'];

const SEARCHABLE_FIELDS = ['nickname', 'species'];

function matchesQuery(plant, q) {
  const needle = q.toLowerCase();
  return SEARCHABLE_FIELDS.some((field) =>
    String(plant[field] ?? '').toLowerCase().includes(needle),
  );
}

function compare(a, b, field) {
  const left = a[field];
  const right = b[field];

  if (typeof left === 'number' && typeof right === 'number') return left - right;

  return String(left ?? '').localeCompare(String(right ?? ''), 'en', {
    sensitivity: 'base',
  });
}

export async function list({ q, sunlight, location, sort, order, page, limit } = {}) {
  const invalid = {};

  if (sort !== undefined && !SORTABLE_FIELDS.includes(sort)) {
    invalid.sort = `sort must be one of: ${SORTABLE_FIELDS.join(', ')}`;
  }
  if (order !== undefined && !SORT_ORDERS.includes(order)) {
    invalid.order = `order must be one of: ${SORT_ORDERS.join(', ')}`;
  }
  if (sunlight !== undefined && sunlight !== '' && !SUNLIGHT_LEVELS.includes(sunlight)) {
    invalid.sunlight = `sunlight must be one of: ${SUNLIGHT_LEVELS.join(', ')}`;
  }
  if (location !== undefined && location !== '' && !LOCATIONS.includes(location)) {
    invalid.location = `location must be one of: ${LOCATIONS.join(', ')}`;
  }

  const pageNumber = parsePositiveInt(page, 1, invalid, 'page');
  const pageSize = parsePositiveInt(limit, 6, invalid, 'limit', 50);

  if (Object.keys(invalid).length > 0) throw new ValidationError(invalid);

  let plants = await repository.findAll();

  if (q) plants = plants.filter((plant) => matchesQuery(plant, q));
  if (sunlight) plants = plants.filter((plant) => plant.sunlight === sunlight);
  if (location) plants = plants.filter((plant) => plant.location === location);

  const sortField = sort ?? 'createdAt';
  const direction = order === 'desc' ? -1 : 1;
  plants.sort((a, b) => compare(a, b, sortField) * direction);

  const total = plants.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(pageNumber, totalPages);
  const start = (safePage - 1) * pageSize;

  return {
    items: plants.slice(start, start + pageSize),
    total,
    page: safePage,
    limit: pageSize,
    totalPages,
  };
}

function parsePositiveInt(raw, fallback, invalid, field, max = 1000) {
  if (raw === undefined || raw === '') return fallback;

  const text = String(raw).trim();
  if (!/^\d+$/.test(text)) {
    invalid[field] = `${field} must be a whole number`;
    return fallback;
  }

  const value = Number(text);
  if (value < 1 || value > max) {
    invalid[field] = `${field} must be between 1 and ${max}`;
    return fallback;
  }

  return value;
}

export async function getById(id) {
  const plant = await repository.findById(id);
  if (!plant) throw new NotFoundError(`No plant with id ${id}`);
  return plant;
}

async function assertNicknameIsFree(nickname, exceptId = null) {
  const existing = await repository.findByNickname(nickname);
  if (existing && existing.id !== exceptId) {
    throw new ConflictError(
      `A plant named "${existing.nickname}" already exists`,
      'nickname',
    );
  }
}

function assertNotWateredInTheFuture(lastWateredAt) {
  if (!lastWateredAt) return;
  if (new Date(lastWateredAt) > new Date()) {
    throw new ValidationError({
      lastWateredAt: 'Last watered date cannot be in the future',
    });
  }
}

export async function create(data) {
  await assertNicknameIsFree(data.nickname);
  assertNotWateredInTheFuture(data.lastWateredAt);

  const now = new Date().toISOString();
  const plant = {
    id: randomUUID(),
    nickname: data.nickname,
    species: data.species,
    location: data.location,
    potVolumeL: data.potVolumeL,
    lastWateredAt: data.lastWateredAt,
    sunlight: data.sunlight,
    notes: data.notes ?? '',
    createdAt: now,
    updatedAt: now,
  };

  return repository.insert(plant);
}

export async function update(id, data) {
  await getById(id);
  await assertNicknameIsFree(data.nickname, id);
  assertNotWateredInTheFuture(data.lastWateredAt);

  return repository.update(id, {
    nickname: data.nickname,
    species: data.species,
    location: data.location,
    potVolumeL: data.potVolumeL,
    lastWateredAt: data.lastWateredAt,
    sunlight: data.sunlight,
    notes: data.notes ?? '',
    updatedAt: new Date().toISOString(),
  });
}

export async function remove(id) {
  const deleted = await repository.remove(id);
  if (!deleted) throw new NotFoundError(`No plant with id ${id}`);
}

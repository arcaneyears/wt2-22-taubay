import * as repository from '../models/plants.repository.js';
import * as gardensRepository from '../models/gardens.repository.js';
import { ConflictError, NotFoundError, ValidationError } from '../lib/errors.js';

export const SUNLIGHT_LEVELS = ['low', 'medium', 'bright', 'direct'];
export const LOCATIONS = ['indoor', 'outdoor'];
export const CARE_ACTIONS = ['water', 'fertilize', 'repot'];
export const SORTABLE_FIELDS = ['nickname', 'species', 'potVolumeL', 'lastWateredAt', 'createdAt'];
export const SORT_ORDERS = ['asc', 'desc'];

const MAX_LIMIT = 50;

function parsePositiveInt(raw, fallback, invalid, field, max) {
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

export async function list({ q, sunlight, location, sort, order, page, limit } = {}) {
  const invalid = {};

  if (sort !== undefined && sort !== '' && !SORTABLE_FIELDS.includes(sort)) {
    invalid.sort = `sort must be one of: ${SORTABLE_FIELDS.join(', ')}`;
  }
  if (order !== undefined && order !== '' && !SORT_ORDERS.includes(order)) {
    invalid.order = `order must be one of: ${SORT_ORDERS.join(', ')}`;
  }
  if (sunlight !== undefined && sunlight !== '' && !SUNLIGHT_LEVELS.includes(sunlight)) {
    invalid.sunlight = `sunlight must be one of: ${SUNLIGHT_LEVELS.join(', ')}`;
  }
  if (location !== undefined && location !== '' && !LOCATIONS.includes(location)) {
    invalid.location = `location must be one of: ${LOCATIONS.join(', ')}`;
  }

  const pageNumber = parsePositiveInt(page, 1, invalid, 'page', 1000);
  const pageSize = parsePositiveInt(limit, 6, invalid, 'limit', MAX_LIMIT);

  if (Object.keys(invalid).length > 0) throw new ValidationError(invalid);

  const { items, total } = await repository.findAll({
    q,
    sunlight,
    location,
    sort,
    order,
    limit: pageSize,
    offset: (pageNumber - 1) * pageSize,
  });

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return { items, total, page: pageNumber, limit: pageSize, totalPages };
}

export async function getById(id) {
  const plant = await repository.findById(id);
  if (!plant) throw new NotFoundError(`No plant with id ${id}`);
  return plant;
}

export async function getByIdWithLogs(id) {
  const plant = await repository.findByIdWithLogs(id);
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

async function assertGardenExists(gardenId) {
  const garden = await gardensRepository.findById(gardenId);
  if (!garden) {
    throw new ValidationError({ gardenId: 'This garden does not exist' });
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
  await assertGardenExists(data.gardenId);
  await assertNicknameIsFree(data.nickname);
  assertNotWateredInTheFuture(data.lastWateredAt);

  return repository.insert(data);
}

export async function update(id, data) {
  await getById(id);
  await assertGardenExists(data.gardenId);
  await assertNicknameIsFree(data.nickname, id);
  assertNotWateredInTheFuture(data.lastWateredAt);

  return repository.update(id, data);
}

export async function remove(id) {
  const deleted = await repository.remove(id);
  if (!deleted) throw new NotFoundError(`No plant with id ${id}`);
}

export async function listLogs(plantId) {
  await getById(plantId);
  return repository.findLogs(plantId);
}

export async function addLog(plantId, data) {
  if (data.action === 'water' && (data.waterMl === undefined || data.waterMl === null)) {
    throw new ValidationError({ waterMl: 'Water amount is required for a watering' });
  }

  const log = await repository.logCareAndTouchPlant(plantId, data);
  if (!log) throw new NotFoundError(`No plant with id ${plantId}`);

  return log;
}

export function report({ from, to } = {}) {
  const invalid = {};

  for (const [field, value] of Object.entries({ from, to })) {
    if (value !== undefined && value !== '' && Number.isNaN(new Date(value).getTime())) {
      invalid[field] = `${field} must be a valid date`;
    }
  }

  if (Object.keys(invalid).length > 0) throw new ValidationError(invalid);

  return repository.careReport({
    from: from || null,
    to: to || null,
  });
}

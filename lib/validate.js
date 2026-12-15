import { PLANT_TYPES, LOCATIONS } from './calculator.js';

export const LIMITS = {
  potVolumeL: { min: 0.01, max: 200 },
  temperatureC: { min: -10, max: 50 },
};

export const PLANT_TYPE_NAMES = Object.keys(PLANT_TYPES);

function parseNumber(raw) {
  if (raw === undefined || raw === null) return { ok: false, reason: 'missing' };

  const text = String(raw).trim();
  if (text === '') return { ok: false, reason: 'missing' };

  const value = Number(text);
  if (!Number.isFinite(value)) return { ok: false, reason: 'not-a-number' };

  return { ok: true, value };
}

function parseBoolean(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return { ok: true, value: false };
  }

  const text = String(raw).trim().toLowerCase();
  if (['on', 'true', '1', 'yes'].includes(text)) return { ok: true, value: true };
  if (['off', 'false', '0', 'no'].includes(text)) return { ok: true, value: false };

  return { ok: false, reason: 'not-a-boolean' };
}

export function validateInput(raw = {}) {
  const errors = {};
  const values = {};

  const pot = parseNumber(raw.potVolumeL);
  if (!pot.ok) {
    errors.potVolumeL =
      pot.reason === 'missing'
        ? 'Pot volume is required'
        : 'Pot volume must be a number';
  } else if (
    pot.value < LIMITS.potVolumeL.min ||
    pot.value > LIMITS.potVolumeL.max
  ) {
    errors.potVolumeL = `Pot volume must be between ${LIMITS.potVolumeL.min} and ${LIMITS.potVolumeL.max} L`;
  } else {
    values.potVolumeL = pot.value;
  }

  const plantType = raw.plantType === undefined ? '' : String(raw.plantType).trim();
  if (plantType === '') {
    errors.plantType = 'Plant type is required';
  } else if (!PLANT_TYPE_NAMES.includes(plantType)) {
    errors.plantType = `Plant type must be one of: ${PLANT_TYPE_NAMES.join(', ')}`;
  } else {
    values.plantType = plantType;
  }

  const temp = parseNumber(raw.temperatureC);
  if (!temp.ok) {
    errors.temperatureC =
      temp.reason === 'missing'
        ? 'Air temperature is required'
        : 'Air temperature must be a number';
  } else if (
    temp.value < LIMITS.temperatureC.min ||
    temp.value > LIMITS.temperatureC.max
  ) {
    errors.temperatureC = `Air temperature must be between ${LIMITS.temperatureC.min} and ${LIMITS.temperatureC.max} °C`;
  } else {
    values.temperatureC = temp.value;
  }

  const location = raw.location === undefined ? '' : String(raw.location).trim();
  if (location === '') {
    errors.location = 'Location is required';
  } else if (!LOCATIONS.includes(location)) {
    errors.location = `Location must be one of: ${LOCATIONS.join(', ')}`;
  } else {
    values.location = location;
  }

  const rain = parseBoolean(raw.rainExpected);
  if (!rain.ok) {
    errors.rainExpected = 'Rain expected must be a checkbox value';
  } else {
    values.rainExpected = rain.value;
  }

  return { ok: Object.keys(errors).length === 0, values, errors };
}

export function validateLimit(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return { ok: true, value: 20 };
  }

  const text = String(raw).trim();

  if (!/^\d+$/.test(text)) {
    return { ok: false, error: 'Limit must be a whole number between 1 and 100' };
  }

  const value = Number(text);
  if (value < 1 || value > 100) {
    return { ok: false, error: 'Limit must be between 1 and 100' };
  }

  return { ok: true, value };
}

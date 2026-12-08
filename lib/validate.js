/**
 * Server-side validation for the watering calculator.
 *
 * Every field is checked here even though index.html also has required/min/max
 * attributes, because a request can arrive from Postman or curl and skip the
 * browser entirely. The client attributes are a convenience, not a guarantee.
 *
 * All errors are collected and returned together, so the user fixes the whole
 * form in one pass instead of one field per round trip.
 */

import { PLANT_TYPES, LOCATIONS } from './calculator.js';

// Single source of truth for the limits. index.html mirrors these numbers in
// its min/max/step attributes so the client and server agree.
export const LIMITS = {
  potVolumeL: { min: 0.01, max: 200 },
  temperatureC: { min: -10, max: 50 },
};

export const PLANT_TYPE_NAMES = Object.keys(PLANT_TYPES);

/**
 * Parses a raw form/query string into a number.
 *
 * Number('') is 0 and Number('  ') is 0, which would silently turn an empty
 * pot-volume field into a valid-looking zero. So the string is checked for
 * emptiness BEFORE any conversion.
 *
 * @returns {{ok: true, value: number} | {ok: false, reason: string}}
 */
function parseNumber(raw) {
  if (raw === undefined || raw === null) return { ok: false, reason: 'missing' };

  const text = String(raw).trim();
  if (text === '') return { ok: false, reason: 'missing' };

  const value = Number(text);
  if (!Number.isFinite(value)) return { ok: false, reason: 'not-a-number' };

  return { ok: true, value };
}

/**
 * Checkboxes are absent from the body when unticked, and arrive as 'on'
 * (or our explicit 'true'/'1') when ticked. Anything else is a bad value
 * rather than a silent false, so Postman typos get reported.
 */
function parseBoolean(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return { ok: true, value: false };
  }

  const text = String(raw).trim().toLowerCase();
  if (['on', 'true', '1', 'yes'].includes(text)) return { ok: true, value: true };
  if (['off', 'false', '0', 'no'].includes(text)) return { ok: true, value: false };

  return { ok: false, reason: 'not-a-boolean' };
}

/**
 * @param {Record<string, string>} raw - untrusted strings from the form body
 *                                       or the query string
 * @returns {{ok: boolean, values: object, errors: Record<string, string>}}
 *          `values` holds the parsed input when ok is true. `errors` maps a
 *          field name to one human-readable message.
 */
export function validateInput(raw = {}) {
  const errors = {};
  const values = {};

  // --- potVolumeL: number, within range -------------------------------------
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

  // --- plantType: one of the enum values ------------------------------------
  const plantType = raw.plantType === undefined ? '' : String(raw.plantType).trim();
  if (plantType === '') {
    errors.plantType = 'Plant type is required';
  } else if (!PLANT_TYPE_NAMES.includes(plantType)) {
    errors.plantType = `Plant type must be one of: ${PLANT_TYPE_NAMES.join(', ')}`;
  } else {
    values.plantType = plantType;
  }

  // --- temperatureC: number, within range -----------------------------------
  // 0 is a legitimate temperature, so this must not use a falsy check.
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

  // --- location: one of the enum values -------------------------------------
  const location = raw.location === undefined ? '' : String(raw.location).trim();
  if (location === '') {
    errors.location = 'Location is required';
  } else if (!LOCATIONS.includes(location)) {
    errors.location = `Location must be one of: ${LOCATIONS.join(', ')}`;
  } else {
    values.location = location;
  }

  // --- rainExpected: optional checkbox --------------------------------------
  const rain = parseBoolean(raw.rainExpected);
  if (!rain.ok) {
    errors.rainExpected = 'Rain expected must be a checkbox value';
  } else {
    values.rainExpected = rain.value;
  }

  return { ok: Object.keys(errors).length === 0, values, errors };
}

/**
 * Validates the ?limit= query parameter of GET /api/history.
 * Defaults to 20 when absent; rejects anything outside 1-100.
 */
export function validateLimit(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return { ok: true, value: 20 };
  }

  const text = String(raw).trim();

  // Number('20.5') is valid but a fractional limit is meaningless, and
  // Number('2e1') would sneak past a regex, so check both shape and range.
  if (!/^\d+$/.test(text)) {
    return { ok: false, error: 'Limit must be a whole number between 1 and 100' };
  }

  const value = Number(text);
  if (value < 1 || value > 100) {
    return { ok: false, error: 'Limit must be between 1 and 100' };
  }

  return { ok: true, value };
}

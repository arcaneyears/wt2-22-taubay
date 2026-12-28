import { AppError, ValidationError } from '../lib/errors.js';

const BASE_URL = process.env.OPEN_METEO_URL ?? 'https://api.open-meteo.com/v1/forecast';
const TIMEOUT_MS = Number(process.env.OPEN_METEO_TIMEOUT_MS ?? 5000);
const CACHE_TTL_MS = 10 * 60 * 1000;

const cache = new Map();

export class UpstreamError extends AppError {
  constructor(message, status) {
    super(message, status);
    this.name = 'UpstreamError';
  }
}

function cacheKey(latitude, longitude) {
  return `${Number(latitude).toFixed(3)},${Number(longitude).toFixed(3)}`;
}

export function clearCache() {
  cache.clear();
}

export function cacheSize() {
  return cache.size;
}

/**
 * Only the fields this app actually uses, with names that mean something here.
 * The raw Open-Meteo response carries dozens of keys we never look at.
 */
function shape(payload, latitude, longitude) {
  const current = payload.current ?? {};
  const daily = payload.daily ?? {};

  const temperatureC = Number(current.temperature_2m);
  const precipitationMm = Number(daily.precipitation_sum?.[0] ?? 0);

  return {
    latitude: Number(latitude),
    longitude: Number(longitude),
    observedAt: current.time ?? null,
    temperatureC: Number.isFinite(temperatureC) ? Math.round(temperatureC * 10) / 10 : null,
    humidityPercent: current.relative_humidity_2m ?? null,
    precipitationMm: Number.isFinite(precipitationMm) ? precipitationMm : 0,
    // computed on our server, not sent by the API
    rainExpected: precipitationMm >= 1,
    heatSteps: Math.max(0, Math.floor((temperatureC - 20) / 5)),
  };
}

export async function getWeather(latitude, longitude) {
  if (
    latitude === undefined || longitude === undefined ||
    !Number.isFinite(Number(latitude)) || !Number.isFinite(Number(longitude)) ||
    Math.abs(Number(latitude)) > 90 || Math.abs(Number(longitude)) > 180
  ) {
    throw new ValidationError({
      latitude: 'latitude must be between -90 and 90',
      longitude: 'longitude must be between -180 and 180',
    });
  }

  const key = cacheKey(latitude, longitude);
  const hit = cache.get(key);

  if (hit && Date.now() - hit.fetchedAt < CACHE_TTL_MS) {
    return { ...hit.payload, cached: true };
  }

  const url = new URL(BASE_URL);
  url.searchParams.set('latitude', String(latitude));
  url.searchParams.set('longitude', String(longitude));
  url.searchParams.set('current', 'temperature_2m,relative_humidity_2m');
  url.searchParams.set('daily', 'precipitation_sum');
  url.searchParams.set('forecast_days', '1');
  url.searchParams.set('timezone', 'auto');

  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      throw new UpstreamError('The weather service did not answer in time', 504);
    }
    throw new UpstreamError('The weather service is unreachable', 502);
  }

  if (!response.ok) {
    throw new UpstreamError('The weather service returned an error', 502);
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new UpstreamError('The weather service returned invalid JSON', 502);
  }

  const cleaned = shape(payload, latitude, longitude);
  cache.set(key, { payload: cleaned, fetchedAt: Date.now() });

  return { ...cleaned, cached: false };
}

/**
 * Variant 22 - Plant Care and Smart Garden: watering-need calculator.
 *
 * This module is PURE: no file access, no req/res, no console. It takes plain
 * values and returns a plain object. That is what makes it testable with
 * node:test and reusable unchanged in A2.
 */

// Litres of water per litre of pot volume, per the variant card.
export const PLANT_TYPES = {
  succulent: 0.05,
  tropical: 0.15,
  herb: 0.2,
};

// Days between waterings at 20 C, before any heat adjustment.
// The variant card does not give an interval rule, so these are our baseline;
// the choice is documented in the "Decisions" section of the README.
export const BASE_INTERVAL_DAYS = {
  succulent: 14,
  tropical: 7,
  herb: 5,
};

export const LOCATIONS = ['indoor', 'outdoor'];

// Interval thresholds (in days) that map a result to a category.
const LOW_MIN_DAYS = 10;
const MODERATE_MIN_DAYS = 4;

/**
 * Rounds for display only. Intermediate maths above stays at full precision,
 * which is why this is applied once, at the very end.
 */
function round(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Picks the category shown (and coloured) on the result page.
 * Ordered most-specific first so "skip" always wins.
 */
function categorise(skipped, intervalDays) {
  if (skipped) return 'skip';
  if (intervalDays >= LOW_MIN_DAYS) return 'low';
  if (intervalDays >= MODERATE_MIN_DAYS) return 'moderate';
  return 'high';
}

/**
 * @param {object} input - already validated by lib/validate.js
 * @param {number} input.potVolumeL    pot volume in litres, > 0
 * @param {string} input.plantType     'succulent' | 'tropical' | 'herb'
 * @param {number} input.temperatureC  air temperature in degrees C
 * @param {string} input.location      'indoor' | 'outdoor'
 * @param {boolean} input.rainExpected rain forecast; only affects outdoor plants
 * @returns {{waterMl: number, intervalDays: number, heatFactor: number,
 *            heatSteps: number, skipped: boolean, category: string}}
 */
export function calculateWatering(input) {
  const { potVolumeL, plantType, temperatureC, location, rainExpected } = input;

  const litresPerLitreOfPot = PLANT_TYPES[plantType];
  const baseLitres = potVolumeL * litresPerLitreOfPot;

  // "+10% need for each 5 C above 20 C" - counted in WHOLE 5-degree steps,
  // so 24 C adds nothing and 25 C adds the first 10%. Documented in the README.
  const heatSteps = Math.max(0, Math.floor((temperatureC - 20) / 5));
  const heatFactor = 1 + 0.1 * heatSteps;

  // Outdoor plants skip watering when rain is expected. Indoor plants are
  // unaffected by the forecast, so the flag is ignored for them.
  const skipped = location === 'outdoor' && rainExpected === true;

  // Hotter air means more water per watering AND a shorter gap between them,
  // so the same factor multiplies the volume and divides the interval.
  const litres = skipped ? 0 : baseLitres * heatFactor;
  const intervalDays = skipped ? 0 : BASE_INTERVAL_DAYS[plantType] / heatFactor;

  return {
    waterMl: round(litres * 1000, 0),
    intervalDays: round(intervalDays, 1),
    heatFactor: round(heatFactor, 2),
    heatSteps,
    skipped,
    category: categorise(skipped, intervalDays),
  };
}

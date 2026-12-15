export const PLANT_TYPES = {
  succulent: 0.05,
  tropical: 0.15,
  herb: 0.2,
};

export const BASE_INTERVAL_DAYS = {
  succulent: 14,
  tropical: 7,
  herb: 5,
};

export const LOCATIONS = ['indoor', 'outdoor'];

const LOW_MIN_DAYS = 10;
const MODERATE_MIN_DAYS = 4;

function round(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function categorise(skipped, intervalDays) {
  if (skipped) return 'skip';
  if (intervalDays >= LOW_MIN_DAYS) return 'low';
  if (intervalDays >= MODERATE_MIN_DAYS) return 'moderate';
  return 'high';
}

export function calculateWatering(input) {
  const { potVolumeL, plantType, temperatureC, location, rainExpected } = input;

  const baseLitres = potVolumeL * PLANT_TYPES[plantType];

  const heatSteps = Math.max(0, Math.floor((temperatureC - 20) / 5));
  const heatFactor = 1 + 0.1 * heatSteps;

  const skipped = location === 'outdoor' && rainExpected === true;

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

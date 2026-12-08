/**
 * Tests for the watering calculator (Variant 22).
 *
 * Every expected value below was worked out by hand from the variant card
 * before the test was run:
 *
 *   water (L)  = potVolumeL x typeFactor x heatFactor
 *   heatFactor = 1 + 0.1 x floor((temperatureC - 20) / 5)   (never below 1)
 *   interval   = baseIntervalDays[type] / heatFactor
 *
 *   typeFactor:  succulent 0.05  tropical 0.15  herb 0.2
 *   baseDays:    succulent 14    tropical 7     herb 5
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { calculateWatering } from '../lib/calculator.js';

/** Fills in the fields a test does not care about. */
function input(overrides) {
  return {
    potVolumeL: 5,
    plantType: 'herb',
    temperatureC: 20,
    location: 'indoor',
    rainExpected: false,
    ...overrides,
  };
}

/* ----------------------------------------------- typical, hand-calculated */

test('typical: 5 L herb indoors at 22 C', () => {
  // 5 x 0.2 = 1.0 L; floor((22-20)/5) = 0 steps so heatFactor = 1.0
  // water 1.0 L = 1000 mL; interval 5 / 1.0 = 5.0 days -> moderate
  const result = calculateWatering(input({ temperatureC: 22 }));

  assert.equal(result.waterMl, 1000);
  assert.equal(result.intervalDays, 5);
  assert.equal(result.heatFactor, 1);
  assert.equal(result.category, 'moderate');
});

test('typical: 10 L tropical indoors at 30 C', () => {
  // 10 x 0.15 = 1.5 L; floor((30-20)/5) = 2 steps so heatFactor = 1.2
  // water 1.5 x 1.2 = 1.8 L = 1800 mL; interval 7 / 1.2 = 5.83 -> 5.8 days
  const result = calculateWatering(
    input({ potVolumeL: 10, plantType: 'tropical', temperatureC: 30 }),
  );

  assert.equal(result.waterMl, 1800);
  assert.equal(result.intervalDays, 5.8);
  assert.equal(result.heatSteps, 2);
  assert.equal(result.category, 'moderate');
});

/* --------------------------------------------------------------- boundaries */

test('boundary: 20 C adds no heat bonus', () => {
  const result = calculateWatering(input({ temperatureC: 20 }));

  assert.equal(result.heatSteps, 0);
  assert.equal(result.heatFactor, 1);
  assert.equal(result.waterMl, 1000);
});

test('boundary: 24 C is still inside the first 5 C step', () => {
  // floor((24-20)/5) = floor(0.8) = 0 - a partial step must not count
  const result = calculateWatering(input({ temperatureC: 24 }));

  assert.equal(result.heatSteps, 0);
  assert.equal(result.waterMl, 1000);
});

test('boundary: 25 C triggers exactly the first +10%', () => {
  // floor((25-20)/5) = 1 step so heatFactor = 1.1
  // water 1.0 x 1.1 = 1.1 L = 1100 mL; interval 5 / 1.1 = 4.545 -> 4.5 days
  const result = calculateWatering(input({ temperatureC: 25 }));

  assert.equal(result.heatSteps, 1);
  assert.equal(result.heatFactor, 1.1);
  assert.equal(result.waterMl, 1100);
  assert.equal(result.intervalDays, 4.5);
});

test('boundary: an interval of exactly 10 days counts as low', () => {
  // succulent 2 L at 40 C: 4 steps -> heatFactor 1.4
  // water 2 x 0.05 x 1.4 = 0.14 L = 140 mL; interval 14 / 1.4 = 10.0 exactly
  const result = calculateWatering(
    input({ potVolumeL: 2, plantType: 'succulent', temperatureC: 40 }),
  );

  assert.equal(result.waterMl, 140);
  assert.equal(result.intervalDays, 10);
  assert.equal(result.category, 'low', '10 days is the inclusive low threshold');
});

test('boundary: the moderate/high crossing sits between 30 C and 35 C', () => {
  // herb 5 L at 30 C: 2 steps -> 5 / 1.2 = 4.17 days, still moderate
  const moderate = calculateWatering(input({ temperatureC: 30 }));
  assert.equal(moderate.intervalDays, 4.2);
  assert.equal(moderate.category, 'moderate');

  // herb 5 L at 35 C: 3 steps -> 5 / 1.3 = 3.85 days, now high
  const high = calculateWatering(input({ temperatureC: 35 }));
  assert.equal(high.intervalDays, 3.8);
  assert.equal(high.category, 'high');
});

test('boundary: temperatures below 20 C never reduce the need', () => {
  // floor((-5-20)/5) = -5, clamped to 0, so the factor stays 1.0
  const result = calculateWatering(
    input({ potVolumeL: 2, plantType: 'succulent', temperatureC: -5 }),
  );

  assert.equal(result.heatSteps, 0);
  assert.equal(result.waterMl, 100);
  assert.equal(result.intervalDays, 14);
});

/* ------------------------------------------------- one case per category */

test('category low: 2 L succulent indoors at 20 C', () => {
  // 2 x 0.05 = 0.1 L = 100 mL; interval 14 days -> low
  const result = calculateWatering(
    input({ potVolumeL: 2, plantType: 'succulent' }),
  );

  assert.equal(result.waterMl, 100);
  assert.equal(result.intervalDays, 14);
  assert.equal(result.category, 'low');
});

test('category high: 5 L herb outdoors at 45 C without rain', () => {
  // floor((45-20)/5) = 5 steps -> heatFactor 1.5
  // water 1.0 x 1.5 = 1.5 L = 1500 mL; interval 5 / 1.5 = 3.33 -> 3.3 days
  const result = calculateWatering(
    input({ temperatureC: 45, location: 'outdoor', rainExpected: false }),
  );

  assert.equal(result.waterMl, 1500);
  assert.equal(result.intervalDays, 3.3);
  assert.equal(result.category, 'high');
});

test('category skip: an outdoor plant with rain expected is not watered', () => {
  const result = calculateWatering(
    input({ temperatureC: 35, location: 'outdoor', rainExpected: true }),
  );

  assert.equal(result.waterMl, 0);
  assert.equal(result.intervalDays, 0);
  assert.equal(result.skipped, true);
  assert.equal(result.category, 'skip');
});

/* ----------------------------------------------------- the rain rule itself */

test('rain is ignored for indoor plants', () => {
  // Same numbers as the first typical case, with rainExpected flipped on.
  const result = calculateWatering(
    input({ temperatureC: 22, location: 'indoor', rainExpected: true }),
  );

  assert.equal(result.skipped, false);
  assert.equal(result.waterMl, 1000);
  assert.equal(result.category, 'moderate');
});

test('an outdoor plant without rain is calculated normally', () => {
  const outdoor = calculateWatering(
    input({ temperatureC: 22, location: 'outdoor', rainExpected: false }),
  );
  const indoor = calculateWatering(
    input({ temperatureC: 22, location: 'indoor', rainExpected: false }),
  );

  assert.deepEqual(outdoor, indoor, 'location alone must not change the maths');
});

/* -------------------------------------------------------------- pure output */

test('the calculator does not mutate its input', () => {
  const original = input({ temperatureC: 30 });
  const copy = { ...original };

  calculateWatering(original);

  assert.deepEqual(original, copy);
});

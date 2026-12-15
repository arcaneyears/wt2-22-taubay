import test from 'node:test';
import assert from 'node:assert/strict';

import { calculateWatering } from '../lib/calculator.js';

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

test('5 L herb indoors at 22 C needs 1000 mL every 5 days', () => {
  const result = calculateWatering(input({ temperatureC: 22 }));

  assert.equal(result.waterMl, 1000);
  assert.equal(result.intervalDays, 5);
  assert.equal(result.heatFactor, 1);
  assert.equal(result.category, 'moderate');
});

test('10 L tropical indoors at 30 C needs 1800 mL every 5.8 days', () => {
  const result = calculateWatering(
    input({ potVolumeL: 10, plantType: 'tropical', temperatureC: 30 }),
  );

  assert.equal(result.waterMl, 1800);
  assert.equal(result.intervalDays, 5.8);
  assert.equal(result.heatSteps, 2);
  assert.equal(result.category, 'moderate');
});

test('20 C adds no heat bonus', () => {
  const result = calculateWatering(input({ temperatureC: 20 }));

  assert.equal(result.heatSteps, 0);
  assert.equal(result.heatFactor, 1);
  assert.equal(result.waterMl, 1000);
});

test('24 C is still inside the first 5 C step', () => {
  const result = calculateWatering(input({ temperatureC: 24 }));

  assert.equal(result.heatSteps, 0);
  assert.equal(result.waterMl, 1000);
});

test('25 C triggers exactly the first +10%', () => {
  const result = calculateWatering(input({ temperatureC: 25 }));

  assert.equal(result.heatSteps, 1);
  assert.equal(result.heatFactor, 1.1);
  assert.equal(result.waterMl, 1100);
  assert.equal(result.intervalDays, 4.5);
});

test('an interval of exactly 10 days counts as low', () => {
  const result = calculateWatering(
    input({ potVolumeL: 2, plantType: 'succulent', temperatureC: 40 }),
  );

  assert.equal(result.waterMl, 140);
  assert.equal(result.intervalDays, 10);
  assert.equal(result.category, 'low');
});

test('the moderate/high crossing sits between 30 C and 35 C', () => {
  const moderate = calculateWatering(input({ temperatureC: 30 }));
  assert.equal(moderate.intervalDays, 4.2);
  assert.equal(moderate.category, 'moderate');

  const high = calculateWatering(input({ temperatureC: 35 }));
  assert.equal(high.intervalDays, 3.8);
  assert.equal(high.category, 'high');
});

test('temperatures below 20 C never reduce the need', () => {
  const result = calculateWatering(
    input({ potVolumeL: 2, plantType: 'succulent', temperatureC: -5 }),
  );

  assert.equal(result.heatSteps, 0);
  assert.equal(result.waterMl, 100);
  assert.equal(result.intervalDays, 14);
});

test('category low: 2 L succulent indoors at 20 C', () => {
  const result = calculateWatering(
    input({ potVolumeL: 2, plantType: 'succulent' }),
  );

  assert.equal(result.waterMl, 100);
  assert.equal(result.intervalDays, 14);
  assert.equal(result.category, 'low');
});

test('category high: 5 L herb outdoors at 45 C without rain', () => {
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

test('rain is ignored for indoor plants', () => {
  const result = calculateWatering(
    input({ temperatureC: 22, location: 'indoor', rainExpected: true }),
  );

  assert.equal(result.skipped, false);
  assert.equal(result.waterMl, 1000);
  assert.equal(result.category, 'moderate');
});

test('location alone does not change the maths', () => {
  const outdoor = calculateWatering(
    input({ temperatureC: 22, location: 'outdoor', rainExpected: false }),
  );
  const indoor = calculateWatering(
    input({ temperatureC: 22, location: 'indoor', rainExpected: false }),
  );

  assert.deepEqual(outdoor, indoor);
});

test('the calculator does not mutate its input', () => {
  const original = input({ temperatureC: 30 });
  const copy = { ...original };

  calculateWatering(original);

  assert.deepEqual(original, copy);
});

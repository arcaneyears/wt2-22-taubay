import test from 'node:test';
import assert from 'node:assert/strict';

import { validateInput, validateLimit } from '../lib/validate.js';
import { renderFormPage } from '../lib/views.js';

function valid(overrides = {}) {
  return {
    potVolumeL: '5',
    plantType: 'herb',
    temperatureC: '22',
    location: 'indoor',
    ...overrides,
  };
}

test('accepts a well-formed submission and converts the numbers', () => {
  const { ok, values, errors } = validateInput(valid());

  assert.equal(ok, true);
  assert.deepEqual(errors, {});
  assert.equal(values.potVolumeL, 5);
  assert.equal(values.temperatureC, 22);
  assert.equal(typeof values.potVolumeL, 'number');
  assert.equal(values.rainExpected, false);
});

test('an empty pot volume is required, not 0', () => {
  const { ok, errors, values } = validateInput(valid({ potVolumeL: '' }));

  assert.equal(ok, false);
  assert.match(errors.potVolumeL, /required/i);
  assert.equal(values.potVolumeL, undefined);
});

test('a whitespace-only temperature is required, not 0', () => {
  const { ok, errors } = validateInput(valid({ temperatureC: '   ' }));

  assert.equal(ok, false);
  assert.match(errors.temperatureC, /required/i);
});

test('0 C is a valid temperature and is not treated as missing', () => {
  const { ok, values } = validateInput(valid({ temperatureC: '0' }));

  assert.equal(ok, true);
  assert.equal(values.temperatureC, 0);
});

test('every invalid field is reported in one response', () => {
  const { ok, errors } = validateInput({
    potVolumeL: '-3',
    plantType: 'cactus',
    temperatureC: '99',
    location: 'orbit',
  });

  assert.equal(ok, false);
  assert.deepEqual(Object.keys(errors).sort(), [
    'location',
    'plantType',
    'potVolumeL',
    'temperatureC',
  ]);
});

test('rejects values outside the documented ranges', () => {
  assert.equal(validateInput(valid({ potVolumeL: '0' })).ok, false);
  assert.equal(validateInput(valid({ potVolumeL: '201' })).ok, false);
  assert.equal(validateInput(valid({ temperatureC: '-11' })).ok, false);
  assert.equal(validateInput(valid({ temperatureC: '51' })).ok, false);

  assert.equal(validateInput(valid({ potVolumeL: '200' })).ok, true);
  assert.equal(validateInput(valid({ temperatureC: '-10' })).ok, true);
  assert.equal(validateInput(valid({ temperatureC: '50' })).ok, true);
});

test('rejects text where a number is expected', () => {
  const { ok, errors } = validateInput(valid({ potVolumeL: 'five' }));

  assert.equal(ok, false);
  assert.match(errors.potVolumeL, /number/i);
});

test('a ticked checkbox arrives as "on" and becomes true', () => {
  const { values } = validateInput(valid({ rainExpected: 'on' }));
  assert.equal(values.rainExpected, true);
});

test('limit defaults to 20 and enforces 1-100', () => {
  assert.equal(validateLimit(undefined).value, 20);
  assert.equal(validateLimit('').value, 20);
  assert.equal(validateLimit('1').value, 1);
  assert.equal(validateLimit('100').value, 100);

  assert.equal(validateLimit('0').ok, false);
  assert.equal(validateLimit('101').ok, false);
  assert.equal(validateLimit('abc').ok, false);
  assert.equal(validateLimit('2.5').ok, false);
  assert.equal(validateLimit('-5').ok, false);
});

test('an unknown enum value does not pre-select a real option', async () => {
  const html = await renderFormPage({
    values: { plantType: 'cactus', location: 'indoor' },
    errors: { plantType: 'Plant type must be one of: succulent, tropical, herb' },
  });

  const selected = [...html.matchAll(/<option value="([^"]*)"[^>]*selected/g)].map(
    (match) => match[1],
  );

  assert.ok(selected.includes(''));
  assert.ok(!selected.includes('succulent'));
  assert.ok(selected.includes('indoor'));
});

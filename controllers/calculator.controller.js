import { calculateWatering, PLANT_TYPES } from '../lib/calculator.js';
import { LIMITS } from '../lib/validate.js';

const CATEGORY_LABELS = {
  skip: 'Skip watering — rain expected',
  low: 'Low need — water rarely',
  moderate: 'Moderate need',
  high: 'High need — water often',
};

export function page(req, res) {
  const hasInput = Object.keys(req.query).length > 0;

  if (!hasInput) {
    return res.render('calculator', {
      title: 'Watering calculator',
      values: { potVolumeL: '', plantType: '', temperatureC: '', location: '', rainExpected: false },
      errors: {},
      formError: null,
      result: null,
      labels: CATEGORY_LABELS,
      limits: LIMITS,
      plantTypes: PLANT_TYPES,
    });
  }

  const input = { ...req.validated, rainExpected: req.query.rainExpected === 'true' };
  const result = calculateWatering(input);

  res.render('calculator', {
    title: 'Watering calculator',
    values: input,
    errors: {},
    formError: null,
    result,
    labels: CATEGORY_LABELS,
    limits: LIMITS,
    plantTypes: PLANT_TYPES,
  });
}

export function apiCalculate(req, res) {
  const input = { ...req.validated, rainExpected: req.query.rainExpected === 'true' };
  const result = calculateWatering(input);

  res.json({ input, result, calculatedAt: new Date().toISOString() });
}

import { LOCATIONS, SUNLIGHT_LEVELS, CARE_ACTIONS } from '../services/plants.service.js';
import { PLANT_TYPES } from './calculator.js';
import { LIMITS } from './validate.js';

export const plantSchema = {
  gardenId: { type: 'string', required: true, min: 36, max: 36 },
  nickname: { type: 'string', required: true, min: 2, max: 60 },
  species: { type: 'string', required: true, min: 2, max: 80 },
  location: { type: 'enum', required: true, values: LOCATIONS },
  potVolumeL: { type: 'number', required: true, min: 0.01, max: 200 },
  lastWateredAt: { type: 'date', required: true, min: '2000-01-01' },
  sunlight: { type: 'enum', required: true, values: SUNLIGHT_LEVELS },
  notes: { type: 'string', required: false, max: 500, default: '' },
};

export const careLogSchema = {
  action: { type: 'enum', required: true, values: CARE_ACTIONS },
  waterMl: { type: 'integer', required: false, min: 0, max: 100000 },
  caretakerId: { type: 'string', required: false, min: 36, max: 36 },
  notes: { type: 'string', required: false, max: 500, default: '' },
};

export const calculatorSchema = {
  potVolumeL: { type: 'number', required: true, min: LIMITS.potVolumeL.min, max: LIMITS.potVolumeL.max },
  plantType: { type: 'enum', required: true, values: Object.keys(PLANT_TYPES) },
  temperatureC: { type: 'number', required: true, min: LIMITS.temperatureC.min, max: LIMITS.temperatureC.max },
  location: { type: 'enum', required: true, values: LOCATIONS },
};

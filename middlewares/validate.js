import { ValidationError } from '../lib/errors.js';

const LABELS = {
  nickname: 'Nickname',
  species: 'Species',
  location: 'Location',
  potVolumeL: 'Pot volume',
  lastWateredAt: 'Last watered date',
  sunlight: 'Sunlight',
  notes: 'Notes',
  plantType: 'Plant type',
  temperatureC: 'Air temperature',
};

function label(field) {
  return (
    LABELS[field] ??
    field
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, (c) => c.toUpperCase())
      .trim()
  );
}

function checkString(value, rule, field, errors) {
  const text = String(value).trim();

  if (rule.min !== undefined && text.length < rule.min) {
    errors[field] = `${label(field)} must be at least ${rule.min} characters`;
    return undefined;
  }
  if (rule.max !== undefined && text.length > rule.max) {
    errors[field] = `${label(field)} must be at most ${rule.max} characters`;
    return undefined;
  }

  return text;
}

function checkNumber(value, rule, field, errors, mustBeInteger) {
  const text = String(value).trim();
  const number = Number(text);

  if (!Number.isFinite(number)) {
    errors[field] = `${label(field)} must be a number`;
    return undefined;
  }
  if (mustBeInteger && !Number.isInteger(number)) {
    errors[field] = `${label(field)} must be a whole number`;
    return undefined;
  }
  if (rule.min !== undefined && number < rule.min) {
    errors[field] = `${label(field)} must be at least ${rule.min}`;
    return undefined;
  }
  if (rule.max !== undefined && number > rule.max) {
    errors[field] = `${label(field)} must be at most ${rule.max}`;
    return undefined;
  }

  return number;
}

function checkDate(value, rule, field, errors) {
  const text = String(value).trim();
  const date = new Date(text);

  if (Number.isNaN(date.getTime())) {
    errors[field] = `${label(field)} must be a valid date`;
    return undefined;
  }
  if (rule.min !== undefined && date < new Date(rule.min)) {
    errors[field] = `${label(field)} must not be before ${rule.min}`;
    return undefined;
  }
  if (rule.max !== undefined && date > new Date(rule.max)) {
    errors[field] = `${label(field)} must not be after ${rule.max}`;
    return undefined;
  }

  return text;
}

function checkEnum(value, rule, field, errors) {
  const text = String(value).trim();

  if (!rule.values.includes(text)) {
    errors[field] = `${label(field)} must be one of: ${rule.values.join(', ')}`;
    return undefined;
  }

  return text;
}

export function validate(schema, source = 'body') {
  return function validateMiddleware(req, res, next) {
    const raw = req[source] ?? {};
    const errors = {};
    const values = {};

    for (const [field, rule] of Object.entries(schema)) {
      const incoming = raw[field];
      const isMissing =
        incoming === undefined || incoming === null || String(incoming).trim() === '';

      if (isMissing) {
        if (rule.required) {
          errors[field] = `${label(field)} is required`;
        } else if (rule.default !== undefined) {
          values[field] = rule.default;
        }
        continue;
      }

      let parsed;
      switch (rule.type) {
        case 'string':
          parsed = checkString(incoming, rule, field, errors);
          break;
        case 'number':
          parsed = checkNumber(incoming, rule, field, errors, false);
          break;
        case 'integer':
          parsed = checkNumber(incoming, rule, field, errors, true);
          break;
        case 'date':
          parsed = checkDate(incoming, rule, field, errors);
          break;
        case 'enum':
          parsed = checkEnum(incoming, rule, field, errors);
          break;
        default:
          throw new Error(`Unknown schema type "${rule.type}" for field "${field}"`);
      }

      if (parsed !== undefined) values[field] = parsed;
    }

    if (Object.keys(errors).length > 0) {
      return next(new ValidationError(errors));
    }

    req.validated = values;
    next();
  };
}

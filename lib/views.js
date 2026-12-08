/**
 * HTML rendering.
 *
 * R2 lists the minimum set of modules; this one is an addition, so that
 * server.js stays about routing and does not grow a few hundred lines of
 * template strings. The reason is noted in the README.
 *
 * public/index.html is the single source of the form markup. It carries
 * {{placeholder}} tokens that get filled in here, which is why the empty form
 * and the 400 "keep what the user typed" form cannot drift apart - there is
 * only one copy of the fields.
 */

import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PLANT_TYPES, LOCATIONS } from './calculator.js';
import { LIMITS } from './validate.js';
import { escapeHtml } from './http-utils.js';

const here = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(here, '..', 'public');

export const STUDENT_NAME = 'Yersaiyn Taubay';
export const STUDENT_ID = '252636';
export const VARIANT = '22';
export const DOMAIN = 'Plant Care and Smart Garden';

const FOOTER = `
  <footer class="site-footer">
    <p>${STUDENT_NAME} · Student ID ${STUDENT_ID}</p>
    <p>Variant ${VARIANT} — ${DOMAIN} · Web Technologies 2 (Back End)</p>
  </footer>`;

// Human-readable label plus a CSS class per category. The label is what makes
// the result readable for someone who cannot distinguish the colours.
const CATEGORY_LABELS = {
  skip: { text: 'Skip watering — rain expected', css: 'cat-skip' },
  low: { text: 'Low need — water rarely', css: 'cat-low' },
  moderate: { text: 'Moderate need', css: 'cat-moderate' },
  high: { text: 'High need — water often', css: 'cat-high' },
};

// index.html is read from disk once and cached. Reading it per request would
// add a disk round trip to every page load for a file that never changes.
let templateCache = null;

async function loadFormTemplate() {
  templateCache ??= await readFile(join(PUBLIC_DIR, 'index.html'), 'utf8');
  return templateCache;
}

export async function loadStylesheet() {
  return readFile(join(PUBLIC_DIR, 'style.css'), 'utf8');
}

/** Replaces every {{key}} token. Unlisted tokens become an empty string. */
function fillTemplate(template, tokens) {
  return template.replaceAll(/\{\{(\w+)\}\}/g, (_, key) => tokens[key] ?? '');
}

function renderOptions(names, selected, placeholder) {
  // An unrecognised value (e.g. "cactus" sent from Postman) must fall back to
  // the placeholder, NOT to the first real option. Otherwise the 400 page
  // would show "Succulent" as chosen and the user could submit a value they
  // never picked while the error message still says the field is invalid.
  const hasValidSelection = names.includes(selected);
  const blank = `<option value=""${hasValidSelection ? '' : ' selected'} disabled>${placeholder}</option>`;
  const options = names.map((name) => {
    const isSelected = name === selected ? ' selected' : '';
    const label = name.charAt(0).toUpperCase() + name.slice(1);
    return `<option value="${escapeHtml(name)}"${isSelected}>${escapeHtml(label)}</option>`;
  });
  return [blank, ...options].join('\n          ');
}

function renderFieldError(field, errors) {
  if (!errors[field]) return '';
  return `<p class="field-error" id="${field}-error">${escapeHtml(errors[field])}</p>`;
}

function renderErrorSummary(errors) {
  const fields = Object.keys(errors);
  if (fields.length === 0) return '';

  const items = fields
    .map((field) => `<li>${escapeHtml(errors[field])}</li>`)
    .join('\n        ');

  return `<div class="error-summary" role="alert">
      <h2>Please fix ${fields.length} ${fields.length === 1 ? 'problem' : 'problems'}</h2>
      <ul>
        ${items}
      </ul>
    </div>`;
}

/**
 * The form page. Used both for GET / (no values, no errors) and for the 400
 * response of POST /calculate, where the submitted values are kept so the user
 * does not retype the whole form.
 */
export async function renderFormPage({ values = {}, errors = {} } = {}) {
  const template = await loadFormTemplate();

  return fillTemplate(template, {
    errorSummary: renderErrorSummary(errors),
    potVolumeL: escapeHtml(values.potVolumeL ?? ''),
    temperatureC: escapeHtml(values.temperatureC ?? ''),
    plantTypeOptions: renderOptions(Object.keys(PLANT_TYPES), values.plantType, 'Choose a plant type'),
    locationOptions: renderOptions(LOCATIONS, values.location, 'Choose a location'),
    rainChecked: values.rainExpected ? 'checked' : '',
    // Injected from LIMITS so the browser's min/max can never disagree with
    // what validate.js enforces.
    potMin: String(LIMITS.potVolumeL.min),
    potMax: String(LIMITS.potVolumeL.max),
    tempMin: String(LIMITS.temperatureC.min),
    tempMax: String(LIMITS.temperatureC.max),
    potVolumeLError: renderFieldError('potVolumeL', errors),
    plantTypeError: renderFieldError('plantType', errors),
    temperatureCError: renderFieldError('temperatureC', errors),
    locationError: renderFieldError('location', errors),
    footer: FOOTER,
  });
}

function renderHistoryList(entries) {
  if (entries.length === 0) return '<p class="muted">No calculations yet.</p>';

  const rows = entries
    .map((entry) => {
      const { input, result, createdAt } = entry;
      const label = CATEGORY_LABELS[result.category] ?? { text: result.category, css: '' };
      return `<tr>
          <td>${escapeHtml(new Date(createdAt).toLocaleString('en-GB'))}</td>
          <td>${escapeHtml(input.plantType)}, ${escapeHtml(input.potVolumeL)} L, ${escapeHtml(input.temperatureC)} °C, ${escapeHtml(input.location)}</td>
          <td>${escapeHtml(result.waterMl)} mL</td>
          <td>${escapeHtml(result.intervalDays)} d</td>
          <td><span class="badge ${label.css}">${escapeHtml(label.text)}</span></td>
        </tr>`;
    })
    .join('\n        ');

  return `<table class="history">
      <caption>Last ${entries.length} calculation${entries.length === 1 ? '' : 's'}</caption>
      <thead>
        <tr><th>When</th><th>Input</th><th>Water</th><th>Interval</th><th>Category</th></tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    </table>`;
}

/** The result page for a successful POST /calculate. */
export function renderResultPage({ input, result, recent }) {
  const label = CATEGORY_LABELS[result.category] ?? { text: result.category, css: '' };

  const waterLine = result.skipped
    ? 'No watering needed — rain is expected for this outdoor plant.'
    : `${escapeHtml(result.waterMl)} mL every ${escapeHtml(result.intervalDays)} days`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Result — Watering Calculator</title>
  <link rel="stylesheet" href="/style.css">
</head>
<body>
  <header class="site-header">
    <h1>Watering result</h1>
    <p class="subtitle">Variant ${VARIANT} — ${DOMAIN}</p>
    <nav><a href="/">Calculator</a> · <a href="/about">About</a></nav>
  </header>

  <main>
    <section class="result-card">
      <p class="badge-row"><span class="badge ${label.css}">${escapeHtml(label.text)}</span></p>
      <p class="result-headline">${waterLine}</p>

      <dl class="result-detail">
        <dt>Pot volume</dt><dd>${escapeHtml(input.potVolumeL)} L</dd>
        <dt>Plant type</dt><dd>${escapeHtml(input.plantType)} (${escapeHtml(PLANT_TYPES[input.plantType])} L per L of pot)</dd>
        <dt>Air temperature</dt><dd>${escapeHtml(input.temperatureC)} °C</dd>
        <dt>Location</dt><dd>${escapeHtml(input.location)}</dd>
        <dt>Rain expected</dt><dd>${input.rainExpected ? 'yes' : 'no'}</dd>
        <dt>Heat adjustment</dt><dd>+${escapeHtml(Math.round((result.heatFactor - 1) * 100))}% (${escapeHtml(result.heatSteps)} full 5 °C step${result.heatSteps === 1 ? '' : 's'} above 20 °C)</dd>
        <dt>Water per watering</dt><dd>${escapeHtml(result.waterMl)} mL</dd>
        <dt>Interval</dt><dd>${escapeHtml(result.intervalDays)} days</dd>
      </dl>

      <p class="actions"><a class="button" href="/">Calculate again</a></p>
    </section>

    <section>
      ${renderHistoryList(recent)}
    </section>
  </main>

  ${FOOTER}
</body>
</html>
`;
}

/** GET /about — carries the personal element required by the course rules. */
export function renderAboutPage() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>About — Watering Calculator</title>
  <link rel="stylesheet" href="/style.css">
</head>
<body>
  <header class="site-header">
    <h1>About this project</h1>
    <nav><a href="/">Calculator</a> · <a href="/about">About</a></nav>
  </header>

  <main>
    <dl class="result-detail">
      <dt>Student</dt><dd>${STUDENT_NAME}</dd>
      <dt>Student ID</dt><dd>${STUDENT_ID}</dd>
      <dt>Variant</dt><dd>${VARIANT}</dd>
      <dt>Domain</dt><dd>${DOMAIN}</dd>
      <dt>Course</dt><dd>Web Technologies 2 (Back End) — WT (B) 1208</dd>
      <dt>Assignment</dt><dd>A1 — Server-Side Programming Fundamentals with Node.js</dd>
      <dt>Runtime</dt><dd>Node.js ${process.version}, no runtime dependencies</dd>
    </dl>
  </main>

  ${FOOTER}
</body>
</html>
`;
}

/** Shared shell for 404, 405, 413 and 500 HTML responses. */
export function renderErrorPage(status, title, message) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${status} — ${escapeHtml(title)}</title>
  <link rel="stylesheet" href="/style.css">
</head>
<body>
  <header class="site-header">
    <h1>${status} — ${escapeHtml(title)}</h1>
  </header>

  <main>
    <p>${escapeHtml(message)}</p>
    <p class="actions"><a class="button" href="/">Back to the calculator</a></p>
  </main>

  ${FOOTER}
</body>
</html>
`;
}

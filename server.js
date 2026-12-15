import { createServer } from 'node:http';

import { calculateWatering } from './lib/calculator.js';
import { validateInput, validateLimit } from './lib/validate.js';
import {
  addEntry,
  clearHistory,
  getHistory,
  HistoryCorruptedError,
} from './lib/storage.js';
import {
  BodyTooLargeError,
  parseFormBody,
  parseQuery,
  readBody,
  sendCsv,
  sendCss,
  sendHtml,
  sendJson,
  sendNoContent,
} from './lib/http-utils.js';
import {
  loadStylesheet,
  renderAboutPage,
  renderErrorPage,
  renderFormPage,
  renderResultPage,
} from './lib/views.js';

const PORT = process.env.PORT || 3000;

async function getForm(req, res) {
  sendHtml(res, 200, await renderFormPage());
}

async function getStylesheet(req, res) {
  sendCss(res, 200, await loadStylesheet());
}

async function postCalculate(req, res) {
  const body = await readBody(req);
  const raw = parseFormBody(body);

  const { ok, values, errors } = validateInput(raw);

  if (!ok) {
    sendHtml(res, 400, await renderFormPage({ values: raw, errors }));
    return;
  }

  const result = calculateWatering(values);
  await addEntry(values, result);

  const recent = await getHistory(10);
  sendHtml(res, 200, renderResultPage({ input: values, result, recent }));
}

async function getApiCalculate(req, res, url) {
  const raw = parseQuery(url);
  const { ok, values, errors } = validateInput(raw);

  if (!ok) {
    sendJson(res, 400, { error: 'ValidationError', details: errors });
    return;
  }

  const result = calculateWatering(values);
  const entry = await addEntry(values, result);

  sendJson(res, 200, {
    input: values,
    result,
    calculatedAt: entry.createdAt,
  });
}

async function getApiHistory(req, res, url) {
  const limit = validateLimit(url.searchParams.get('limit'));

  if (!limit.ok) {
    sendJson(res, 400, {
      error: 'ValidationError',
      details: { limit: limit.error },
    });
    return;
  }

  sendJson(res, 200, await getHistory(limit.value));
}

async function deleteApiHistory(req, res) {
  await clearHistory();
  sendNoContent(res);
}

async function getApiHistoryCsv(req, res) {
  const entries = await getHistory(100);

  const columns = [
    'id',
    'createdAt',
    'potVolumeL',
    'plantType',
    'temperatureC',
    'location',
    'rainExpected',
    'waterMl',
    'intervalDays',
    'category',
  ];

  const rows = entries.map((entry) => [
    entry.id,
    entry.createdAt,
    entry.input.potVolumeL,
    entry.input.plantType,
    entry.input.temperatureC,
    entry.input.location,
    entry.input.rainExpected,
    entry.result.waterMl,
    entry.result.intervalDays,
    entry.result.category,
  ]);

  const csv = [columns, ...rows].map(toCsvRow).join('\r\n');

  sendCsv(res, 200, `${csv}\r\n`, 'history.csv');
}

function toCsvRow(values) {
  return values
    .map((value) => {
      const text = String(value ?? '');
      return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
    })
    .join(',');
}

async function getAbout(req, res) {
  sendHtml(res, 200, renderAboutPage());
}

const routes = new Map([
  ['GET /', getForm],
  ['GET /style.css', getStylesheet],
  ['POST /calculate', postCalculate],
  ['GET /api/calculate', getApiCalculate],
  ['GET /api/history', getApiHistory],
  ['DELETE /api/history', deleteApiHistory],
  ['GET /api/history.csv', getApiHistoryCsv],
  ['GET /about', getAbout],
]);

function methodsFor(pathname) {
  const allowed = [];
  for (const key of routes.keys()) {
    const [method, path] = key.split(' ');
    if (path === pathname) allowed.push(method);
  }
  return allowed;
}

function wantsJson(pathname) {
  return pathname.startsWith('/api/');
}

function sendError(res, pathname, status, title, message, extraHeaders = {}) {
  if (res.headersSent) {
    res.end();
    return;
  }

  for (const [name, value] of Object.entries(extraHeaders)) {
    res.setHeader(name, value);
  }

  if (wantsJson(pathname)) {
    sendJson(res, status, { error: title, message });
  } else {
    sendHtml(res, status, renderErrorPage(status, title, message));
  }
}

async function handleRequest(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const { pathname } = url;

  const handler = routes.get(`${req.method} ${pathname}`);

  if (!handler) {
    const allowed = methodsFor(pathname);

    if (allowed.length > 0) {
      sendError(
        res,
        pathname,
        405,
        'Method Not Allowed',
        `${req.method} is not supported for ${pathname}. Allowed: ${allowed.join(', ')}.`,
        { Allow: allowed.join(', ') },
      );
      return;
    }

    sendError(res, pathname, 404, 'Not Found', `No route matches ${pathname}.`);
    return;
  }

  try {
    await handler(req, res, url);
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      res.setHeader('Connection', 'close');
      sendError(
        res,
        pathname,
        413,
        'Payload Too Large',
        'The request body is larger than 10 KB.',
      );
      res.once('finish', () => req.destroy());
      return;
    }

    if (error instanceof HistoryCorruptedError) {
      console.error('[storage] history.json is unreadable:', error.cause ?? error);
      sendError(
        res,
        pathname,
        500,
        'Internal Server Error',
        'The calculation history could not be read.',
      );
      return;
    }

    console.error('[server] unhandled error:', error);
    sendError(
      res,
      pathname,
      500,
      'Internal Server Error',
      'Something went wrong on the server.',
    );
  }
}

const server = createServer((req, res) => {
  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - startedAt) / 1e6;
    console.log(
      `${new Date().toISOString()} ${req.method} ${req.url} ${res.statusCode} ${ms.toFixed(1)}ms`,
    );
  });

  handleRequest(req, res);
});

server.listen(PORT, () => {
  console.log(`Listening on http://localhost:${PORT}`);
});

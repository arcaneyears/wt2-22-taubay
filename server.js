/**
 * Variant 22 - Plant Care and Smart Garden
 * A1: plain Node.js server, no framework, no runtime dependencies.
 *
 * Yersaiyn Taubay - 252636
 *
 * Request path:
 *   http.createServer -> handleRequest -> route lookup -> handler
 *                                      -> 405 if the path exists for other methods
 *                                      -> 404 otherwise
 * Every response is logged once, on the 'finish' event.
 */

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

/* ------------------------------------------------------------------ handlers */

async function getForm(req, res) {
  sendHtml(res, 200, await renderFormPage());
}

async function getStylesheet(req, res) {
  sendCss(res, 200, await loadStylesheet());
}

/**
 * POST /calculate - form submission, answers with an HTML page.
 * On invalid input it re-renders the form with the entered values kept, so
 * nothing is retyped, and returns 400 rather than 200: the request failed, and
 * a 200 would tell caches and API clients that it succeeded.
 */
async function postCalculate(req, res) {
  const body = await readBody(req);
  const raw = parseFormBody(body);

  const { ok, values, errors } = validateInput(raw);

  if (!ok) {
    // `raw` is echoed back, not `values`, so a rejected field still shows what
    // the user actually typed instead of being blanked out.
    sendHtml(res, 400, await renderFormPage({ values: raw, errors }));
    return;
  }

  const result = calculateWatering(values);
  await addEntry(values, result);

  const recent = await getHistory(10);
  sendHtml(res, 200, renderResultPage({ input: values, result, recent }));
}

/** GET /api/calculate - same calculation, same validation, JSON in and out. */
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

/** Bonus: the history as a downloadable CSV file. */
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

/**
 * A value containing a comma, quote or newline has to be quoted, and inner
 * quotes are doubled. Without this one stray comma shifts every later column.
 */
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

/* -------------------------------------------------------------- route table */

/**
 * "METHOD /path" -> handler. A Map instead of a long if/else chain: adding a
 * route is one line, and 404/405 are decided in one place below.
 */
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

/**
 * Which methods a known path accepts, derived from the route keys so it can
 * never fall out of sync with the table above. Used for the Allow header.
 */
function methodsFor(pathname) {
  const allowed = [];
  for (const key of routes.keys()) {
    const [method, path] = key.split(' ');
    if (path === pathname) allowed.push(method);
  }
  return allowed;
}

/** Paths under /api/ get JSON errors; everything else gets an HTML page. */
function wantsJson(pathname) {
  return pathname.startsWith('/api/');
}

function sendError(res, pathname, status, title, message, extraHeaders = {}) {
  if (res.headersSent) {
    // A response is already on the wire. Writing a second one throws
    // ERR_HTTP_HEADERS_SENT, so just close the connection.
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

/* ----------------------------------------------------------------- dispatch */

async function handleRequest(req, res) {
  // The second argument is only a base for relative URLs; req.url never
  // carries a host, so the value itself is irrelevant.
  const url = new URL(req.url, 'http://localhost');
  const { pathname } = url;

  const handler = routes.get(`${req.method} ${pathname}`);

  if (!handler) {
    const allowed = methodsFor(pathname);

    if (allowed.length > 0) {
      // The path exists, the method does not: 405, and the Allow header tells
      // the client what it should have used.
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
      // The body was only paused, so close the socket once the 413 has flushed
      // instead of waiting for the rest of an upload we are rejecting.
      res.once('finish', () => req.destroy());
      return;
    }

    if (error instanceof HistoryCorruptedError) {
      // The parse error is logged here and never returned: a stack trace in
      // the response leaks file paths and library versions.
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

/* ------------------------------------------------------------------- server */

const server = createServer((req, res) => {
  const startedAt = process.hrtime.bigint();

  // 'finish' fires once the response has been handed to the OS, so the status
  // code and the real duration are both known by then.
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - startedAt) / 1e6;
    console.log(
      `${new Date().toISOString()} ${req.method} ${req.url} ${res.statusCode} ${ms.toFixed(1)}ms`,
    );
  });

  handleRequest(req, res);
});

// The port is read from the environment because a host like Render assigns one
// at runtime; 3000 is only the local default.
server.listen(PORT, () => {
  console.log(`Listening on http://localhost:${PORT}`);
});

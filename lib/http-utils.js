/**
 * Small helpers that a framework would normally provide: response shortcuts,
 * streamed body reading with a size cap, and query parsing.
 */

// 10 KB, per R4. Counted in BYTES, not characters - one emoji is 4 bytes, so a
// character count would let a crafted body through.
export const MAX_BODY_BYTES = 10 * 1024;

/** Thrown by readBody when the cap is exceeded; server.js maps it to 413. */
export class BodyTooLargeError extends Error {
  constructor() {
    super(`Request body exceeds ${MAX_BODY_BYTES} bytes`);
    this.name = 'BodyTooLargeError';
  }
}

export function sendHtml(res, status, html) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(html),
  });
  res.end(html);
}

export function sendJson(res, status, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

export function sendCss(res, status, css) {
  res.writeHead(status, {
    'Content-Type': 'text/css; charset=utf-8',
    'Content-Length': Buffer.byteLength(css),
  });
  res.end(css);
}

export function sendCsv(res, status, csv, filename) {
  res.writeHead(status, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Content-Length': Buffer.byteLength(csv),
  });
  res.end(csv);
}

/** 204 must not carry a body, so this sends headers only. */
export function sendNoContent(res) {
  res.writeHead(204);
  res.end();
}

/**
 * Reads the request body from the stream.
 *
 * The body arrives as a sequence of TCP packets, so it is not available as one
 * value when the handler starts - req is an async iterable of Buffers and we
 * accumulate them. Bytes are counted as they arrive so an oversized upload is
 * rejected mid-flight instead of after it is fully buffered in memory.
 */
export function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;

    function cleanup() {
      settled = true;
      req.off('data', onData);
      req.off('end', onEnd);
      req.off('error', onError);
    }

    function onData(chunk) {
      if (settled) return;

      // chunk is a Buffer, so .length is already a byte count.
      total += chunk.length;

      if (total > MAX_BODY_BYTES) {
        // pause() rather than destroy(): the socket has to stay alive long
        // enough for server.js to write the 413 response on it. The caller
        // closes the connection once that response has flushed.
        req.pause();
        cleanup();
        reject(new BodyTooLargeError());
        return;
      }

      chunks.push(chunk);
    }

    function onEnd() {
      if (settled) return;
      cleanup();
      resolve(Buffer.concat(chunks).toString('utf8'));
    }

    function onError(error) {
      if (settled) return;
      cleanup();
      reject(error);
    }

    req.on('data', onData);
    req.on('end', onEnd);
    req.on('error', onError);
  });
}

/**
 * Flattens URLSearchParams into a plain object. Repeated keys keep the last
 * value, which matches how the form behaves.
 */
function searchParamsToObject(params) {
  const result = {};
  for (const [key, value] of params) result[key] = value;
  return result;
}

/** Query string of a parsed URL -> plain object. */
export function parseQuery(url) {
  return searchParamsToObject(url.searchParams);
}

/**
 * application/x-www-form-urlencoded text -> plain object.
 * URLSearchParams handles the percent-decoding and the + for space, which is
 * why no body-parsing package is needed.
 */
export function parseFormBody(text) {
  return searchParamsToObject(new URLSearchParams(text));
}

/**
 * Escapes text before it goes into HTML.
 *
 * The 400 page echoes back whatever the user typed. Without escaping, a value
 * like <script>alert(1)</script> would be rendered as a live script - a stored
 * XSS hole opened by the "keep the entered values" requirement.
 */
export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export const MAX_BODY_BYTES = 10 * 1024;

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

export function sendNoContent(res) {
  res.writeHead(204);
  res.end();
}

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

      total += chunk.length;

      if (total > MAX_BODY_BYTES) {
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

function searchParamsToObject(params) {
  const result = {};
  for (const [key, value] of params) result[key] = value;
  return result;
}

export function parseQuery(url) {
  return searchParamsToObject(url.searchParams);
}

export function parseFormBody(text) {
  return searchParamsToObject(new URLSearchParams(text));
}

export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const TITLES = {
  400: 'Bad Request',
  404: 'Not Found',
  409: 'Conflict',
  500: 'Internal Server Error',
};

const PG_STATUS = {
  '23505': 409,
  '23503': 409,
  '23514': 400,
  '22P02': 400,
  '22007': 400,
  '22003': 400,
};

const PG_MESSAGE = {
  '23505': 'A record with these values already exists',
  '23503': 'This record is referenced by other records, or it points at something that does not exist',
  '23514': 'A value breaks a database rule',
  '22P02': 'A value has the wrong format',
  '22007': 'A date value has the wrong format',
  '22003': 'A number is out of range',
};

export function errorHandler(err, req, res, next) {
  if (err.code && PG_STATUS[err.code] && !Number.isInteger(err.status)) {
    console.error('[db]', err.code, err.detail ?? err.message);
    err.status = PG_STATUS[err.code];
    err.message = PG_MESSAGE[err.code];
    err.name = 'DatabaseError';
  }

  const status = Number.isInteger(err.status) ? err.status : 500;

  if (status >= 500) {
    console.error('[error]', err.stack ?? err);
  }

  // 502 and 504 describe an upstream service, not a bug in this app, so their
  // message is safe and useful. Only a real 500 is replaced with a generic one.
  const message =
    status === 500 ? 'Something went wrong on the server.' : err.message;

  const fields = err.fields ?? (err.field ? { [err.field]: err.message } : undefined);

  if (res.headersSent) return next(err);

  if (req.originalUrl.startsWith('/api/')) {
    return res.status(status).json({
      error: err.name ?? TITLES[status] ?? 'Error',
      message,
      ...(fields ? { details: fields } : {}),
    });
  }

  if (status === 400 || status === 409) {
    const form = res.locals.formView;
    if (form) {
      return res.status(status).render(form.view, {
        ...form.locals,
        values: { ...form.locals.values, ...req.body },
        errors: fields ?? {},
        formError: fields ? null : message,
      });
    }
  }

  res.status(status).render('error', {
    title: `${status} — ${TITLES[status] ?? 'Error'}`,
    status,
    message,
  });
}

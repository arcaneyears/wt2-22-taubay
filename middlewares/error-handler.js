const TITLES = {
  400: 'Bad Request',
  404: 'Not Found',
  409: 'Conflict',
  500: 'Internal Server Error',
};

export function errorHandler(err, req, res, next) {
  const status = Number.isInteger(err.status) ? err.status : 500;

  if (status >= 500) {
    console.error('[error]', err.stack ?? err);
  }

  const message =
    status >= 500 ? 'Something went wrong on the server.' : err.message;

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

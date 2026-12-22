import express from 'express';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { logger } from './middlewares/logger.js';
import { notFound } from './middlewares/not-found.js';
import { errorHandler } from './middlewares/error-handler.js';
import { pagesRouter } from './routes/pages.routes.js';
import { plantsRouter } from './routes/plants.routes.js';
import { apiRouter } from './routes/api.routes.js';
import { calculatorRouter } from './routes/calculator.routes.js';

const here = dirname(fileURLToPath(import.meta.url));

export const app = express();

app.set('view engine', 'ejs');
app.set('views', join(here, 'views'));

app.locals.student = { name: 'Yersaiyn Taubay', id: '252636' };
app.locals.variant = { number: 22, domain: 'Plant Care and Smart Garden' };

app.use(express.urlencoded({ extended: false }));
app.use(express.static(join(here, 'public')));

app.use(logger);

app.use('/', pagesRouter);
app.use('/plants', plantsRouter);
app.use('/calculator', calculatorRouter);
app.use('/api', apiRouter);

app.use(notFound);
app.use(errorHandler);

export default app;

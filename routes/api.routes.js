import { Router } from 'express';

import * as plantsController from '../controllers/plants.controller.js';
import * as calculatorController from '../controllers/calculator.controller.js';
import { validate } from '../middlewares/validate.js';
import { loadItem } from '../middlewares/load-item.js';
import { calculatorSchema } from '../lib/schemas.js';

export const apiRouter = Router();

apiRouter.get('/plants', plantsController.apiList);
apiRouter.get('/plants/:id', loadItem, plantsController.apiShow);

apiRouter.get(
  '/calculate',
  validate(calculatorSchema, 'query'),
  calculatorController.apiCalculate,
);

import { Router } from 'express';

import * as controller from '../controllers/calculator.controller.js';
import { validate } from '../middlewares/validate.js';
import { calculatorSchema } from '../lib/schemas.js';

export const calculatorRouter = Router();

function skipValidationWhenEmpty(middleware) {
  return function maybeValidate(req, res, next) {
    if (Object.keys(req.query).length === 0) return next();
    return middleware(req, res, next);
  };
}

calculatorRouter.get(
  '/',
  skipValidationWhenEmpty(validate(calculatorSchema, 'query')),
  controller.page,
);

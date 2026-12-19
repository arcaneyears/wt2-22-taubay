import { Router } from 'express';

import * as controller from '../controllers/plants.controller.js';
import { validate } from '../middlewares/validate.js';
import { loadItem } from '../middlewares/load-item.js';
import { plantSchema } from '../lib/schemas.js';

export const plantsRouter = Router();

function rememberForm(mode) {
  return function rememberFormMiddleware(req, res, next) {
    res.locals.formView = {
      view: 'plants/form',
      locals: {
        title: mode === 'create' ? 'New plant' : 'Edit plant',
        mode,
        action: mode === 'create' ? '/plants' : `/plants/${req.params.id}`,
        values: {},
      },
    };
    next();
  };
}

plantsRouter.get('/', controller.listPage);
plantsRouter.get('/new', controller.newPage);

plantsRouter.post('/', rememberForm('create'), validate(plantSchema), controller.create);

plantsRouter.get('/:id', loadItem, controller.showPage);
plantsRouter.get('/:id/edit', loadItem, controller.editPage);

plantsRouter.post(
  '/:id',
  rememberForm('edit'),
  loadItem,
  validate(plantSchema),
  controller.update,
);

plantsRouter.post('/:id/delete', loadItem, controller.remove);

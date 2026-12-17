import * as plantsService from '../services/plants.service.js';

export async function loadItem(req, res, next) {
  const plant = await plantsService.getById(req.params.id);

  req.item = plant;
  res.locals.item = plant;

  next();
}

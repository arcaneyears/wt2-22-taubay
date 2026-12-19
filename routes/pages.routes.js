import { Router } from 'express';

import * as plantsService from '../services/plants.service.js';

export const pagesRouter = Router();

pagesRouter.get('/', async (req, res) => {
  const { total } = await plantsService.list({ limit: '1' });

  res.render('home', { title: 'Plant Care and Smart Garden', total });
});

pagesRouter.get('/about', (req, res) => {
  res.render('about', { title: 'About' });
});

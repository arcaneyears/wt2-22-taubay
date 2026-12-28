import { Router } from 'express';
import express from 'express';

import * as api from '../controllers/api.controller.js';
import * as calculatorController from '../controllers/calculator.controller.js';
import { validate } from '../middlewares/validate.js';
import { plantSchema, careLogSchema, calculatorSchema } from '../lib/schemas.js';

export const apiRouter = Router();

apiRouter.use(express.json());

apiRouter.get('/gardens', api.listGardens);
apiRouter.delete('/gardens/:id', api.deleteGarden);

apiRouter.get('/plants', api.listPlants);
apiRouter.post('/plants', validate(plantSchema), api.createPlant);
apiRouter.get('/plants/:id', api.showPlant);
apiRouter.put('/plants/:id', validate(plantSchema), api.updatePlant);
apiRouter.delete('/plants/:id', api.deletePlant);

apiRouter.get('/plants/:id/care-logs', api.listLogs);
apiRouter.post('/plants/:id/care-logs', validate(careLogSchema), api.createLog);

apiRouter.get('/reports/care-summary', api.careReport);
apiRouter.get('/external/weather', api.externalWeather);

apiRouter.get('/calculate', validate(calculatorSchema, 'query'), calculatorController.apiCalculate);

import * as plantsService from '../services/plants.service.js';
import * as gardensRepository from '../models/gardens.repository.js';
import { getWeather } from '../services/open-meteo.client.js';
import { calculateWatering } from '../lib/calculator.js';
import { NotFoundError } from '../lib/errors.js';

function listQuery(req) {
  const { q, sunlight, location, sort, order, page, limit } = req.query;
  return { q, sunlight, location, sort, order, page, limit };
}

export async function listPlants(req, res) {
  const { items, total, page, limit } = await plantsService.list(listQuery(req));
  res.json({ data: items, meta: { page, limit, total } });
}

export async function showPlant(req, res) {
  const plant = await plantsService.getByIdWithLogs(req.params.id);

  if (req.query.include === 'external') {
    const weather = await getWeather(plant.latitude, plant.longitude);
    const advice = calculateWatering({
      potVolumeL: Number(plant.potVolumeL),
      plantType: guessPlantType(plant.species),
      temperatureC: weather.temperatureC ?? 20,
      location: plant.location,
      rainExpected: weather.rainExpected,
    });

    return res.json({ ...plant, weather, wateringAdvice: advice });
  }

  res.json(plant);
}

/**
 * The A1 calculator works on three coarse types. The database stores a real
 * species, so this maps one to the other for the enrichment endpoint.
 */
function guessPlantType(species) {
  const text = String(species).toLowerCase();
  if (/cactus|echinocactus|echeveria|aloe|zamioculcas|succulent/.test(text)) return 'succulent';
  if (/ocimum|mentha|salvia|basil|mint|rosemary|thyme/.test(text)) return 'herb';
  return 'tropical';
}

export async function createPlant(req, res) {
  const plant = await plantsService.create(req.validated);
  res.status(201).location(`/api/plants/${plant.id}`).json(plant);
}

export async function updatePlant(req, res) {
  const plant = await plantsService.update(req.params.id, req.validated);
  res.json(plant);
}

export async function deletePlant(req, res) {
  await plantsService.remove(req.params.id);
  res.status(204).end();
}

export async function listLogs(req, res) {
  res.json(await plantsService.listLogs(req.params.id));
}

export async function createLog(req, res) {
  const log = await plantsService.addLog(req.params.id, req.validated);
  res.status(201).location(`/api/plants/${req.params.id}/care-logs`).json(log);
}

export async function careReport(req, res) {
  const rows = await plantsService.report({ from: req.query.from, to: req.query.to });
  res.json({ data: rows, meta: { from: req.query.from ?? null, to: req.query.to ?? null } });
}

export async function externalWeather(req, res) {
  const { gardenId, latitude, longitude } = req.query;

  if (gardenId) {
    const garden = await gardensRepository.findById(gardenId);
    if (!garden) throw new NotFoundError(`No garden with id ${gardenId}`);

    const weather = await getWeather(garden.latitude, garden.longitude);
    return res.json({ garden: { id: garden.id, name: garden.name, city: garden.city }, weather });
  }

  res.json({ weather: await getWeather(latitude, longitude) });
}

export async function listGardens(req, res) {
  res.json({ data: await gardensRepository.findAll() });
}

export async function deleteGarden(req, res) {
  const deleted = await gardensRepository.remove(req.params.id);
  if (!deleted) throw new NotFoundError(`No garden with id ${req.params.id}`);
  res.status(204).end();
}

import * as plantsService from '../services/plants.service.js';
import * as gardensRepository from '../models/gardens.repository.js';

const MESSAGES = {
  created: 'Plant created',
  updated: 'Plant updated',
  deleted: 'Plant deleted',
};

function listQuery(req) {
  const { q, sunlight, location, sort, order, page, limit } = req.query;
  return { q, sunlight, location, sort, order, page, limit };
}

function emptyPlant() {
  return {
    gardenId: '',
    nickname: '',
    species: '',
    location: '',
    potVolumeL: '',
    lastWateredAt: '',
    sunlight: '',
    notes: '',
  };
}

export async function listPage(req, res) {
  const result = await plantsService.list(listQuery(req));

  res.render('plants/list', {
    title: 'Plants',
    ...result,
    filters: listQuery(req),
    message: MESSAGES[req.query.msg] ?? null,
  });
}

export async function showPage(req, res) {
  const plant = await plantsService.getByIdWithLogs(req.item.id);
  res.render('plants/show', {
    title: plant.nickname,
    plant,
    message: MESSAGES[req.query.msg] ?? null,
  });
}

export async function newPage(req, res) {
  res.render('plants/form', {
    title: 'New plant',
    mode: 'create',
    action: '/plants',
    values: emptyPlant(),
    gardens: await gardensRepository.findAll(),
    errors: {},
    formError: null,
  });
}

export async function editPage(req, res) {
  res.render('plants/form', {
    title: `Edit ${req.item.nickname}`,
    mode: 'edit',
    action: `/plants/${req.item.id}`,
    values: req.item,
    gardens: await gardensRepository.findAll(),
    errors: {},
    formError: null,
  });
}

export async function create(req, res) {
  const plant = await plantsService.create(req.validated);
  res.redirect(303, `/plants/${plant.id}?msg=created`);
}

export async function update(req, res) {
  const plant = await plantsService.update(req.item.id, req.validated);
  res.redirect(303, `/plants/${plant.id}?msg=updated`);
}

export async function remove(req, res) {
  await plantsService.remove(req.item.id);
  res.redirect(303, '/plants?msg=deleted');
}

export async function apiList(req, res) {
  const result = await plantsService.list(listQuery(req));
  res.json(result);
}

export async function apiShow(req, res) {
  res.json(req.item);
}

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

import { app } from '../app.js';
import { closePool, query } from '../lib/db.js';

const PREFIX = `T${process.pid}`;

after(async () => {
  await query('DELETE FROM plants WHERE nickname LIKE $1', [`${PREFIX}%`]);
  await closePool();
});

async function firstGardenId() {
  const res = await request(app).get('/api/gardens');
  return res.body.data[0].id;
}

function plantBody(gardenId, nickname, overrides = {}) {
  return {
    gardenId,
    nickname,
    species: 'Testus unitus',
    location: 'indoor',
    potVolumeL: 4.5,
    lastWateredAt: '2026-12-14',
    sunlight: 'medium',
    ...overrides,
  };
}

test('GET /api/plants returns data and meta', async () => {
  const res = await request(app).get('/api/plants?limit=5');

  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body.data));
  assert.deepEqual(Object.keys(res.body.meta).sort(), ['limit', 'page', 'total']);
  assert.ok(res.body.meta.total >= 10, 'the seed must hold at least 10 plants');
  assert.ok(res.body.data[0].gardenName, 'the list is joined with gardens');
});

test('GET /api/plants supports search, filter and sort', async () => {
  const search = await request(app).get('/api/plants?q=aloe');
  assert.ok(search.body.data.every((p) => /aloe/i.test(p.nickname + p.species)));

  const filtered = await request(app).get('/api/plants?sunlight=direct&limit=50');
  assert.ok(filtered.body.data.every((p) => p.sunlight === 'direct'));

  const sorted = await request(app).get('/api/plants?sort=potVolumeL&order=desc&limit=50');
  const volumes = sorted.body.data.map((p) => Number(p.potVolumeL));
  assert.deepEqual(volumes, [...volumes].sort((a, b) => b - a));
});

test('an unknown sort column is rejected instead of reaching SQL', async () => {
  const res = await request(app).get('/api/plants?sort=id;DROP TABLE plants');

  assert.equal(res.status, 400);
  assert.ok(res.body.details.sort);

  const still = await request(app).get('/api/plants?limit=1');
  assert.equal(still.status, 200, 'the table must still exist');
});

test('a malformed uuid returns 400 and a missing one returns 404', async () => {
  const bad = await request(app).get('/api/plants/not-a-uuid');
  assert.equal(bad.status, 400);

  const missing = await request(app).get('/api/plants/00000000-0000-4000-8000-000000000000');
  assert.equal(missing.status, 404);
});

test('GET /api/plants/:id joins the care logs in one response', async () => {
  const list = await request(app).get('/api/plants?q=Monty');
  const res = await request(app).get(`/api/plants/${list.body.data[0].id}`);

  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body.careLogs));
  assert.ok(res.body.careLogs.length > 0);
  assert.ok(res.body.gardenName);
});

test('POST creates a plant with 201 and a Location header', async () => {
  const gardenId = await firstGardenId();
  const res = await request(app).post('/api/plants').send(plantBody(gardenId, `${PREFIX}Created`));

  assert.equal(res.status, 201);
  assert.match(res.headers.location, /^\/api\/plants\/[0-9a-f-]{36}$/);
  assert.equal(res.body.potVolumeL, 4.5);

  const read = await request(app).get(`/api/plants/${res.body.id}`);
  assert.equal(read.status, 200);
});

test('a duplicate nickname is rejected with 409', async () => {
  const gardenId = await firstGardenId();
  await request(app).post('/api/plants').send(plantBody(gardenId, `${PREFIX}Dup`));

  const second = await request(app).post('/api/plants').send(plantBody(gardenId, `${prefixLower()}dup`));

  assert.equal(second.status, 409);
  assert.match(second.body.message, /already exists/);
});

function prefixLower() {
  return PREFIX.toLowerCase();
}

test('an unknown garden is rejected with 400', async () => {
  const res = await request(app)
    .post('/api/plants')
    .send(plantBody('00000000-0000-4000-8000-000000000000', `${PREFIX}Ghost`));

  assert.equal(res.status, 400);
  assert.ok(res.body.details.gardenId);
});

test('PUT updates and DELETE removes a plant', async () => {
  const gardenId = await firstGardenId();
  const created = await request(app).post('/api/plants').send(plantBody(gardenId, `${PREFIX}Cycle`));

  const updated = await request(app)
    .put(`/api/plants/${created.body.id}`)
    .send(plantBody(gardenId, `${PREFIX}Cycle`, { location: 'outdoor', potVolumeL: 9 }));

  assert.equal(updated.status, 200);
  assert.equal(updated.body.location, 'outdoor');
  assert.equal(updated.body.potVolumeL, 9);

  const removed = await request(app).delete(`/api/plants/${created.body.id}`);
  assert.equal(removed.status, 204);

  const gone = await request(app).get(`/api/plants/${created.body.id}`);
  assert.equal(gone.status, 404);
});

test('the care-log transaction writes both tables', async () => {
  const gardenId = await firstGardenId();
  const created = await request(app)
    .post('/api/plants')
    .send(plantBody(gardenId, `${PREFIX}Tx`, { lastWateredAt: '2026-11-01' }));

  const log = await request(app)
    .post(`/api/plants/${created.body.id}/care-logs`)
    .send({ action: 'water', waterMl: 300, notes: 'from the test' });

  assert.equal(log.status, 201);

  const after = await request(app).get(`/api/plants/${created.body.id}`);
  assert.notEqual(after.body.lastWateredAt, '2026-11-01', 'watering must touch the plant row');
  assert.equal(after.body.careLogs.length, 1);
});

test('a watering without an amount is rejected and nothing is stored', async () => {
  const gardenId = await firstGardenId();
  const created = await request(app).post('/api/plants').send(plantBody(gardenId, `${PREFIX}NoAmount`));

  const bad = await request(app)
    .post(`/api/plants/${created.body.id}/care-logs`)
    .send({ action: 'water' });

  assert.equal(bad.status, 400);

  const logs = await request(app).get(`/api/plants/${created.body.id}/care-logs`);
  assert.equal(logs.body.length, 0, 'the rejected log must not be stored');
});

test('the report aggregates with JOIN and GROUP BY', async () => {
  const res = await request(app).get('/api/reports/care-summary');

  assert.equal(res.status, 200);
  assert.ok(res.body.data.length > 0);

  const row = res.body.data[0];
  assert.deepEqual(
    Object.keys(row).sort(),
    ['avgWaterMl', 'careEvents', 'garden', 'lastCareAt', 'plant', 'totalWaterMl', 'waterings'],
  );
  assert.ok(row.careEvents >= 1);

  const bad = await request(app).get('/api/reports/care-summary?from=not-a-date');
  assert.equal(bad.status, 400);
});

test('the external weather endpoint cleans the payload and caches it', async () => {
  const gardenId = await firstGardenId();

  const first = await request(app).get(`/api/external/weather?gardenId=${gardenId}`);
  assert.equal(first.status, 200);
  assert.ok(first.body.weather.temperatureC !== undefined);
  assert.ok(
    Object.keys(first.body.weather).length <= 10,
    'only the fields we need are returned',
  );

  const second = await request(app).get(`/api/external/weather?gardenId=${gardenId}`);
  assert.equal(second.body.weather.cached, true, 'the second call comes from the cache');

  const missing = await request(app).get(
    '/api/external/weather?gardenId=00000000-0000-4000-8000-000000000000',
  );
  assert.equal(missing.status, 404);
});

test('the A2 pages still work on top of the database', async () => {
  for (const path of ['/', '/plants', '/plants/new', '/calculator', '/about']) {
    const res = await request(app).get(path);
    assert.equal(res.status, 200, `${path} must still render`);
  }

  const list = await request(app).get('/plants');
  assert.match(list.text, /Monty/, 'the list page shows database rows');
});

test('user input is escaped in the rendered page', async () => {
  const gardenId = await firstGardenId();
  const created = await request(app)
    .post('/plants')
    .type('form')
    .send(plantBody(gardenId, `${PREFIX}<script>alert(1)</script>`));

  const id = created.headers.location.split('/')[2].split('?')[0];
  const page = await request(app).get(`/plants/${id}`);

  assert.ok(!page.text.includes('<script>alert(1)</script>'));
  assert.ok(page.text.includes('&lt;script&gt;'));
});

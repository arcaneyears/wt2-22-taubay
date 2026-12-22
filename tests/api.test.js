import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';

const here = dirname(fileURLToPath(import.meta.url));
const TEST_FILE = join(tmpdir(), `plants-test-${process.pid}.json`);

copyFileSync(join(here, '..', 'data', 'plants.json'), TEST_FILE);
process.env.PLANTS_FILE = TEST_FILE;

process.on('exit', () => {
  rmSync(TEST_FILE, { force: true });
  rmSync(`${TEST_FILE}.tmp`, { force: true });
});

const { app } = await import('../app.js');

test('GET /api/plants returns the seeded list', async () => {
  const res = await request(app).get('/api/plants?limit=50');

  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body.items));
  assert.ok(res.body.total >= 8, 'at least 8 seed records are required');
});

test('GET /api/plants supports search, filter and sort', async () => {
  const search = await request(app).get('/api/plants?q=aloe');
  assert.equal(search.status, 200);
  assert.ok(search.body.items.every((p) => /aloe/i.test(p.nickname + p.species)));

  const filter = await request(app).get('/api/plants?sunlight=direct&limit=50');
  assert.ok(filter.body.items.every((p) => p.sunlight === 'direct'));

  const sorted = await request(app).get('/api/plants?sort=potVolumeL&order=desc&limit=50');
  const volumes = sorted.body.items.map((p) => p.potVolumeL);
  assert.deepEqual(volumes, [...volumes].sort((a, b) => b - a));
});

test('GET /api/plants rejects an invalid sort field with 400', async () => {
  const res = await request(app).get('/api/plants?sort=; DROP TABLE');

  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'ValidationError');
  assert.ok(res.body.details.sort);
});

test('GET /api/plants/:id returns 404 JSON for a missing id', async () => {
  const res = await request(app).get('/api/plants/no-such-id');

  assert.equal(res.status, 404);
  assert.equal(res.body.error, 'NotFoundError');
  assert.match(res.headers['content-type'], /application\/json/);
});

test('GET /api/calculate validates the query and returns a result', async () => {
  const ok = await request(app).get(
    '/api/calculate?potVolumeL=5&plantType=herb&temperatureC=28&location=indoor',
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.body.result.waterMl, 1100);
  assert.equal(ok.body.result.intervalDays, 4.5);

  const bad = await request(app).get('/api/calculate?potVolumeL=&plantType=cactus');
  assert.equal(bad.status, 400);
  assert.ok(bad.body.details.potVolumeL);
  assert.ok(bad.body.details.plantType);
});

test('the validator reports every broken field at once', async () => {
  const res = await request(app)
    .post('/plants')
    .type('form')
    .send({ nickname: 'X', species: '', location: 'mars', potVolumeL: '-3', sunlight: 'glow' });

  assert.equal(res.status, 400);
  const body = res.text;
  assert.match(body, /Nickname must be at least 2 characters/);
  assert.match(body, /Species is required/);
  assert.match(body, /Location must be one of/);
  assert.match(body, /Pot volume must be at least/);
  assert.match(body, /Sunlight must be one of/);
});

test('creating, reading and deleting a plant works end to end', async () => {
  const created = await request(app).post('/plants').type('form').send({
    nickname: 'SupertestPlant',
    species: 'Testus unitus',
    location: 'indoor',
    potVolumeL: '4.5',
    lastWateredAt: '2026-12-14',
    sunlight: 'medium',
  });

  assert.equal(created.status, 303);
  assert.match(created.headers.location, /^\/plants\/[0-9a-f-]+\?msg=created$/);

  const id = created.headers.location.split('/')[2].split('?')[0];

  const read = await request(app).get(`/api/plants/${id}`);
  assert.equal(read.status, 200);
  assert.equal(read.body.nickname, 'SupertestPlant');
  assert.equal(read.body.potVolumeL, 4.5, 'the number must be stored as a number');

  const removed = await request(app).post(`/plants/${id}/delete`);
  assert.equal(removed.status, 303);

  const gone = await request(app).get(`/api/plants/${id}`);
  assert.equal(gone.status, 404);
});

test('a duplicate nickname is rejected with 409 Conflict', async () => {
  const first = await request(app).post('/plants').type('form').send({
    nickname: 'ConflictPlant',
    species: 'Duplicatus',
    location: 'indoor',
    potVolumeL: '2',
    lastWateredAt: '2026-12-14',
    sunlight: 'low',
  });
  assert.equal(first.status, 303);
  const id = first.headers.location.split('/')[2].split('?')[0];

  const second = await request(app).post('/plants').type('form').send({
    nickname: 'conflictplant',
    species: 'Another',
    location: 'outdoor',
    potVolumeL: '3',
    lastWateredAt: '2026-12-14',
    sunlight: 'bright',
  });

  assert.equal(second.status, 409, 'the uniqueness rule must return 409');
  assert.match(second.text, /already exists/);

  await request(app).post(`/plants/${id}/delete`);
});

test('user input is escaped in the rendered page', async () => {
  const created = await request(app).post('/plants').type('form').send({
    nickname: "<script>alert(1)</script>",
    species: 'Xss probe',
    location: 'indoor',
    potVolumeL: '1',
    lastWateredAt: '2026-12-14',
    sunlight: 'low',
  });
  const id = created.headers.location.split('/')[2].split('?')[0];

  const page = await request(app).get(`/plants/${id}`);

  assert.ok(!page.text.includes('<script>alert(1)</script>'), 'no live script tag');
  assert.ok(page.text.includes('&lt;script&gt;'), 'the value is escaped instead');
  assert.equal(page.text.includes('onsubmit='), false, 'no inline handlers carry user data');

  await request(app).post(`/plants/${id}/delete`);
});

test('unknown routes return 404 as HTML for pages and JSON under /api', async () => {
  const page = await request(app).get('/definitely-not-here');
  assert.equal(page.status, 404);
  assert.match(page.headers['content-type'], /text\/html/);

  const api = await request(app).get('/api/definitely-not-here');
  assert.equal(api.status, 404);
  assert.match(api.headers['content-type'], /application\/json/);
});

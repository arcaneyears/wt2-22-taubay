import { query, withTransaction } from '../lib/db.js';

const SORT_COLUMNS = {
  nickname: 'p.nickname',
  species: 'p.species',
  potVolumeL: 'p.pot_volume_l',
  lastWateredAt: 'p.last_watered_at',
  createdAt: 'p.created_at',
};

const SELECT_PLANT = `
  SELECT p.id,
         p.garden_id      AS "gardenId",
         g.name           AS "gardenName",
         g.city           AS "gardenCity",
         g.latitude,
         g.longitude,
         p.nickname,
         p.species,
         p.location,
         p.pot_volume_l   AS "potVolumeL",
         p.last_watered_at AS "lastWateredAt",
         p.sunlight,
         p.notes,
         p.created_at     AS "createdAt",
         p.updated_at     AS "updatedAt"
  FROM plants p
  JOIN gardens g ON g.id = p.garden_id
`;

export async function findAll({ q, sunlight, location, sort, order, limit, offset }) {
  const where = [];
  const params = [];

  if (q) {
    params.push(`%${q}%`);
    where.push(`(p.nickname ILIKE $${params.length} OR p.species ILIKE $${params.length})`);
  }
  if (sunlight) {
    params.push(sunlight);
    where.push(`p.sunlight = $${params.length}`);
  }
  if (location) {
    params.push(location);
    where.push(`p.location = $${params.length}`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const column = SORT_COLUMNS[sort] ?? SORT_COLUMNS.createdAt;
  const direction = order === 'desc' ? 'DESC' : 'ASC';

  const totalResult = await query(
    `SELECT count(*)::int AS total FROM plants p ${whereSql}`,
    params,
  );

  params.push(limit, offset);
  const rowsResult = await query(
    `${SELECT_PLANT} ${whereSql} ORDER BY ${column} ${direction}
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  return { items: rowsResult.rows, total: totalResult.rows[0].total };
}

export async function findById(id) {
  const { rows } = await query(`${SELECT_PLANT} WHERE p.id = $1`, [id]);
  return rows[0] ?? null;
}

export async function findByIdWithLogs(id) {
  const { rows } = await query(
    `${SELECT_PLANT} WHERE p.id = $1`,
    [id],
  );
  if (rows.length === 0) return null;

  const logs = await query(
    `SELECT l.id,
            l.action,
            l.done_at   AS "doneAt",
            l.water_ml  AS "waterMl",
            l.notes,
            l.caretaker_id AS "caretakerId",
            c.full_name    AS "caretakerName"
     FROM care_logs l
     LEFT JOIN caretakers c ON c.id = l.caretaker_id
     WHERE l.plant_id = $1
     ORDER BY l.done_at DESC`,
    [id],
  );

  return { ...rows[0], careLogs: logs.rows };
}

export async function findByNickname(nickname) {
  const { rows } = await query(
    `${SELECT_PLANT} WHERE lower(p.nickname) = lower($1)`,
    [nickname],
  );
  return rows[0] ?? null;
}

export async function insert(data) {
  const { rows } = await query(
    `INSERT INTO plants (garden_id, nickname, species, location, pot_volume_l, last_watered_at, sunlight, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      data.gardenId,
      data.nickname,
      data.species,
      data.location,
      data.potVolumeL,
      data.lastWateredAt,
      data.sunlight,
      data.notes ?? '',
    ],
  );

  return findById(rows[0].id);
}

export async function update(id, data) {
  const { rows } = await query(
    `UPDATE plants
     SET garden_id = $2, nickname = $3, species = $4, location = $5,
         pot_volume_l = $6, last_watered_at = $7, sunlight = $8, notes = $9,
         updated_at = now()
     WHERE id = $1
     RETURNING id`,
    [
      id,
      data.gardenId,
      data.nickname,
      data.species,
      data.location,
      data.potVolumeL,
      data.lastWateredAt,
      data.sunlight,
      data.notes ?? '',
    ],
  );

  if (rows.length === 0) return null;
  return findById(id);
}

export async function remove(id) {
  const { rowCount } = await query('DELETE FROM plants WHERE id = $1', [id]);
  return rowCount > 0;
}

export async function findLogs(plantId) {
  const { rows } = await query(
    `SELECT l.id,
            l.action,
            l.done_at  AS "doneAt",
            l.water_ml AS "waterMl",
            l.notes,
            c.full_name AS "caretakerName"
     FROM care_logs l
     LEFT JOIN caretakers c ON c.id = l.caretaker_id
     WHERE l.plant_id = $1
     ORDER BY l.done_at DESC`,
    [plantId],
  );
  return rows;
}

/**
 * Two tables, one transaction: the log row and the plant's last_watered_at
 * must both land or neither.
 */
export function logCareAndTouchPlant(plantId, data) {
  return withTransaction(async (client) => {
    const locked = await client.query(
      'SELECT id, last_watered_at FROM plants WHERE id = $1 FOR UPDATE',
      [plantId],
    );

    if (locked.rows.length === 0) return null;

    const inserted = await client.query(
      `INSERT INTO care_logs (plant_id, caretaker_id, action, water_ml, notes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, action, done_at AS "doneAt", water_ml AS "waterMl", notes`,
      [plantId, data.caretakerId ?? null, data.action, data.waterMl ?? null, data.notes ?? ''],
    );

    if (data.action === 'water') {
      await client.query(
        'UPDATE plants SET last_watered_at = CURRENT_DATE, updated_at = now() WHERE id = $1',
        [plantId],
      );
    }

    return inserted.rows[0];
  });
}

export async function careReport({ from, to }) {
  const { rows } = await query(
    `SELECT g.name                                   AS "garden",
            p.nickname                               AS "plant",
            count(l.id)::int                         AS "careEvents",
            count(*) FILTER (WHERE l.action = 'water')::int AS "waterings",
            COALESCE(sum(l.water_ml), 0)::int        AS "totalWaterMl",
            ROUND(AVG(l.water_ml))::int              AS "avgWaterMl",
            max(l.done_at)                           AS "lastCareAt"
     FROM gardens g
     JOIN plants p   ON p.garden_id = g.id
     LEFT JOIN care_logs l ON l.plant_id = p.id
       AND ($1::timestamptz IS NULL OR l.done_at >= $1)
       AND ($2::timestamptz IS NULL OR l.done_at <= $2)
     GROUP BY g.name, p.nickname
     HAVING count(l.id) > 0
     ORDER BY count(l.id) DESC, g.name, p.nickname`,
    [from ?? null, to ?? null],
  );
  return rows;
}

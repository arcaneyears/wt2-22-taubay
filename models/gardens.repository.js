import { query } from '../lib/db.js';

const SELECT_GARDEN = `
  SELECT id,
         name,
         city,
         latitude,
         longitude,
         created_at AS "createdAt"
  FROM gardens
`;

export async function findAll() {
  const { rows } = await query(`${SELECT_GARDEN} ORDER BY name`);
  return rows;
}

export async function findById(id) {
  const { rows } = await query(`${SELECT_GARDEN} WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

export async function remove(id) {
  const { rowCount } = await query('DELETE FROM gardens WHERE id = $1', [id]);
  return rowCount > 0;
}

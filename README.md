# Plant Care and Smart Garden — Variant 22

Yersaiyn Taubay · Student ID 252636
Web Technologies 2 (Back End), WT (B) 1208

Assignment 3 — API and Database Integration with PostgreSQL.

The JSON file from A2 is gone. Data now lives in PostgreSQL across four related
tables, the app talks to the Open-Meteo weather API on the server side, and a
Postman collection covers every endpoint. The A2 pages and the A1 calculator
still work unchanged on top of the new storage.

## Requirements

- Node.js 24.x LTS
- PostgreSQL 16+
- Dependencies: `express` 5, `ejs`, `pg`. Dev only: `supertest`.

## Install and run

```bash
git clone https://github.com/arcaneyears/wt2-22-taubay.git
cd wt2-22-taubay

nvm use
npm install

cp .env.example .env        # then set DATABASE_URL
npm run db:setup            # creates the schema and loads the seed
npm test
npm start
```

Open http://localhost:3000

A database for a clean start:

```bash
docker run -d --name wt2-postgres \
  -e POSTGRES_USER=wt2 -e POSTGRES_PASSWORD=wt2pass -e POSTGRES_DB=plantcare \
  -p 5433:5432 postgres:16-alpine
```

Then `DATABASE_URL=postgres://wt2:wt2pass@localhost:5433/plantcare`.

| Script | Command |
|---|---|
| `npm start` | `node --env-file=.env server.js` |
| `npm run dev` | `node --env-file=.env --watch server.js` |
| `npm test` | `node --env-file=.env --test` |
| `npm run db:setup` | applies `db/schema.sql` then `db/seed.sql` |

## Environment variables

| Variable | Meaning |
|---|---|
| `PORT` | port to listen on, default 3000 |
| `DATABASE_URL` | PostgreSQL connection string |
| `OPEN_METEO_URL` | base URL of the weather API |
| `OPEN_METEO_TIMEOUT_MS` | request timeout, default 5000 |

No password is ever written in code. `.env` is git-ignored; `.env.example` holds
fake values.

---

## ER model

```mermaid
erDiagram
    GARDENS ||--o{ PLANTS : "has"
    PLANTS ||--o{ CARE_LOGS : "receives"
    CARETAKERS ||--o{ CARE_LOGS : "performs"

    GARDENS {
        uuid id PK
        text name UK
        text city
        numeric latitude
        numeric longitude
        timestamptz created_at
    }
    CARETAKERS {
        uuid id PK
        text full_name
        text email UK
        timestamptz created_at
    }
    PLANTS {
        uuid id PK
        uuid garden_id FK
        text nickname UK
        text species
        text location
        numeric pot_volume_l
        date last_watered_at
        text sunlight
        text notes
        timestamptz created_at
        timestamptz updated_at
    }
    CARE_LOGS {
        uuid id PK
        uuid plant_id FK
        uuid caretaker_id FK
        text action
        timestamptz done_at
        integer water_ml
        text notes
    }
```

**Relationships**

| Relationship | Cardinality | How |
|---|---|---|
| gardens → plants | **1:N** | `plants.garden_id` |
| plants ↔ caretakers | **M:N** | `care_logs` is the link table: one plant is cared for by many people, one person cares for many plants |
| plants → care_logs | 1:N | a plant has a history of care events |

`care_logs` is both the link table for the M:N relationship and an entity of its
own, because a care event carries its own data: what was done, when, and how
much water.

### ON DELETE choices

| Foreign key | Rule | Why |
|---|---|---|
| `plants.garden_id` → gardens | **RESTRICT** | Deleting a garden that still holds plants is almost always a mistake. The database refuses and the API answers 409, so the user has to move or delete the plants first. |
| `care_logs.plant_id` → plants | **CASCADE** | A care history has no meaning without its plant. Deleting the plant should take its logs with it, otherwise they are orphans nobody can reach. |
| `care_logs.caretaker_id` → caretakers | **SET NULL** | A person may leave, but the care history is still a fact about the plant. The log stays, the name becomes unknown. The column is nullable for exactly this reason. |

### Constraints

**CHECK**

| Constraint | Rule |
|---|---|
| `plants_pot_volume_positive` | `pot_volume_l > 0 AND <= 200` |
| `plants_location_allowed` | `location IN ('indoor','outdoor')` |
| `plants_sunlight_allowed` | `sunlight IN ('low','medium','bright','direct')` |
| `plants_watered_not_in_future` | `last_watered_at <= CURRENT_DATE` |
| `care_logs_action_allowed` | `action IN ('water','fertilize','repot')` |
| `care_logs_water_needs_amount` | a watering must carry `water_ml` |
| `care_logs_water_ml_sign` | `water_ml >= 0` |
| `gardens_latitude_range` | `latitude BETWEEN -90 AND 90` |

**UNIQUE**: `gardens.name`, `caretakers.email`, `plants.nickname`.

**Indexes**: every foreign key (`plants.garden_id`, `care_logs.plant_id`,
`care_logs.caretaker_id`), plus `lower(nickname)` and `lower(species)` for the
case-insensitive search and `care_logs.done_at` for the report's date range.

These rules hold even if the application has a bug: inserting a negative pot
volume straight through `psql` is rejected by the database itself.

---

## Data layer

`pg` with parameterized queries, not an ORM. The assignment is about SQL, and
writing the JOIN and the GROUP BY by hand is the point; an ORM would hide
exactly the part being graded. The pool is created once in `lib/db.js` and
closed on `SIGINT` / `SIGTERM`.

Every user value goes in as a parameter:

```js
WHERE (p.nickname ILIKE $1 OR p.species ILIKE $1)
```

Sort columns cannot be parameters — `ORDER BY $1` sorts by a constant string,
not by a column. So the column comes from a whitelist map instead:

```js
const SORT_COLUMNS = { nickname: 'p.nickname', potVolumeL: 'p.pot_volume_l', ... };
const column = SORT_COLUMNS[sort] ?? SORT_COLUMNS.createdAt;
```

Anything not in the map never reaches SQL.

### Database errors mapped to HTTP

| PostgreSQL | Meaning | HTTP |
|---|---|---|
| `23505` | unique violation | 409 |
| `23503` | foreign key violation | 409 |
| `23514` | check violation | 400 |
| `22P02` | invalid input syntax (bad uuid) | 400 |
| `22007` | bad date format | 400 |
| `22003` | numeric out of range | 400 |

The raw driver message is logged on the server and never sent to the client.

---

## Endpoints

| Method | Path | Success | Errors |
|---|---|---|---|
| `GET` | `/api/plants` | 200 `{ data, meta: { page, limit, total } }` | 400 |
| `GET` | `/api/plants/:id` | 200, plant with its care logs | 400, 404 |
| `GET` | `/api/plants/:id?include=external` | 200, plus live weather and watering advice | 400, 404, 502, 504 |
| `POST` | `/api/plants` | 201 + `Location` | 400, 409 |
| `PUT` | `/api/plants/:id` | 200 | 400, 404, 409 |
| `DELETE` | `/api/plants/:id` | 204 | 404 |
| `GET` | `/api/plants/:id/care-logs` | 200 | 400, 404 |
| `POST` | `/api/plants/:id/care-logs` | 201 | 400, 404 |
| `GET` | `/api/reports/care-summary` | 200, aggregated rows | 400 |
| `GET` | `/api/external/weather` | 200, cleaned weather | 400, 404, 502, 504 |
| `GET` | `/api/gardens` | 200 | — |
| `DELETE` | `/api/gardens/:id` | 204 | 404, 409 if plants reference it |
| `GET` | `/api/calculate` | 200, A1 calculator | 400 |

Query parameters on the list: `q`, `sunlight`, `location`, `sort`, `order`,
`page`, `limit` (max 50). Anything outside the allowed values is 400.

The A2 pages (`/`, `/plants`, `/plants/new`, `/plants/:id`, `/calculator`,
`/about`) run on the same services and the same database.

---

## Transaction

**Logging a watering touches two tables.** `models/plants.repository.js`,
`logCareAndTouchPlant`:

1. `SELECT … FOR UPDATE` locks the plant row, so two concurrent waterings cannot
   interleave.
2. `INSERT` into `care_logs`.
3. `UPDATE plants SET last_watered_at = CURRENT_DATE`.

All three run on one client inside `BEGIN` / `COMMIT`. If step 3 fails, the
`catch` issues `ROLLBACK` and the inserted log disappears — the plant is never
left with a log saying it was watered while its `last_watered_at` says
otherwise.

Verified: inserting a log and then deliberately breaking the `UPDATE` with a
check violation leaves the log count unchanged.

## Report

`GET /api/reports/care-summary?from=&to=` — care activity per plant.

```sql
SELECT g.name                                           AS "garden",
       p.nickname                                       AS "plant",
       count(l.id)::int                                 AS "careEvents",
       count(*) FILTER (WHERE l.action = 'water')::int  AS "waterings",
       COALESCE(sum(l.water_ml), 0)::int                AS "totalWaterMl",
       ROUND(AVG(l.water_ml))::int                      AS "avgWaterMl",
       max(l.done_at)                                   AS "lastCareAt"
FROM gardens g
JOIN plants p         ON p.garden_id = g.id
LEFT JOIN care_logs l ON l.plant_id = p.id
  AND ($1::timestamptz IS NULL OR l.done_at >= $1)
  AND ($2::timestamptz IS NULL OR l.done_at <= $2)
GROUP BY g.name, p.nickname
HAVING count(l.id) > 0
ORDER BY count(l.id) DESC, g.name, p.nickname;
```

`JOIN` on gardens because a plant always belongs to one. `LEFT JOIN` on
care_logs because a plant may have none, and an inner join would silently drop
it. The date range sits in the `ON` clause, not in `WHERE`: in `WHERE` it would
turn the left join back into an inner one.

---

## External API — Open-Meteo

`services/open-meteo.client.js`. No key needed.

- **Timeout** — `AbortSignal.timeout(5000)`.
- **Status mapping** — bad coordinates 400 before any call; unreachable host or
  non-OK answer or invalid JSON 502; timeout 504. An unknown garden id is 404.
- **Cleaned payload** — 8 fields out of the dozens Open-Meteo returns.
- **Computed on our server** — `rainExpected` (precipitation ≥ 1 mm) and
  `heatSteps` (full 5 °C steps above 20 °C), neither of which the API sends.
- **Cache** — a `Map` keyed by rounded coordinates, 10 minutes. The second call
  returns in about 1 ms instead of ~550 ms and never reaches the API.

**Enrichment on read.** `GET /api/plants/:id?include=external` takes the
garden's coordinates, fetches the weather, and feeds the temperature and the
rain flag into the unchanged A1 calculator:

```json
{
  "nickname": "Monty",
  "weather": { "temperatureC": -9.8, "rainExpected": false },
  "wateringAdvice": { "waterMl": 1800, "intervalDays": 7, "category": "moderate" }
}
```

The browser never calls Open-Meteo. The base URL lives in `.env`.

---

## Postman

`postman/variant22.postman_collection.json` and
`postman/variant22.postman_environment.json`.

17 requests, 40 assertions. Request 01 stores `gardenId` in a collection
variable and request 02 stores `plantId`; everything after reuses them.

Negative tests: 400 validation · 400 malformed uuid · 404 missing plant ·
409 duplicate nickname · 409 delete a referenced garden · 400 unknown sort
column · 502/504 upstream failure.

Run from the command line:

```bash
npx newman run postman/variant22.postman_collection.json \
  --env-var baseUrl=http://localhost:3000
```

Request 16 needs `OPEN_METEO_URL` pointed at an unreachable host to produce 502.

---

## Tests

```bash
npm test
```

39 tests: the A1 calculator suite unchanged, the A1 validation suite, and
Supertest tests for the JSON API, the sort whitelist, the transaction, the
report, the external client and the A2 pages. Tests clean up their own rows.

## Screenshots

| Plants list | Plant with care history |
|---|---|
| ![List](docs/screenshots/01-list.png) | ![Detail](docs/screenshots/02-detail.png) |

| New plant form | Validation errors |
|---|---|
| ![Form](docs/screenshots/03-form.png) | ![400](docs/screenshots/04-validation.png) |

---

## Decisions

The variant card names three tables; I added `caretakers` so that `care_logs`
becomes a real M:N link between plants and people, which the assignment
requires and which the domain wants anyway — a shared garden has several people
watering the same plants. `pg` with hand-written SQL rather than an ORM, because
the JOIN, the GROUP BY and the transaction are what is being graded and an ORM
would hide them. The three `ON DELETE` rules are deliberately different so each
one can be justified: RESTRICT protects a garden, CASCADE cleans up logs,
SET NULL keeps history when a person leaves. Sorting uses a whitelist map rather
than a parameter, because identifiers cannot be parameterized. The weather cache
is in memory rather than in a table, since 10-minute weather does not need to
survive a restart.

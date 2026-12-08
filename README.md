# Watering Need Calculator — Variant 22 (Plant Care and Smart Garden)

**Yersaiyn Taubay · Student ID 252636**
Web Technologies 2 (Back End), WT (B) 1208 — Assignment 1

A plain Node.js web service that calculates how much water a potted plant needs
and how often. Built with the built-in `http` module only: **no Express, no
body-parser, no runtime dependencies at all.**

---

## Requirements

- **Node.js 24.x LTS** (uses `node --test` and `node --watch`)
- No database and no npm packages — `dependencies` is empty by design (R1.2)

The repo contains an `.nvmrc`, so `nvm use` picks the right version.

## Install and run

```bash
git clone <repository-url>
cd wt2-22-taubay

nvm use              # selects Node 24 from .nvmrc
npm install          # installs nothing; creates package-lock.json
npm test             # 24 tests
npm start            # http://localhost:3000
```

| Script | Command | Purpose |
|---|---|---|
| `npm start` | `node server.js` | Run the server |
| `npm run dev` | `node --watch server.js` | Restart on file changes |
| `npm test` | `node --test` | Run the test suite |

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | Port to listen on |

`PORT` is read from the environment rather than hard-coded because a host such
as Render assigns the port at runtime. See `.env.example`.

---

## The calculation

```
water (L)   = potVolumeL × typeFactor × heatFactor
heatFactor  = 1 + 0.10 × floor((temperatureC − 20) / 5)      (never below 1)
interval(d) = baseIntervalDays[plantType] / heatFactor
```

| Plant type | Litres per litre of pot | Base interval |
|---|---|---|
| succulent | 0.05 | 14 days |
| tropical | 0.15 | 7 days |
| herb | 0.20 | 5 days |

An **outdoor** plant with rain expected is skipped entirely (0 mL, 0 days).
Rain is ignored for indoor plants.

### Result categories

| Category | Condition | Shown as |
|---|---|---|
| `skip` | outdoor and rain expected | Skip watering — rain expected |
| `low` | interval ≥ 10 days | Low need — water rarely |
| `moderate` | 4 ≤ interval < 10 days | Moderate need |
| `high` | interval < 4 days | High need — water often |

Each category has its own colour **and** its own text label, so the result is
readable without relying on colour.

---

## Endpoints

| Method | Path | Input | Success | Errors |
|---|---|---|---|---|
| `GET` | `/` | — | `200` `text/html` — the form | — |
| `GET` | `/style.css` | — | `200` `text/css` | — |
| `POST` | `/calculate` | form body (`application/x-www-form-urlencoded`) | `200` HTML result page | `400` HTML form with errors and the entered values kept · `413` if the body exceeds 10 KB |
| `GET` | `/api/calculate` | same fields in the query string | `200` `application/json` | `400` `{ "error": "ValidationError", "details": { … } }` |
| `GET` | `/api/history` | `?limit=` (1–100, default 20) | `200` JSON array, newest first | `400` for an invalid limit |
| `GET` | `/api/history.csv` | — | `200` `text/csv` as a download *(bonus)* | — |
| `DELETE` | `/api/history` | — | `204`, empty body | — |
| `GET` | `/about` | — | `200` HTML — name, ID, variant, domain | — |
| any | unknown path | — | — | `404` HTML, or JSON under `/api/` |
| wrong method | known path | — | — | `405` with an `Allow` header |

### Example

```bash
curl "http://localhost:3000/api/calculate?potVolumeL=5&plantType=herb&temperatureC=28&location=indoor"
```

```json
{
  "input": {
    "potVolumeL": 5, "plantType": "herb", "temperatureC": 28,
    "location": "indoor", "rainExpected": false
  },
  "result": {
    "waterMl": 1100, "intervalDays": 4.5, "heatFactor": 1.1,
    "heatSteps": 1, "skipped": false, "category": "moderate"
  },
  "calculatedAt": "2026-12-08T09:26:08.400Z"
}
```

---

## Project structure

```
server.js                  creates the server, routes requests, logs them
lib/calculator.js          pure function: input object → result object
lib/validate.js            validation → { ok, values, errors }
lib/storage.js             data/history.json via fs/promises + a write queue
lib/http-utils.js          sendHtml, sendJson, readBody, parseQuery, escapeHtml
lib/views.js               HTML rendering (addition to R2 — see Decisions)
public/index.html          form page, used as a template
public/style.css           styles
tests/calculator.test.js   14 tests
tests/validate.test.js     10 tests
data/history.json          created by the server if it does not exist
```

---

## Screenshots

| Form (desktop) | Form (360 px) |
|---|---|
| ![Form](docs/screenshots/01-form-desktop.png) | ![Mobile form](docs/screenshots/02-form-mobile.png) |

| Result page | Validation errors (400) |
|---|---|
| ![Result](docs/screenshots/05-result.png) | ![400](docs/screenshots/06-validation-400.png) |

| About | 404 |
|---|---|
| ![About](docs/screenshots/03-about.png) | ![404](docs/screenshots/04-404.png) |

---

## Decisions

**The variant card specifies the water formula but not the watering interval,
so I chose base intervals of 14/7/5 days (succulent/tropical/herb) and divided
them by the same heat factor that multiplies the volume** — hotter air means
both more water per watering and a shorter gap between waterings, so one factor
drives both. The card also gives no result categories even though the grading
requires them, so I derived four from the interval (`skip`/`low`/`moderate`/
`high`), each with a colour *and* a text label.

**"Rain is expected" is a form field rather than a weather lookup**, because A1
allows no runtime dependencies and no external calls; Open-Meteo arrives in A3
and will replace this input without changing `calculator.js`.

**`lib/views.js` is an addition to the module list in R2.** Keeping the HTML in
`server.js` would have buried the routing under a few hundred lines of template
strings, so `server.js` stays about dispatch and `views.js` owns rendering.
`public/index.html` is the single source of the form markup — it carries
`{{placeholder}}` tokens that `views.js` fills in — which is why the empty form
and the 400 "keep what you typed" form cannot drift apart. The min/max
attributes are injected from the `LIMITS` object that `validate.js` enforces,
so the client and server limits are literally the same numbers.

**Writes go through a promise queue in `storage.js`** because two overlapping
requests would otherwise both read the same array, both append, and the second
write would silently discard the first. Verified with 30 concurrent requests →
30 stored entries. Each write also goes to a temp file and is then `rename`d
over the target, so a crash mid-write cannot leave a half-written JSON file.

---

## Notes on error handling

- Validation failures return **400**, never 200 — a 200 would tell caches and
  API clients that the request succeeded.
- A corrupted `history.json` is logged on the server and answered with a
  generic **500**; the stack trace is never sent to the client, since it leaks
  file paths and versions.
- An oversized body is rejected **while it is still arriving** (the byte count
  is checked per chunk), not after it has been buffered in full.
- The request stream is `pause()`d rather than destroyed on a 413, so the
  socket survives long enough to carry the response.

# Watering Need Calculator — Variant 22 (Plant Care and Smart Garden)

Yersaiyn Taubay · Student ID 252636
Web Technologies 2 (Back End), WT (B) 1208 — Assignment 1

Calculates how much water a potted plant needs and how often, from the pot
volume, plant type, air temperature and location. Built with the Node.js
`http` module only — no Express, no body parser, no runtime dependencies.

## Requirements

- Node.js 24.x LTS (`.nvmrc` included)

## Install and run

```bash
git clone https://github.com/arcaneyears/wt2-22-taubay.git
cd wt2-22-taubay

nvm use
npm install
npm test
npm start
```

Then open http://localhost:3000

| Script | Command |
|---|---|
| `npm start` | `node server.js` |
| `npm run dev` | `node --watch server.js` |
| `npm test` | `node --test` |

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | Port to listen on |

See `.env.example`.

## Formula

```
water (L)   = potVolumeL × typeFactor × heatFactor
heatFactor  = 1 + 0.10 × floor((temperatureC − 20) / 5)
interval(d) = baseIntervalDays / heatFactor
```

| Plant type | Litres per litre of pot | Base interval |
|---|---|---|
| succulent | 0.05 | 14 days |
| tropical | 0.15 | 7 days |
| herb | 0.20 | 5 days |

An outdoor plant with rain expected is skipped (0 mL, 0 days). Rain is ignored
for indoor plants.

| Category | Condition |
|---|---|
| `skip` | outdoor and rain expected |
| `low` | interval ≥ 10 days |
| `moderate` | 4 ≤ interval < 10 days |
| `high` | interval < 4 days |

## Endpoints

| Method | Path | Input | Success | Errors |
|---|---|---|---|---|
| `GET` | `/` | — | `200` `text/html` | — |
| `GET` | `/style.css` | — | `200` `text/css` | — |
| `POST` | `/calculate` | form body | `200` HTML result | `400` HTML with errors and the entered values · `413` over 10 KB |
| `GET` | `/api/calculate` | query string | `200` JSON | `400` `{ "error": "ValidationError", "details": {…} }` |
| `GET` | `/api/history` | `?limit=` 1–100, default 20 | `200` JSON, newest first | `400` invalid limit |
| `GET` | `/api/history.csv` | — | `200` `text/csv` download | — |
| `DELETE` | `/api/history` | — | `204` | — |
| `GET` | `/about` | — | `200` HTML | — |
| any | unknown path | — | — | `404` HTML, JSON under `/api/` |
| wrong method | known path | — | — | `405` with `Allow` |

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

## Structure

```
server.js                  server, routing, logging
lib/calculator.js          pure function: input → result
lib/validate.js            validation → { ok, values, errors }
lib/storage.js             data/history.json via fs/promises
lib/http-utils.js          response helpers, body reading, query parsing
lib/views.js               HTML rendering
public/index.html          form page
public/style.css           styles
tests/                     24 tests
data/history.json          created by the server if missing
```

## Screenshots

| Form (desktop) | Form (360 px) |
|---|---|
| ![Form](docs/screenshots/01-form-desktop.png) | ![Mobile](docs/screenshots/02-form-mobile.png) |

| Result | Validation errors (400) |
|---|---|
| ![Result](docs/screenshots/05-result.png) | ![400](docs/screenshots/06-validation-400.png) |

| About | 404 |
|---|---|
| ![About](docs/screenshots/03-about.png) | ![404](docs/screenshots/04-404.png) |

## Decisions

The variant card gives the water formula but not the watering interval, so I
picked base intervals of 14/7/5 days and divided them by the same heat factor
that multiplies the volume — hotter air means more water and a shorter gap, so
one factor drives both. It also defines no result categories, so I derived four
from the interval and gave each a colour and a text label, which keeps the
result readable without colour. Rain is a form field rather than a weather
lookup because A1 allows no dependencies; Open-Meteo replaces it in A3 without
touching `calculator.js`. `lib/views.js` is an extra module beyond R2 so that
`server.js` stays about routing, and `public/index.html` holds the only copy of
the form markup with `{{placeholder}}` tokens, so the empty form and the 400
form cannot drift apart. Writes go through a promise queue because two
overlapping requests would otherwise read the same array and the second write
would discard the first.

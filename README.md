# Plant Care and Smart Garden — Variant 22

Yersaiyn Taubay · Student ID 252636
Web Technologies 2 (Back End), WT (B) 1208

Assignment 2 — Web Application Architecture with Express.

An Express 5 application with server-rendered EJS pages for managing plants:
create, read, update and delete, plus search, filter, sort and pagination.
The watering calculator from Assignment 1 is still here as its own route, and
`lib/calculator.js` is unchanged — its tests still pass.

Data lives in `data/plants.json`. Only `models/plants.repository.js` touches it,
so A3 replaces that one file with PostgreSQL and nothing above it changes.

## Requirements

- Node.js 24.x LTS (`.nvmrc` included)
- Dependencies: `express` 5, `ejs`. Dev only: `supertest`.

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
| `PLANTS_FILE` | `data/plants.json` | Data file. Tests point it at a temp copy so they never touch the seed data. |

## Pages

| Method | Path | Purpose | Success | Errors |
|---|---|---|---|---|
| `GET` | `/` | Home | 200 | — |
| `GET` | `/plants` | List with search, filter, sort, pagination | 200 | 400 on invalid query |
| `GET` | `/plants/new` | Empty form | 200 | — |
| `POST` | `/plants` | Create | 303 → `/plants/:id?msg=created` | 400 form redisplayed, 409 duplicate |
| `GET` | `/plants/:id` | Details | 200 | 404 |
| `GET` | `/plants/:id/edit` | Filled form | 200 | 404 |
| `POST` | `/plants/:id` | Update | 303 → `/plants/:id?msg=updated` | 400, 404, 409 |
| `POST` | `/plants/:id/delete` | Delete after confirm | 303 → `/plants?msg=deleted` | 404 |
| `GET` | `/calculator` | A1 calculator as an Express route | 200 | 400 |
| `GET` | `/about` | Name, ID, variant, domain | 200 | — |

HTML forms only support GET and POST, which is why update and delete are POST
routes rather than PUT and DELETE.

## JSON endpoints (read-only)

| Method | Path | Success | Errors |
|---|---|---|---|
| `GET` | `/api/plants` | 200, same `q`, `sunlight`, `sort`, `order`, `page`, `limit` as the list page | 400 |
| `GET` | `/api/plants/:id` | 200 | 404 `{ "error": "NotFoundError", "message": "…" }` |
| `GET` | `/api/calculate` | 200, calculator result | 400 |

The controller and service are shared with the pages. Only the last line
differs: `res.render` for a page, `res.json` for the API.

### Query parameters on the list

| Parameter | Values |
|---|---|
| `q` | free text, matches `nickname` and `species`, case-insensitive |
| `sunlight` | `low`, `medium`, `bright`, `direct` |
| `location` | `indoor`, `outdoor` |
| `sort` | `nickname`, `species`, `potVolumeL`, `lastWateredAt`, `createdAt` |
| `order` | `asc`, `desc` |
| `page`, `limit` | whole numbers; `limit` max 50 |

Anything else returns 400 instead of being silently ignored.

## Structure

```
app.js                          builds and exports the app
server.js                       imports the app and calls listen()
routes/
  pages.routes.js               /  and /about
  plants.routes.js              /plants
  api.routes.js                 /api
  calculator.routes.js          /calculator
controllers/
  plants.controller.js          req/res, no fs
  calculator.controller.js
services/
  plants.service.js             business rules, no req/res
models/
  plants.repository.js          the only file that touches fs
middlewares/
  logger.js                     method, URL, status, duration on 'finish'
  validate.js                   validate(schema) factory
  load-item.js                  loads :id into req.item or 404s
  not-found.js                  unknown URLs
  error-handler.js              four parameters, HTML or JSON
views/
  partials/header.ejs, footer.ejs
  plants/list.ejs, show.ejs, form.ejs
  home.ejs, about.ejs, calculator.ejs, error.ejs
public/                         style.css, confirm-delete.js
lib/
  calculator.js                 from A1, unchanged
  validate.js                   from A1, used by the calculator route
  errors.js                     ValidationError, NotFoundError, ConflictError
  schemas.js                    the schemas passed to validate()
data/plants.json                10 seed records
tests/                          34 tests
```

### Layer rules

| Layer | Uses | Never uses |
|---|---|---|
| Route | Router, middleware, controllers | business logic, fs |
| Controller | req, res, services | fs, paths |
| Service | repository, domain rules | req, res |
| Repository | fs/promises | req, res, validation |

Services do not mention HTTP status codes. They throw `ConflictError` or
`NotFoundError` from `lib/errors.js`, and the error handler is the single place
that turns an error into a status code.

## Middleware order

`app.js` registers middleware in this order, and the order matters:

```
express.urlencoded + express.static    parse the body before anyone reads it
logger                                 wraps everything after it
routers                                /, /plants, /calculator, /api
notFound                               only reached when no route matched
errorHandler                           four parameters, must come last
```

The error handler is last because Express only treats a function as an error
handler when it has four parameters, and it only reaches it by `next(err)` from
something registered earlier. Registered before the routes, it would never see
their errors.

Express 5 forwards rejected promises from async handlers to the error handler
by itself, so handlers here have no `try/catch` that exists only to call
`next(err)`.

## Business rule

**A nickname must be unique, case-insensitively.** Creating or updating a plant
with a name another plant already uses is rejected with **409 Conflict**, and
the form is redisplayed with the message and the values kept. Implemented in
`services/plants.service.js` (`assertNicknameIsFree`), not in the schema, because
it needs to read other records — that is a domain rule, not field validation.
On update, the plant's own id is excluded so saving a plant without renaming it
does not conflict with itself.

A second rule rejects a `lastWateredAt` in the future with 400.

## Validation

`validate(schema)` is a middleware factory used by both create and update, so
the two routes cannot drift apart. The schema is a plain object:

```js
nickname:      { type: 'string', required: true, min: 2, max: 60 },
potVolumeL:    { type: 'number', required: true, min: 0.01, max: 200 },
lastWateredAt: { type: 'date',   required: true, min: '2000-01-01' },
sunlight:      { type: 'enum',   required: true, values: SUNLIGHT_LEVELS },
```

Supported types: `string`, `number`, `integer`, `date`, `enum`, with `required`,
`min`, `max` and `default`. Every broken field is collected and passed to
`next(new ValidationError(fields))` in one go, so the user sees all problems at
once instead of one per submit.

The client-side `required`, `min`, `max` and `minlength` attributes mirror the
same numbers, but the server validates again — a request from Postman never runs
them.

## Escaping

All user data is printed with `<%= %>`, which escapes. `<%- %>` appears only for
including partials.

To prove it, create a plant whose nickname is `<script>alert(1)</script>`: the
detail page shows the text, no alert fires, and the page source contains
`&lt;script&gt;` rather than a live tag. There is a test for this in
`tests/api.test.js`.

Delete confirmation uses a `data-confirm` attribute read by
`public/confirm-delete.js`, not an inline `onsubmit`. An inline handler would be
unsafe even with escaping: the browser decodes HTML entities in an attribute
*before* the JS parser sees it, so a nickname like `Evil');alert(9);('` would
break out of the string and run. The `data-` attribute keeps the nickname as
data.

## Screenshots

| Home | Plants list |
|---|---|
| ![Home](docs/screenshots/01-home.png) | ![List](docs/screenshots/02-list.png) |

| Filtered and sorted | Mobile (380 px) |
|---|---|
| ![Filtered](docs/screenshots/03-list-filtered.png) | ![Mobile](docs/screenshots/04-list-mobile.png) |

| Details | New plant form |
|---|---|
| ![Detail](docs/screenshots/05-detail.png) | ![Form](docs/screenshots/06-form-new.png) |

| Validation errors (400) | Duplicate nickname (409) |
|---|---|
| ![400](docs/screenshots/10-validation-400.png) | ![409](docs/screenshots/11-conflict-409.png) |

| Calculator | About | 404 |
|---|---|---|
| ![Calculator](docs/screenshots/07-calculator.png) | ![About](docs/screenshots/08-about.png) | ![404](docs/screenshots/09-404.png) |

## Tests

```bash
npm test
```

34 tests: the A1 calculator suite unchanged, the A1 validation suite, and 10
Supertest tests covering the JSON endpoints, the validator, the uniqueness rule,
the 303 redirects and the escaping.

Tests copy the seed file to a temp path and point `PLANTS_FILE` at it, so a
failing test cannot leave junk in `data/plants.json`.

## Decisions

The variant card lists the Plant fields but not the `sunlight` values, so I
chose `low`, `medium`, `bright`, `direct` and added an optional `notes` field.
`lib/calculator.js` was copied from A1 without a single edit to prove the layers
hold — the calculator route wraps it, it does not reimplement it. Services throw
semantic errors rather than setting status codes, which keeps HTTP out of the
business layer and gives the error handler one job. The repository goes through
a promise queue and writes to a temp file before renaming, the same approach as
A1, because two concurrent requests would otherwise read the same array and the
second write would discard the first. Pagination defaults to 6 per page so the
seed data shows two pages without extra setup.

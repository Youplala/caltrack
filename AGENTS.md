# Agent guidance — CalTrack / Soma

## Purpose and evidence

Treat CalTrack/Soma as the user's private health PWA on Alfred. The checked-in
app calls itself CalTrack; the Soma name and Alfred hosting context come from
the user, not deployment configuration in this repository. It tracks calories,
macros, meals, settings, reusable dishes, weight, and steps. Preserve the French,
mobile-first interface and existing data semantics.

Ground changes in `server.py` and `index.html`. `README.md` is introductory and
partly stale: its plural meal routes, profile PUT, and database setup description
do not match the implementation. Do not infer live infrastructure from it.

## Architecture

- `index.html` contains the UI, CSS, vanilla JavaScript, embedded manifest, and
  inline service-worker registration attempt. There is no frontend build system
  or package manifest. Registration errors are swallowed; offline/installable
  behavior must be tested, not assumed.
- Browser settings use `ct_settings`; daily meals use `ct_YYYY-MM-DD` in
  localStorage. Manual food edits and settings changes are local writes.
  `syncFromAPI()` imports server profile, today, and up to 60 history entries;
  `syncDay()` overwrites local meals only when the API supplies recognized,
  nonempty data. This is not complete bidirectional synchronization: stale local
  entries can remain, and server refresh can replace local edits.
- Dish operations use same-origin `/api/...` requests. `server.py` uses Python's
  standard-library `HTTPServer`, `SimpleHTTPRequestHandler`, and `sqlite3`.
  It serves the repository directory and binds `0.0.0.0:8888` when run directly.
- `DB_PATH` is `calories.db` beside `server.py`; photos are stored in `photos/`.
  Connections enable foreign keys. SQL expects `profile` (id 1), `meals`,
  `food_items`, `weight_log`, `steps_log`, `dishes`, and a `daily_totals` view.
  There is no checked-in schema, initializer, or migration runner. SQLite may
  create an empty file on connection; this does not create a usable schema.
- GET routes include `/api/profile`, `/api/today`, `/api/day?date=...`,
  `/api/history?days=...`, `/api/weight`, `/api/dishes`, `/api/dish?id=...`, and
  `/api/dish/photo/<filename>`. `/` serves `index.html`.
- POST routes include `/api/meal`, `/api/meal/item`, `/api/weight`,
  `/api/profile`, `/api/steps`, `/api/health`, `/api/dish`, `/api/dish/photo`,
  and `/api/meal/from-dish`. DELETE uses `/api/meal`, `/api/meal/item`, or
  `/api/dish`, with query parameter `id`. `/api/health` writes health data for
  iOS Shortcuts; it is not a readiness probe.

## Privacy and database safety

- Never read secrets or private health records. Do not open databases, database
  sidecars, exports, backups, photos, existing browser storage, or screenshots
  that may contain records. Do not inspect credential files or dump environment
  variables. Inspect source and safe configuration only.
- Use invented fixtures and a fresh browser profile for validation. Do not send
  health data to external tools, telemetry, logs, issues, or generated artifacts.
  Browser localStorage, caches, downloads, and images are sensitive too.
- Never start this checkout against live data to test a change. For API tests,
  use an isolated temporary copy and an explicitly synthetic SQLite fixture;
  verify its path before connecting. The server has no environment-variable or
  command-line database override. Do not assume one exists.
- Do not delete, reset, replace, seed, migrate, or repair the live database as
  routine development. A database change needs explicit scope, a reviewed schema
  change, and an operator-approved backup/restore plan. Have the authorized
  operator make and verify a SQLite-consistent backup without exposing records;
  blindly copying a database during writes is not a backup strategy.
- Preserve parameterized SQL, foreign-key integrity, transactions, meal/item
  relationships, and the derived `daily_totals` view. Validate schema assumptions
  with synthetic fixtures; missing checked-in DDL is a limitation, not permission
  to inspect production data or invent a production migration.
- `.gitignore` excludes `calories.db`, `photos/`, Python bytecode, and
  `__pycache__/`; it does not cover every backup, export, or SQLite sidecar.
  Inspect proposed file names and diffs before any authorized staging.

## Deployment and service boundaries

Alfred is the deployment context, but this checkout contains no service unit,
proxy configuration, container setup, deployment script, or CI workflow. The
live service name, installation path, authentication boundary, TLS termination,
and restart procedure are unverified. Do not invent `systemctl`, SSH, proxy, or
deployment commands. Repository edits do not authorize restarting Alfred's
service, changing other services, exposing ports, or publishing the app.

The Python handler has no application authentication and sends wildcard CORS
headers. Static fallback serves files from the repository directory, potentially
including a database or other sensitive files. Photo responses advertise public
caching. Treat port 8888 as a private backend; do not expose it publicly or assume
an external access-control layer exists. Deployment work must establish the
actual access boundary and prevent sensitive static-file access and caching.

Frontend requests are absolute `/api/...` paths. Any hosting under `/calories/`
must preserve the API routing separately; the backend has no explicit
`/calories/index.html` route despite the README. Coordinate routing changes with
the verified service configuration and preserve iOS Shortcut contracts.

## Verified commands and tests

Run from the repository root. These syntax checks were executed successfully
when this file was created; they do not run the server, read records, or write
bytecode. Node is only a JavaScript syntax-check tool here, not an app dependency.

```bash
python3 - <<'PY'
import ast
from pathlib import Path
ast.parse(Path('server.py').read_text(), filename='server.py')
print('Python syntax: PASS')
PY

python3 - <<'PY' | node --check
from pathlib import Path
import re
html = Path('index.html').read_text()
print('\n'.join(re.findall(r'<script\b[^>]*>(.*?)</script>', html, re.S)))
PY

git diff --check
git status --short
```

`python3 server.py` is the source-verified startup command, with the UI at
`http://localhost:8888/index.html`; it was deliberately not run for this
documentation task. Run it only in an isolated environment with synthetic data
and safe network exposure. It binds all interfaces, and API operations require
an existing schema. There is no verified install, build, migration, or automated
test-suite command in this checkout.

For behavior changes, test affected routes against synthetic data and check
status codes, persistence, totals, deletion, and failure cases. For UI changes,
check mobile layout, navigation, settings, meals, history, dishes, refresh, and
offline behavior as applicable in a fresh browser profile. Export and clear
currently affect browser data, not the server database. Syntax checks alone do
not establish runtime correctness.

Known edges to investigate when relevant: frontend dates use UTC ISO strings
while server defaults use fixed UTC+1; photo POST dispatch first parses JSON even
though the upload handler expects multipart/raw data; the handler imports `cgi`.
Check upload dispatch and interpreter compatibility before claiming uploads work.

## Definition of done

- The requested behavior or documentation is complete, with only scoped changes.
- Claims match current source; unverified deployment/schema details and test
  limitations are stated explicitly.
- Applicable syntax checks pass; behavior changes have focused synthetic-data
  validation, including persistence and browser behavior where affected.
- No secrets or private records were read or included; no live database, browser
  data, service, or deployment was changed without explicit authorization.
- Review `git diff --check`, the scoped diff, and `git status --short`; preserve
  existing user changes. Report changed files, validation, and remaining limits.

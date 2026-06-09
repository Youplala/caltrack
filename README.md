# CalTrack 🍽️

A tiny self-hosted calorie and macro tracker built for **mobile-first daily use**. CalTrack is intentionally simple: a Python + SQLite API, a vanilla HTML/CSS/JS frontend, and an iOS-inspired liquid-glass interface.

![Python](https://img.shields.io/badge/Python-3.11+-blue) ![SQLite](https://img.shields.io/badge/SQLite-3-green) ![Frontend](https://img.shields.io/badge/Frontend-Vanilla_JS-orange) ![License](https://img.shields.io/badge/License-MIT-yellow)

## Screenshots

<p align="center">
  <img src="screenshots/dashboard.png" width="260" alt="CalTrack dashboard">
  <img src="screenshots/history.png" width="260" alt="CalTrack history">
  <img src="screenshots/settings.png" width="260" alt="CalTrack settings">
</p>

## Highlights

- **Mobile-first liquid glass UX** — translucent cards, soft ambient background, bottom-sheet modals, iPhone-safe spacing.
- **Today dashboard** — calorie ring, macro progress, meal cards, quick add buttons.
- **Dish library** — save reusable dishes and add them to a meal in one tap.
- **Contribution-style history** — calendar grid with green days under target and red days above target.
- **Local-first backend** — single Python server + SQLite DB.
- **No frontend build step** — just HTML/CSS/JS.
- **Private data by default** — `calories.db` is ignored by Git.

## Quick start

```bash
git clone https://github.com/Youplala/caltrack.git
cd caltrack
python3 server.py
```

Open:

```text
http://localhost:8888/index.html
```

The SQLite database is created automatically as `calories.db` on first run.

## API

- `GET /api/profile` — profile and macro target
- `POST /api/profile` — update profile
- `GET /api/day?date=YYYY-MM-DD` — meals and totals for one day
- `GET /api/today` — alias for the current day
- `GET /api/history?days=120` — daily totals for the contribution calendar
- `GET /api/dishes` — reusable dishes
- `POST /api/meal` — add a meal with food items
- `POST /api/dish` — create reusable dish
- `POST /api/dish/use` — add a dish to today’s meal
- `DELETE /api/meal/item?id=123` — delete one food item
- `DELETE /api/meal?id=123` — delete a whole meal

## Project layout

```text
.
├── index.html          # Mobile shell
├── css/app.css         # Liquid-glass design system
├── js/app.js           # Vanilla frontend logic
├── server.py           # Python HTTP API + static server
├── scripts/backup.sh   # Local SQLite backup helper
└── screenshots/        # README screenshots
```

## Backup

```bash
./scripts/backup.sh
```

Backups are written outside the repo by default to `/home/elie/backups/caltrack/`.

## Notes

This repository contains the app code only. Do not commit personal runtime data (`calories.db`, backups, recovery archives).

## License

MIT

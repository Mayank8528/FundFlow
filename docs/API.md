# FundFlow — REST API Documentation (v1)

Base URL: `http://localhost:5000/api`

All responses return JSON with `{ "ok": true, ... }` or `{ "ok": false, "error": "..." }`.

---

## Health & Ping
- `GET /api/ping` — Liveness check (used by Render health checks).
- `GET /api/dashboard/overview?demo=false` — Overview KPI metrics, latest 8 events, scheduler & integration summary.
- `GET /api/dashboard/analytics?demo=false` — Aggregated chart series (time series, stages, industries, location, priority bands, top 80+ list).
- `GET /api/dashboard/health` — Scheduler telemetry, source/article/email delivery counts, recent scan logs.

## Funding Events
- `GET /api/funding` — Filterable, paginated list of funding events.
  - Query params: `search`, `stage`, `industry`, `region` (`india`|`global`), `location`, `minScore`, `minAmountUsd`, `source`, `days`, `verifiedHiring`, `sort` (`latest`|`score`|`amount`|`announced`), `page`, `limit`, `demo`.
- `GET /api/funding/:id` — Full funding event details, score breakdown, attached source articles, outreach intelligence, and startup funding history.

## Startups
- `GET /api/startups/saved?demo=false` — Bookmarked startups.
- `GET /api/startups/:id` — Startup profile and all linked funding rounds.
- `PATCH /api/startups/:id/save` — Toggle saved state `{ "saved": true, "notes": "..." }`.

## Sources
- `GET /api/sources?category=all&active=` — List all configured discovery sources.
- `POST /api/sources` — Add a new RSS or API source.
- `PATCH /api/sources/:id` — Update active toggle, URL, frequency, reliability score, or query.
- `DELETE /api/sources/:id` — Remove a source.

## Scans
- `POST /api/scans/run` — Trigger a manual background scan (`?sync=true` waits for completion).
- `GET /api/scans/logs?limit=20` — Scan execution logs & scheduler state.

## Notifications
- `GET /api/notifications?limit=30` — Notification delivery history.
- `POST /api/notifications/retry` — Retry eligible failed email alerts.

## Settings & Integrations
- `GET /api/settings` — User preferences, scoring weights, candidate profile, scheduler config, and non-secret integration statuses.
- `PUT /api/settings` — Update preferences, weights, candidate profile, and scheduler interval (reschedules cron live).
- `GET /api/settings/integrations` — Non-secret integration status badges only.
- `POST /api/settings/test-gemini` — Verify Gemini API connectivity.
- `POST /api/settings/test-email` — Send a test Gmail SMTP email `{ "recipient": "..." }`.
- `POST /api/settings/demo/load` — Load isolated sample records (`isDemo: true`).
- `DELETE /api/settings/demo/clear` — Remove all isolated demo records.

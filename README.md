# FundFlow — Startup Funding Radar (Version 1)

**FundFlow** is an automated startup funding discovery, scoring, and email alert system built to identify recently funded technology startups across India and globally — running continuously every 5 minutes even when the React dashboard is closed.

---

## Architecture

- **Frontend** (`frontend/`): React 18, Vite, Tailwind CSS, Recharts, Axios, React Router (Dark SaaS UI)
- **Backend** (`backend/`): Node.js (ESM), Express.js, MongoDB + Mongoose, Node-cron, Axios, RSS Parser, Nodemailer
- **AI Extraction**: Google Gemini API structured JSON output with automatic deterministic fallback
- **Discovery Sources**:
  - Indian RSS feeds: Entrackr, Inc42, YourStory, Economic Times Startup, Moneycontrol, VCCircle, Analytics India Magazine
  - Global RSS feeds: TechCrunch, Crunchbase News, VentureBeat AI
  - Google News RSS: 19 Indian + global funding search queries
  - VC announcement monitoring: Peak XV Partners, Lightspeed, Accel, Antler, Y Combinator, Better Capital, Titan Capital
  - Public API: GDELT DOC 2.0 (no API key required)
  - Optional API: NewsAPI.org (interface ready; requires `NEWS_API_KEY`)

---

## Quick Start

### 1. Install dependencies
```bash
npm run install:all
```

### 2. Configure environment variables
Copy `.env.example` into `backend/.env` and `frontend/.env.example` into `frontend/.env`.

Fill in credentials one service at a time:
1. `MONGODB_URI` (MongoDB Atlas or local MongoDB)
2. `GEMINI_API_KEY` (Google AI Studio — optional; falls back to rule-based extraction)
3. `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `NOTIFICATION_EMAIL` (Gmail App Password)
4. `NEWS_API_KEY` (optional)

### 3. Run locally
```bash
# Terminal 1 — Backend API + 5-minute background scheduler
npm run dev:backend

# Terminal 2 — React dashboard
npm run dev:frontend
```

- Dashboard: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/ping`

### 4. Run automated backend tests
```bash
npm run test:backend
```

---

## Integration Statuses (Settings Page)
FundFlow tracks each integration cleanly without ever exposing secrets:
- **Not Configured** — Required env vars not set yet
- **Configured** — Env vars present, awaiting first successful request/test
- **Tested** — Connectivity verified
- **Failed** — Last attempt returned an error (shown safely without leaking secrets)

---

## Documentation
- [Setup Guide (MongoDB, Gemini, Gmail)](docs/SETUP.md)
- [REST API Reference](docs/API.md)
- [Deployment Guide (Vercel + Render + Atlas)](docs/DEPLOYMENT.md)

---

## Security & Ethics
- `.env` files are excluded in `.gitignore`.
- No API keys are ever sent to the frontend, logged, or returned by API responses.
- Public RSS feeds and APIs are used with `robots.txt` awareness and exponential backoff; no prohibited scraping is performed.
- Priority Score ranks outreach relevance — it is not presented as a prediction of actual hiring probability.

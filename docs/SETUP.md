# FundFlow — Setup & Integration Guide

Set up integrations one at a time. You can check live status anytime in **Settings & Integrations** inside the FundFlow dashboard.

---

## 1. MongoDB Setup (`MONGODB_URI`)

### Option A: MongoDB Atlas (Recommended for production)
1. Create a free M0 cluster at https://www.mongodb.com/atlas
2. Create a database user with **Read and Write** privileges.
3. Under **Network Access**, allow your IP (or `0.0.0.0/0` when deploying to Render).
4. Copy the Node.js connection string into `backend/.env`:
   ```env
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/fundflow?retryWrites=true&w=majority
   ```

### Option B: Local MongoDB
```env
MONGODB_URI=mongodb://127.0.0.1:27017/fundflow
```

On backend startup, FundFlow automatically seeds default news sources and user settings idempotently.

---

## 2. Google Gemini API (`GEMINI_API_KEY`)

1. Visit https://aistudio.google.com/app/apikey
2. Create an API key.
3. Add to `backend/.env`:
   ```env
   GEMINI_API_KEY=your_gemini_key_here
   GEMINI_MODEL=gemini-2.5-flash
   ```
4. Click **Test Gemini** in **Settings & Integrations**.

> If omitted or temporarily rate-limited, FundFlow automatically falls back to its built-in deterministic heuristic extractor so the monitoring pipeline keeps running.

---

## 3. Gmail SMTP Notifications (`GMAIL_USER`, `GMAIL_APP_PASSWORD`)

1. Enable **2-Step Verification** on your Google Account.
2. Generate an App Password at https://myaccount.google.com/apppasswords (choose Mail / FundFlow).
3. Add to `backend/.env` (remove spaces if any):
   ```env
   GMAIL_USER=youraddress@gmail.com
   GMAIL_APP_PASSWORD=your16charapppassword
   NOTIFICATION_EMAIL=youraddress@gmail.com
   ```
4. Restart the backend and click **Send Test Email** in **Settings & Integrations**.

---

## 4. Optional NewsAPI.org (`NEWS_API_KEY`)

1. Register at https://newsapi.org/
2. Add `NEWS_API_KEY=...` to `backend/.env`.
3. Restart the backend and toggle **NewsAPI.org Funding Discovery** active on the **Sources** page.

> **GDELT DOC 2.0** requires no API key and is enabled by default (`GDELT_ENABLED=true`).

---

## 5. Manual Commands

```bash
# Seed default sources manually
npm run seed:sources

# Run a single discovery cycle from CLI
npm --prefix backend run scan:once

# Run automated backend unit tests
npm run test:backend
```

---

## Troubleshooting

- **MongoDB shows Failed**: Verify password URL-encoding (`@` → `%40`), IP whitelist, and database user permissions.
- **Gmail SMTP authentication error**: Standard Gmail passwords do not work — you must use a 16-character App Password with 2-Step Verification enabled.
- **One RSS feed shows Error**: Expected occasionally if a publisher rate-limits or changes feed structure. FundFlow isolates per-source failures and continues processing all other active sources.
- **Gemini rate limit (429)**: Reduce `MAX_AI_ARTICLES_PER_SCAN` in `backend/.env` or increase `SCAN_INTERVAL_MINUTES`.

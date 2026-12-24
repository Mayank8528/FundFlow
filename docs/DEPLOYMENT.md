# FundFlow — Deployment Guide

Recommended Version 1 topology:
- **Database**: MongoDB Atlas
- **Backend + 5-Minute Scheduler**: Render Persistent Web Service (or Background Worker)
- **Frontend**: Vercel

---

## 1. MongoDB Atlas
Create your cluster, database user, and network access rule, and copy your `MONGODB_URI`.

## 2. Backend & Background Scheduler (Render)
1. Push the repository to GitHub (confirm `.env` is ignored and NOT committed).
2. In Render, create a new **Blueprint** or **Web Service** pointing to `render.yaml` (root directory: `backend`).
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Health Check Path: `/api/ping`
3. Set environment variables in Render Dashboard:
   - `NODE_ENV=production`
   - `MONGODB_URI=...`
   - `GEMINI_API_KEY=...`
   - `GMAIL_USER=...`
   - `GMAIL_APP_PASSWORD=...`
   - `NOTIFICATION_EMAIL=...`
   - `FRONTEND_URL=https://your-fundflow.vercel.app`
   - `BACKEND_URL=https://your-fundflow-api.onrender.com`
   - `SCHEDULER_ENABLED=true`
   - `SCAN_INTERVAL_MINUTES=5`
   - `DEMO_MODE_ALLOWED=false`

> **Important:** Render's **Free** web tier spins down after inactivity, which pauses `node-cron`. Use the **Starter** (always-on) tier so the 5-minute scheduler runs reliably 24/7 even when the frontend is closed.

## 3. Frontend (Vercel)
1. Import the GitHub repository in Vercel (`vercel.json` is pre-configured).
2. Set the environment variable:
   - `VITE_API_URL=https://your-fundflow-api.onrender.com/api`
3. Deploy. Copy the resulting Vercel URL into Render's `FRONTEND_URL` variable so CORS allows your dashboard.

## 4. Post-Deployment Verification
1. Open `https://your-fundflow-api.onrender.com/api/ping` → expects `{ "ok": true }`.
2. Open the FundFlow dashboard → **Settings & Integrations** → verify MongoDB is **Tested**, click **Test Gemini**, click **Send Test Email**.
3. Click **Run Scan Now** and watch **System Health** record the scan log and discovered startups.
4. Close the browser tab — the Render service continues scanning every 5 minutes and emailing qualifying alerts automatically.

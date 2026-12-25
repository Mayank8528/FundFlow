import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  Link2,
  Mail,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlink,
} from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { IntegrationBadge } from '../components/IntegrationBadge.jsx';
import { LoadingState } from '../components/StateViews.jsx';
import { formatDateTime } from '../utils/formatters.js';

export function SettingsPage({ refreshKey, onDemoChanged }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [payload, setPayload] = useState(null);
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [testEmailAddr, setTestEmailAddr] = useState('');
  const [testingEmail, setTestingEmail] = useState(false);
  const [testingGemini, setTestingGemini] = useState(false);
  const [gmailStatus, setGmailStatus] = useState(null);
  const [gmailBusy, setGmailBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [res, gRes] = await Promise.all([
        api.get('/settings'),
        api.get('/gmail/status').catch(() => ({ data: null })),
      ]);
      setPayload(res.data);
      setForm(res.data.settings);
      setTestEmailAddr(res.data.settings?.notifications?.recipientEmail || '');
      if (gRes.data) setGmailStatus(gRes.data);
    } catch (err) {
      setStatusMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [refreshKey]);

  useEffect(() => {
    const gmailEvent = searchParams.get('gmail');
    if (!gmailEvent) return;
    if (gmailEvent === 'connected') {
      setStatusMsg({ type: 'success', text: 'Gmail account connected via OAuth 2.0 for personalized outreach.' });
    } else if (gmailEvent === 'error') {
      const reason = searchParams.get('reason') || 'OAuth authorization failed';
      setStatusMsg({ type: 'error', text: `Gmail OAuth error: ${reason}` });
    }
    const next = new URLSearchParams(searchParams);
    next.delete('gmail');
    next.delete('reason');
    setSearchParams(next, { replace: true });
    load();
  }, [searchParams, setSearchParams]);

  async function handleConnectGmail() {
    setGmailBusy(true);
    setStatusMsg(null);
    try {
      const res = await api.get('/gmail/auth-url');
      if (res.data?.authUrl) {
        window.location.assign(res.data.authUrl);
      }
    } catch (err) {
      setStatusMsg({ type: 'error', text: extractApiError(err, 'Unable to start Gmail OAuth') });
      setGmailBusy(false);
    }
  }

  async function handleDisconnectGmail() {
    setGmailBusy(true);
    setStatusMsg(null);
    try {
      await api.post('/gmail/disconnect');
      setStatusMsg({ type: 'success', text: 'Gmail account disconnected and encrypted tokens cleared.' });
      await load();
    } catch (err) {
      setStatusMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setGmailBusy(false);
    }
  }

  async function handleSyncReplies() {
    setGmailBusy(true);
    setStatusMsg(null);
    try {
      const res = await api.post('/gmail/sync-replies');
      setStatusMsg({
        type: 'success',
        text: `Thread reply sync complete: checked ${res.data.checked} thread(s), detected ${res.data.repliesFound} reply(ies).`,
      });
      await load();
    } catch (err) {
      setStatusMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setGmailBusy(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await api.put('/settings', {
        notifications: form.notifications,
        scoringWeights: form.scoringWeights,
        candidateProfile: form.candidateProfile,
        scheduler: form.scheduler,
        hiringNotifications: form.hiringNotifications,
        hiringScheduler: form.hiringScheduler,
      });
      setForm(res.data.settings);
      setStatusMsg({ type: 'success', text: 'FundFlow settings saved successfully.' });
    } catch (err) {
      setStatusMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setSaving(false);
    }
  }

  async function handleTestGemini() {
    setTestingGemini(true);
    setStatusMsg(null);
    try {
      const res = await api.post('/settings/test-gemini');
      setStatusMsg({ type: 'success', text: res.data.message || 'Gemini API connected.' });
      load();
    } catch (err) {
      setStatusMsg({ type: 'error', text: extractApiError(err, 'Gemini test failed') });
      load();
    } finally {
      setTestingGemini(false);
    }
  }

  async function handleTestEmail() {
    setTestingEmail(true);
    setStatusMsg(null);
    try {
      const res = await api.post('/settings/test-email', { recipient: testEmailAddr });
      setStatusMsg({ type: 'success', text: res.data.message || 'Test email sent!' });
      load();
    } catch (err) {
      setStatusMsg({ type: 'error', text: extractApiError(err, 'Test email failed') });
      load();
    } finally {
      setTestingEmail(false);
    }
  }

  async function handleLoadDemo() {
    setStatusMsg(null);
    try {
      const res = await api.post('/settings/demo/load');
      setStatusMsg({ type: 'success', text: `Loaded ${res.data.createdCount} isolated demo record(s). Switch to Demo Sandbox mode in the top bar to view.` });
      onDemoChanged?.();
    } catch (err) {
      setStatusMsg({ type: 'error', text: extractApiError(err) });
    }
  }

  async function handleClearDemo() {
    setStatusMsg(null);
    try {
      const res = await api.delete('/settings/demo/clear');
      setStatusMsg({ type: 'success', text: `Removed ${res.data.deletedEvents} demo funding event(s).` });
      onDemoChanged?.();
    } catch (err) {
      setStatusMsg({ type: 'error', text: extractApiError(err) });
    }
  }

  if (loading || !form) return <LoadingState label="Loading settings & integration status..." />;

  const integrations = payload?.integrations || {};
  const notif = form.notifications || {};
  const weights = form.scoringWeights || {};
  const profile = form.candidateProfile || {};
  const scheduler = form.scheduler || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Settings &amp; Integrations</h1>
          <p className="mt-1 text-sm text-slate-400">
            API secrets remain strictly in <code className="text-indigo-300">backend/.env</code> and are never exposed here.
          </p>
        </div>
        {payload?.dbConnected && (
          <button type="button" onClick={handleSave} disabled={saving} className="ff-btn-primary">
            <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        )}
      </div>

      {statusMsg && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3.5 text-sm ${
            statusMsg.type === 'error'
              ? 'border-red-500/30 bg-red-500/10 text-red-200'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Integration Status Section */}
      <section className="ff-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-indigo-400" />
          <div>
            <h2 className="text-base font-semibold text-white">Integration Settings &amp; Status</h2>
            <p className="text-xs text-slate-400">
              Live status: Not Configured, Configured, Tested, or Failed. No secret values are displayed.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {Object.entries(integrations).map(([key, item]) => (
            <div key={key} className="rounded-lg border border-border bg-surface p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="font-medium text-sm text-white">{item.name}</div>
                  <IntegrationBadge status={item.status} />
                </div>
                <div className="mt-1.5 text-[11px] text-slate-400">
                  Env vars:{' '}
                  {(item.envVars || []).map((v) => (
                    <code key={v} className="mr-1 rounded bg-elevated px-1.5 py-0.5 text-slate-300">
                      {v}
                    </code>
                  ))}
                </div>
                {item.lastSuccessfulDelivery && (
                  <p className="mt-1.5 text-[11px] text-emerald-400">
                    Last successful email: {formatDateTime(item.lastSuccessfulDelivery)}
                  </p>
                )}
                {item.lastError && (
                  <p className="mt-1.5 text-[11px] text-amber-300/90 line-clamp-2">{item.lastError}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/60">
                <a
                  href={item.helpUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-indigo-400 hover:text-indigo-300"
                >
                  Docs / Key <ExternalLink className="h-3 w-3" />
                </a>

                {key === 'gemini' && (
                  <button
                    type="button"
                    onClick={handleTestGemini}
                    disabled={testingGemini}
                    className="ff-btn-secondary !py-1 !px-2.5 !text-[11px]"
                  >
                    <Sparkles className="h-3 w-3" />
                    {testingGemini ? 'Testing...' : 'Test Gemini'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Test Email Row */}
        <div className="rounded-lg border border-border bg-surface p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <Mail className="h-4 w-4 text-emerald-400" />
            <span>Send a test funding alert email via configured alert provider (Brevo / SMTP)</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="email"
              placeholder="Recipient email (optional override)"
              value={testEmailAddr}
              onChange={(e) => setTestEmailAddr(e.target.value)}
              className="ff-input !py-1.5 !text-xs w-64"
            />
            <button
              type="button"
              onClick={handleTestEmail}
              disabled={testingEmail}
              className="ff-btn-primary !py-1.5 !px-3 !text-xs"
            >
              {testingEmail ? 'Sending...' : 'Send Test Email'}
            </button>
          </div>
        </div>
      </section>

      {/* Gmail OAuth 2.0 Outreach Integration */}
      <section className="ff-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-base font-semibold text-white">Gmail OAuth Outreach (HTTPS API)</h2>
              <p className="text-xs text-slate-400">
                Connect your Gmail account to send explicitly approved outreach emails with optional resume attachments. Tokens are AES-256-GCM encrypted on the backend and never exposed to the browser.
              </p>
            </div>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
              gmailStatus?.status === 'connected'
                ? 'bg-emerald-500/15 text-emerald-300'
                : gmailStatus?.status === 'revoked'
                ? 'bg-red-500/15 text-red-300'
                : gmailStatus?.oauthConfigured
                ? 'bg-amber-500/15 text-amber-300'
                : 'bg-slate-500/15 text-slate-400'
            }`}
          >
            {gmailStatus?.status === 'connected'
              ? 'Connected'
              : gmailStatus?.status === 'revoked'
              ? 'Reconnect Required'
              : gmailStatus?.oauthConfigured
              ? 'Ready to Connect'
              : 'Not Configured'}
          </span>
        </div>

        <div className="rounded-lg border border-border bg-surface p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 text-xs">
            {gmailStatus?.status === 'connected' ? (
              <>
                <div className="text-slate-200">
                  Connected account: <span className="font-semibold text-white">{gmailStatus.connectedEmail}</span>
                </div>
                <div className="text-slate-400">
                  Scopes:{' '}
                  {(gmailStatus.scopes || []).map((s) => (
                    <code key={s} className="mr-1 rounded bg-elevated px-1.5 py-0.5 text-[10px] text-slate-300">
                      {s.replace('https://www.googleapis.com/auth/', '')}
                    </code>
                  ))}
                </div>
                {gmailStatus.connectedAt && (
                  <div className="text-[11px] text-slate-500">
                    Connected: {formatDateTime(gmailStatus.connectedAt)}
                    {gmailStatus.lastReplySyncAt && ` • Last reply sync: ${formatDateTime(gmailStatus.lastReplySyncAt)}`}
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-1 text-slate-400">
                <div>
                  Env vars:{' '}
                  {['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_OAUTH_REDIRECT_URI', 'GMAIL_TOKEN_ENCRYPTION_KEY'].map((v) => (
                    <code key={v} className="mr-1 rounded bg-elevated px-1.5 py-0.5 text-[10px] text-slate-300">
                      {v}
                    </code>
                  ))}
                </div>
                <div>
                  Default minimum scope: <code className="text-indigo-300">gmail.send</code> (set{' '}
                  <code className="text-slate-300">GMAIL_ENABLE_REPLY_SYNC=true</code> only if you want thread-scoped reply sync).
                </div>
                {gmailStatus?.lastError && (
                  <div className="text-amber-300">{gmailStatus.lastError}</div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {gmailStatus?.status === 'connected' ? (
              <>
                {gmailStatus?.hasReplySyncScope && (
                  <button
                    type="button"
                    onClick={handleSyncReplies}
                    disabled={gmailBusy}
                    className="ff-btn-secondary !py-1.5 !px-3 !text-xs"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${gmailBusy ? 'animate-spin' : ''}`} />
                    Sync Replies
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDisconnectGmail}
                  disabled={gmailBusy}
                  className="ff-btn-secondary !py-1.5 !px-3 !text-xs text-red-300 hover:text-red-200"
                >
                  <Unlink className="h-3.5 w-3.5" /> Disconnect
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleConnectGmail}
                disabled={gmailBusy || !gmailStatus?.oauthConfigured}
                className="ff-btn-primary !py-1.5 !px-3 !text-xs disabled:opacity-50"
              >
                <Link2 className="h-3.5 w-3.5" />
                {gmailBusy ? 'Redirecting...' : 'Connect Gmail'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Notification Preferences */}
      <section className="ff-card p-5 space-y-4">
        <h2 className="text-base font-semibold text-white">Notification Preferences</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          {[
            ['enabled', 'Enable Email Notifications'],
            ['immediateAlerts', 'Immediate Funding Alerts'],
            ['dailyDigest', 'Daily Summary Digest'],
            ['indiaOnly', 'India-Only Alerts'],
            ['includeGlobal', 'Include Global Startups'],
            ['aiAndSaasOnly', 'AI & SaaS Only'],
            ['seedAndSeriesAOnly', 'Seed & Series A Only'],
          ].map(([field, label]) => (
            <label key={field} className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-surface px-3.5 py-2.5">
              <input
                type="checkbox"
                checked={Boolean(notif[field])}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    notifications: { ...f.notifications, [field]: e.target.checked },
                  }))
                }
                className="rounded border-border bg-card text-accent focus:ring-accent"
              />
              <span className="text-xs text-slate-200">{label}</span>
            </label>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 pt-1">
          <div>
            <label className="text-xs text-slate-400">Minimum Priority Score (0–100)</label>
            <input
              type="number"
              min="0"
              max="100"
              value={notif.minPriorityScore ?? 60}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  notifications: { ...f.notifications, minPriorityScore: Number(e.target.value) },
                }))
              }
              className="ff-input mt-1 w-full"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400">Minimum Funding Amount (USD)</label>
            <input
              type="number"
              min="0"
              value={notif.minFundingAmountUsd ?? 0}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  notifications: { ...f.notifications, minFundingAmountUsd: Number(e.target.value) },
                }))
              }
              className="ff-input mt-1 w-full"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400">Alert Recipient Email</label>
            <input
              type="email"
              value={notif.recipientEmail || ''}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  notifications: { ...f.notifications, recipientEmail: e.target.value },
                }))
              }
              placeholder="Defaults to NOTIFICATION_EMAIL"
              className="ff-input mt-1 w-full"
            />
          </div>
        </div>
      </section>

      {/* Priority Weights & Scheduler */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="ff-card p-5 space-y-4">
          <h2 className="text-base font-semibold text-white">Priority Scoring Weights</h2>
          <div className="grid grid-cols-2 gap-3">
            {[
              ['recency', 'Funding Recency'],
              ['stage', 'Funding Stage'],
              ['techRelevance', 'Tech Relevance'],
              ['hiringSignals', 'Hiring Signals'],
              ['geography', 'Geography Preference'],
              ['sourceReliability', 'Source Reliability'],
            ].map(([field, label]) => (
              <div key={field}>
                <label className="text-xs text-slate-400">{label}</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={weights[field] ?? 10}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      scoringWeights: { ...f.scoringWeights, [field]: Number(e.target.value) },
                    }))
                  }
                  className="ff-input mt-1 w-full"
                />
              </div>
            ))}
          </div>
        </section>

        <section className="ff-card p-5 space-y-4">
          <h2 className="text-base font-semibold text-white">Scheduler &amp; Candidate Profile</h2>
          <div className="flex items-center justify-between rounded-lg border border-border bg-surface px-3.5 py-2.5">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={Boolean(scheduler.enabled)}
                onChange={(e) =>
                  setForm((f) => ({ ...f, scheduler: { ...f.scheduler, enabled: e.target.checked } }))
                }
                className="rounded border-border bg-card text-accent"
              />
              Enable Automatic Background Scans
            </label>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              Every
              <input
                type="number"
                min="1"
                max="1440"
                value={scheduler.intervalMinutes ?? 5}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    scheduler: { ...f.scheduler, intervalMinutes: Number(e.target.value) },
                  }))
                }
                className="ff-input w-16 !py-1 text-center"
              />
              min
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400">Candidate Headline</label>
            <input
              type="text"
              value={profile.headline || ''}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  candidateProfile: { ...f.candidateProfile, headline: e.target.value },
                }))
              }
              className="ff-input mt-1 w-full"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400">Skills (comma-separated)</label>
            <input
              type="text"
              value={(profile.skills || []).join(', ')}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  candidateProfile: {
                    ...f.candidateProfile,
                    skills: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  },
                }))
              }
              className="ff-input mt-1 w-full"
            />
          </div>
        </section>
      </div>

      {/* Isolated Demo Mode Controls */}
      <section className="ff-card p-5 space-y-4">
        <h2 className="text-base font-semibold text-white">V2 Hiring Alert &amp; Scheduler Preferences</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          {[
            ['enabled', 'Enable Hiring Alerts'],
            ['immediateAlerts', 'Immediate Job Alerts'],
            ['dailyDigest', 'Daily Jobs Digest'],
            ['alertOnVerified', 'Alert on New Verified Jobs'],
            ['alertOnSavedStartup', 'Alert on Saved Startup Jobs'],
            ['alertOnExpired', 'Alert When Listing Expires'],
            ['includeUnverifiedSignals', 'Include Unverified Signals'],
          ].map(([field, label]) => (
            <label key={field} className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-surface px-3.5 py-2.5">
              <input
                type="checkbox"
                checked={Boolean(form.hiringNotifications?.[field])}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    hiringNotifications: { ...(f.hiringNotifications || {}), [field]: e.target.checked },
                  }))
                }
                className="rounded border-border bg-card text-accent focus:ring-accent"
              />
              <span className="text-xs text-slate-200">{label}</span>
            </label>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 pt-1">
          <div>
            <label className="text-xs text-slate-400">Min Job Match Score (0–100)</label>
            <input
              type="number"
              min="0"
              max="100"
              value={form.hiringNotifications?.minMatchScore ?? 65}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  hiringNotifications: { ...(f.hiringNotifications || {}), minMatchScore: Number(e.target.value) },
                }))
              }
              className="ff-input mt-1 w-full"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400">Location Preference (optional)</label>
            <input
              type="text"
              placeholder="e.g. Bengaluru or India"
              value={form.hiringNotifications?.locationPreference || ''}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  hiringNotifications: { ...(f.hiringNotifications || {}), locationPreference: e.target.value },
                }))
              }
              className="ff-input mt-1 w-full"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400">Hiring Scan Interval (minutes)</label>
            <div className="mt-1 flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(form.hiringScheduler?.enabled ?? true)}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    hiringScheduler: { ...(f.hiringScheduler || {}), enabled: e.target.checked },
                  }))
                }
                className="rounded border-border bg-card text-accent"
              />
              <input
                type="number"
                min="5"
                max="1440"
                value={form.hiringScheduler?.intervalMinutes ?? 30}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    hiringScheduler: { ...(f.hiringScheduler || {}), intervalMinutes: Number(e.target.value) },
                  }))
                }
                className="ff-input w-full"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="ff-card p-5 flex flex-wrap items-center justify-between gap-4 border-amber-500/20">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-300">
            <FlaskConical className="h-4 w-4" /> Safe Demo Sandbox (Isolated)
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Demo records are strictly tagged <code className="text-amber-300">isDemo: true</code> and never appear in real discovery data or trigger emails.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={handleLoadDemo} disabled={!payload?.dbConnected} className="ff-btn-secondary !text-xs">
            Load Sample Demo Records
          </button>
          <button type="button" onClick={handleClearDemo} disabled={!payload?.dbConnected} className="ff-btn-secondary !text-xs text-red-300 hover:text-red-200">
            <Trash2 className="h-3.5 w-3.5" /> Clear Demo Data
          </button>
        </div>
      </section>
    </div>
  );
}

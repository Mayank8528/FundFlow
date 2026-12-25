import React, { useEffect, useRef, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Clock, Database, Mail, Play, RefreshCw } from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { StatCard } from '../components/StatCard.jsx';
import { LoadingState } from '../components/StateViews.jsx';
import { formatDateTime, formatRelativeTime } from '../utils/formatters.js';

export function SystemHealthPage({ refreshKey, onRunScan, scanning }) {
  const [data, setData] = useState(null);
  const [hiringHealth, setHiringHealth] = useState(null);
  const [retryState, setRetryState] = useState({ job: null, queue: null });
  const [retrying, setRetrying] = useState(false);
  const [confirmExhausted, setConfirmExhausted] = useState(false);
  const [retryNotice, setRetryNotice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const pollRef = useRef(null);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [res, hiringRes, retryRes] = await Promise.all([
        api.get('/dashboard/health'),
        api.get('/hiring/health').catch(() => ({ data: null })),
        api.get('/notifications/retry/latest').catch(() => ({ data: null })),
      ]);
      setData(res.data);
      setHiringHealth(hiringRes.data);
      if (retryRes.data) {
        setRetryState({ job: retryRes.data.job || null, queue: retryRes.data.queue || null });
      }
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }

  function stopPolling() {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }

  function startPolling(jobId) {
    stopPolling();
    pollRef.current = setInterval(async () => {
      try {
        const res = await api.get(`/notifications/retry/${encodeURIComponent(jobId)}`);
        const job = res.data.job;
        const queue = res.data.queue;
        setRetryState({ job, queue });
        if (job && !['queued', 'running'].includes(job.status)) {
          stopPolling();
          setRetrying(false);
          setRetryNotice({
            type: job.status === 'completed' ? 'success' : 'error',
            text:
              job.status === 'completed'
                ? `Retry job completed: ${job.sentCount} sent, ${job.failedCount} failed, ${job.skippedCount} skipped.`
                : job.errorMessage || `Retry job ended with status: ${job.status}.`,
          });
          load();
        }
      } catch (err) {
        stopPolling();
        setRetrying(false);
        setRetryNotice({ type: 'error', text: extractApiError(err, 'Failed to poll retry job status.') });
      }
    }, 1500);
  }

  useEffect(() => {
    load();
    return () => stopPolling();
  }, [refreshKey]);

  useEffect(() => {
    const activeJob = retryState.job;
    if (activeJob && ['queued', 'running'].includes(activeJob.status) && !pollRef.current) {
      setRetrying(true);
      startPolling(activeJob.jobId);
    }
  }, [retryState.job?.jobId, retryState.job?.status]);

  async function handleRetryEmails(includeExhausted = false) {
    setConfirmExhausted(false);
    setRetrying(true);
    setRetryNotice(null);
    setError('');
    try {
      const res = await api.post('/notifications/retry', { includeExhausted });
      const { jobId, status, totalCount, message } = res.data;
      setRetryNotice({
        type: 'info',
        text: message || `Retry job ${jobId} queued.`,
      });
      setRetryState((prev) => ({
        ...prev,
        job: {
          jobId,
          status,
          mode: includeExhausted ? 'include_exhausted' : 'due_only',
          totalCount: totalCount || 0,
          processedCount: 0,
          sentCount: 0,
          failedCount: 0,
          skippedCount: 0,
        },
      }));
      if (status === 'queued' || status === 'running') {
        startPolling(jobId);
      } else {
        setRetrying(false);
        load();
      }
    } catch (err) {
      setRetrying(false);
      if (err?.response?.status === 409 && err.response?.data?.activeJobId) {
        setRetryNotice({
          type: 'info',
          text: 'A retry job is already running — tracking its live progress.',
        });
        startPolling(err.response.data.activeJobId);
      } else {
        setRetryNotice({ type: 'error', text: extractApiError(err, 'Could not start email retry job.') });
      }
    }
  }

  if (loading && !data) return <LoadingState label="Checking FundFlow system health..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">System Health</h1>
          <p className="mt-1 text-sm text-slate-400">
            Background scheduler telemetry, scan execution logs, and email delivery metrics.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={load} className="ff-btn-secondary !text-xs">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button type="button" onClick={onRunScan} disabled={scanning} className="ff-btn-primary !text-xs">
            <Play className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
            {scanning ? 'Scanning...' : 'Run Scan Now'}
          </button>
        </div>
      </div>

      {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</div>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Last Successful Scan"
          value={formatRelativeTime(data?.lastSuccessfulScan)}
          hint={formatDateTime(data?.lastSuccessfulScan)}
          icon={Clock}
        />
        <StatCard
          label="Next Scheduled Scan"
          value={data?.scheduler?.active ? formatRelativeTime(data.scheduler.nextScheduledRunAt) : 'Paused'}
          hint={`Interval: every ${data?.scheduler?.intervalMinutes || 5} min`}
          icon={Activity}
          tone="sky"
        />
        <StatCard
          label="Active / Failed Sources"
          value={`${data?.sources?.active ?? 0} / ${data?.sources?.failed ?? 0}`}
          hint={`${data?.sources?.total ?? 0} total configured`}
          icon={Database}
        />
        <StatCard
          label="Emails Sent / Failed"
          value={`${data?.notifications?.sent ?? 0} / ${data?.notifications?.failed ?? 0}`}
          hint={`Last sent: ${formatRelativeTime(data?.notifications?.lastSentAt)}`}
          icon={Mail}
          tone="emerald"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="ff-card p-5">
          <h3 className="text-sm font-semibold text-white">Article Processing Stats</h3>
          <div className="mt-4 grid grid-cols-3 gap-3 text-center">
            {[
              ['Total', data?.articles?.total ?? 0, 'text-white'],
              ['Processed', data?.articles?.processed ?? 0, 'text-emerald-400'],
              ['Duplicates', data?.articles?.duplicate ?? 0, 'text-sky-400'],
              ['Ignored', data?.articles?.ignored ?? 0, 'text-slate-400'],
              ['Pending', data?.articles?.relevant ?? 0, 'text-amber-400'],
              ['Failed', data?.articles?.failed ?? 0, 'text-red-400'],
            ].map(([label, val, cls]) => (
              <div key={label} className="rounded-lg border border-border bg-surface p-3">
                <div className={`text-xl font-bold tabular-nums ${cls}`}>{val}</div>
                <div className="mt-0.5 text-[11px] text-slate-500">{label}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="ff-card p-5 flex flex-col justify-between space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Email Delivery Queue</h3>
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-[11px]">
              <div className="rounded bg-surface border border-border p-2">
                <div className="font-mono font-bold text-amber-400">{retryState.queue?.pending ?? data?.notifications?.pending ?? 0}</div>
                <div className="text-slate-500">Pending</div>
              </div>
              <div className="rounded bg-surface border border-border p-2">
                <div className="font-mono font-bold text-emerald-400">{retryState.queue?.sent ?? data?.notifications?.sent ?? 0}</div>
                <div className="text-slate-500">Sent</div>
              </div>
              <div className="rounded bg-surface border border-border p-2">
                <div className="font-mono font-bold text-sky-400">{retryState.queue?.retryable ?? 0}</div>
                <div className="text-slate-500">Retryable</div>
              </div>
              <div className="rounded bg-surface border border-border p-2">
                <div className="font-mono font-bold text-red-400">{retryState.queue?.exhausted ?? 0}</div>
                <div className="text-slate-500">Exhausted</div>
              </div>
            </div>

            {retryState.job && (
              <div className="mt-3 rounded-lg border border-border bg-surface p-3 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-200">
                    Job <code className="text-[10px] text-indigo-300">{retryState.job.jobId}</code>
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                      retryState.job.status === 'completed'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : retryState.job.status === 'running' || retryState.job.status === 'queued'
                        ? 'bg-sky-500/15 text-sky-400'
                        : 'bg-red-500/15 text-red-400'
                    }`}
                  >
                    {retryState.job.status}
                  </span>
                </div>
                {retryState.job.totalCount > 0 && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                    <div
                      className="h-full rounded-full bg-indigo-500 transition-all"
                      style={{
                        width: `${Math.min(100, Math.round(((retryState.job.processedCount || 0) / retryState.job.totalCount) * 100))}%`,
                      }}
                    />
                  </div>
                )}
                <div className="flex flex-wrap gap-3 text-[11px] text-slate-400 tabular-nums">
                  <span>Processed: {retryState.job.processedCount ?? 0}/{retryState.job.totalCount ?? 0}</span>
                  <span className="text-emerald-400">Sent: {retryState.job.sentCount ?? 0}</span>
                  <span className="text-red-400">Failed: {retryState.job.failedCount ?? 0}</span>
                  <span>Skipped: {retryState.job.skippedCount ?? 0}</span>
                </div>
              </div>
            )}

            {retryNotice && (
              <div
                className={`mt-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                  retryNotice.type === 'error'
                    ? 'border-red-500/30 bg-red-500/10 text-red-200'
                    : retryNotice.type === 'success'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                    : 'border-sky-500/30 bg-sky-500/10 text-sky-200'
                }`}
              >
                {retryNotice.type === 'error' ? (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{retryNotice.text}</span>
              </div>
            )}

            {confirmExhausted && (
              <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-2">
                <p>
                  This will explicitly retry up to <strong>{retryState.queue?.exhausted ?? 0}</strong> failed funding alert(s) that already reached max attempts (3/3). Sent emails and outreach messages are never touched.
                </p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => handleRetryEmails(true)} className="ff-btn-primary !py-1 !px-2.5 !text-[11px]">
                    Confirm &amp; Queue Exhausted Retry
                  </button>
                  <button type="button" onClick={() => setConfirmExhausted(false)} className="ff-btn-secondary !py-1 !px-2.5 !text-[11px]">
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleRetryEmails(false)}
              disabled={retrying}
              className="ff-btn-secondary !text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />
              {retrying ? 'Processing Retry Job...' : 'Retry Failed Deliveries'}
            </button>

            {(retryState.queue?.exhausted ?? 0) > 0 && !confirmExhausted && (
              <button
                type="button"
                onClick={() => setConfirmExhausted(true)}
                disabled={retrying}
                className="ff-btn-secondary !text-xs !border-amber-500/40 !text-amber-300"
              >
                Retry Exhausted ({retryState.queue.exhausted})
              </button>
            )}
          </div>
        </div>
      </div>

      {/* V2 Hiring Intelligence Health */}
      {hiringHealth && (
        <div className="ff-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">Hiring Intelligence Monitor (V2)</h3>
              <p className="text-xs text-slate-400">
                Scheduler: {hiringHealth.scheduler?.active ? `Active (every ${hiringHealth.scheduler.intervalMinutes} min)` : 'Paused'} • Last success: {formatRelativeTime(hiringHealth.lastSuccessfulHiringScan)}
              </p>
            </div>
            <span className="text-xs text-slate-400">
              Job Emails: <strong className="text-emerald-400">{hiringHealth.notifications?.sent ?? 0} sent</strong> / {hiringHealth.notifications?.failed ?? 0} failed
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
            {[
              ['Sources Monitored', hiringHealth.totals?.sourcesAttempted ?? 0, 'text-white'],
              ['Failed Sources', hiringHealth.totals?.sourcesFailed ?? 0, 'text-red-400'],
              ['Jobs Discovered', hiringHealth.totals?.jobsDiscovered ?? 0, 'text-emerald-400'],
              ['Duplicates Ignored', hiringHealth.totals?.duplicatesIgnored ?? 0, 'text-sky-400'],
              ['Gemini Failures', hiringHealth.totals?.geminiFailures ?? 0, 'text-amber-400'],
            ].map(([label, val, cls]) => (
              <div key={label} className="rounded-lg border border-border bg-surface p-3">
                <div className={`text-lg font-bold tabular-nums ${cls}`}>{val}</div>
                <div className="mt-0.5 text-[11px] text-slate-500">{label}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Scan Execution Log */}
      <div className="ff-card p-5">
        <h3 className="text-sm font-semibold text-white">Recent Scan Execution Logs</h3>
        {data?.recentScans?.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-slate-400">
                <tr>
                  <th className="py-2 pr-3 font-medium">Started</th>
                  <th className="py-2 pr-3 font-medium">Trigger</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Sources (OK/Fail)</th>
                  <th className="py-2 pr-3 font-medium">Fetched / New</th>
                  <th className="py-2 pr-3 font-medium">Events Created</th>
                  <th className="py-2 pr-3 font-medium">Emails Sent</th>
                  <th className="py-2 font-medium text-right">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {data.recentScans.map((log) => (
                  <tr key={log._id}>
                    <td className="py-2.5 pr-3 text-slate-300">{formatDateTime(log.startedAt)}</td>
                    <td className="py-2.5 pr-3 capitalize text-slate-400">{log.trigger}</td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                          log.status === 'completed'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : log.status === 'partial'
                            ? 'bg-amber-500/15 text-amber-400'
                            : log.status === 'running'
                            ? 'bg-sky-500/15 text-sky-400'
                            : 'bg-red-500/15 text-red-400'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-300 tabular-nums">
                      {log.succeededSources} / {log.failedSources}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-300 tabular-nums">
                      {log.articlesFetched} / {log.articlesNew}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-emerald-400 tabular-nums">
                      {log.eventsCreated}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-300 tabular-nums">{log.notificationsSent}</td>
                    <td className="py-2.5 text-right text-slate-400 tabular-nums">
                      {log.durationMs ? `${(log.durationMs / 1000).toFixed(1)}s` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-xs text-slate-500">No scan logs recorded yet.</p>
        )}
      </div>
    </div>
  );
}

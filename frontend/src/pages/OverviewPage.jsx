import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Brain,
  Clock,
  Flame,
  Layers,
  Rocket,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { StatCard } from '../components/StatCard.jsx';
import { FundingCard } from '../components/FundingCard.jsx';
import { EmptyState, LoadingState } from '../components/StateViews.jsx';
import { IntegrationBadge } from '../components/IntegrationBadge.jsx';
import { formatRelativeTime } from '../utils/formatters.js';

export function OverviewPage({ demoMode, refreshKey }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/dashboard/overview', { params: { demo: demoMode } });
      setData(res.data);
    } catch (err) {
      setError(extractApiError(err, 'Failed to reach FundFlow backend API'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [demoMode, refreshKey]);

  async function handleToggleSave(startupId, saved) {
    try {
      await api.patch(`/startups/${startupId}/save`, { saved });
      load();
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  if (loading && !data) return <LoadingState label="Loading FundFlow overview..." />;

  const stats = data?.stats || {};
  const integrations = data?.integrations || {};
  const scheduler = data?.scheduler || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Overview</h1>
          <p className="mt-1 text-sm text-slate-400">
            Real-time startup funding intelligence across India and global tech hubs.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span>
            Last scan:{' '}
            <strong className="text-slate-200">
              {formatRelativeTime(data?.systemSummary?.lastSuccessfulScan)}
            </strong>
          </span>
          <span>•</span>
          <span>
            Next scan:{' '}
            <strong className="text-indigo-300">
              {scheduler.active ? formatRelativeTime(scheduler.nextScheduledRunAt) : 'Paused'}
            </strong>
          </span>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          {error}
        </div>
      )}

      {data && !data.dbConnected && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <h3 className="text-sm font-semibold text-amber-200">MongoDB Not Connected Yet</h3>
              <p className="mt-0.5 text-xs text-amber-200/80">
                Add your <code className="rounded bg-amber-500/20 px-1">MONGODB_URI</code> to{' '}
                <code className="rounded bg-amber-500/20 px-1">backend/.env</code> and restart the backend to begin saving live funding alerts.
              </p>
            </div>
          </div>
          <Link to="/settings" className="ff-btn-secondary !text-xs">
            View Integration Status
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Startups Discovered" value={stats.totalStartups ?? 0} icon={Rocket} />
        <StatCard label="Last 24 Hours" value={stats.eventsLast24h ?? 0} icon={Clock} tone="sky" />
        <StatCard label="Last 7 Days" value={stats.eventsLast7d ?? 0} icon={TrendingUp} tone="default" />
        <StatCard label="High Priority (80+)" value={stats.highPriority ?? 0} icon={Flame} tone="emerald" />
        <StatCard label="Seed-Stage Startups" value={stats.seedStartups ?? 0} icon={Layers} />
        <StatCard label="Series A Startups" value={stats.seriesAStartups ?? 0} icon={Activity} />
        <StatCard label="AI Startups Funded" value={stats.aiStartups ?? 0} icon={Brain} tone="sky" />
        <StatCard label="Verified Hiring Signals" value={stats.verifiedHiring ?? 0} icon={Sparkles} tone="emerald" />
      </div>

      {/* Compact Integration Health Strip */}
      <div className="ff-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="font-semibold uppercase tracking-wider text-slate-400">Integrations</span>
            {['mongodb', 'gemini', 'gmail', 'newsApi', 'gdelt'].map((key) =>
              integrations[key] ? (
                <div key={key} className="flex items-center gap-1.5">
                  <span className="text-slate-300">
                    {key === 'mongodb' ? 'MongoDB' : key === 'gemini' ? 'Gemini' : key === 'gmail' ? 'Gmail' : key === 'newsApi' ? 'NewsAPI' : 'GDELT'}
                  </span>
                  <IntegrationBadge status={integrations[key].status} />
                </div>
              ) : null
            )}
          </div>
          <Link to="/settings" className="inline-flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300">
            Configure <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Latest Funding Announcements */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Latest Funding Announcements</h2>
          <Link to="/feed" className="inline-flex items-center gap-1 text-sm font-medium text-indigo-400 hover:text-indigo-300">
            View all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {data?.recentEvents?.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {data.recentEvents.map((ev) => (
              <FundingCard key={ev._id} event={ev} onToggleSave={handleToggleSave} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Rocket}
            title={demoMode ? 'No demo records loaded yet' : 'No funding announcements discovered yet'}
            description={
              demoMode
                ? 'Open Settings & Integrations to load clearly labeled sample records into the isolated demo sandbox.'
                : 'Once MongoDB is connected and active RSS/API sources run, newly discovered funding rounds will appear here automatically.'
            }
            action={
              <Link to="/settings" className="ff-btn-primary">
                Open Settings &amp; Integrations
              </Link>
            }
          />
        )}
      </section>
    </div>
  );
}

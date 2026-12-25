import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  Building2,
  CheckCircle2,
  Flame,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, extractApiError } from '../services/api.js';
import { StatCard } from '../components/StatCard.jsx';
import { EmptyState, LoadingState } from '../components/StateViews.jsx';
import { PriorityBadge } from '../components/PriorityBadge.jsx';
import { VerificationBadge } from '../components/HiringStatusBadge.jsx';

export function HiringDashboardPage({ demoMode, refreshKey }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [msg, setMsg] = useState(null);

  async function load() {
    setLoading(true);
    try {
      const res = await api.get('/hiring/stats', { params: { demo: demoMode } });
      setData(res.data);
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [demoMode, refreshKey]);

  async function handleRunHiringScan() {
    setScanning(true);
    setMsg(null);
    try {
      const res = await api.post('/hiring/scan');
      setMsg({ type: 'success', text: res.data.message || 'Hiring scan started.' });
      setTimeout(load, 4000);
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setScanning(false);
    }
  }

  if (loading && !data) return <LoadingState label="Loading Hiring Dashboard..." />;

  const stats = data?.stats || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Hiring Intelligence</h1>
          <p className="mt-1 text-sm text-slate-400">
            Track software engineering openings and verified hiring activity at recently funded startups.
          </p>
        </div>
        <button type="button" onClick={handleRunHiringScan} disabled={scanning} className="ff-btn-primary !text-xs">
          <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
          {scanning ? 'Scanning Hiring...' : 'Run Hiring Scan'}
        </button>
      </div>

      {msg && (
        <div
          className={`rounded-xl border p-3.5 text-sm ${
            msg.type === 'error'
              ? 'border-red-500/30 bg-red-500/10 text-red-200'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Tracked Startups" value={stats.totalTrackedStartups ?? 0} icon={Building2} />
        <StatCard label="Actively Hiring" value={stats.activelyHiringStartups ?? 0} icon={CheckCircle2} tone="emerald" />
        <StatCard label="Verified Openings" value={stats.totalVerifiedOpenings ?? 0} icon={Briefcase} tone="sky" />
        <StatCard label="New This Week" value={stats.newJobsThisWeek ?? 0} icon={Sparkles} />
        <StatCard label="High-Match (65+)" value={stats.highMatchOpportunities ?? 0} icon={Flame} tone="amber" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="ff-card p-5 lg:col-span-5">
          <h3 className="text-sm font-semibold text-white">Hiring Status Distribution</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.statusDistribution || []} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E2942" />
                <XAxis type="number" stroke="#64748B" fontSize={11} allowDecimals={false} />
                <YAxis type="category" dataKey="status" stroke="#94A3B8" fontSize={10} width={145} />
                <Tooltip contentStyle={{ backgroundColor: '#0D1322', border: '1px solid #1E2942', borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="count" fill="#10B981" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ff-card p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Top Matched Opportunities</h3>
            <Link to="/jobs" className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300">
              All jobs <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {data?.topMatches?.length > 0 ? (
            <div className="mt-4 space-y-2.5">
              {data.topMatches.map((job) => (
                <Link
                  key={job._id}
                  to={`/jobs/${job._id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-3 hover:border-slate-700 transition"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-white truncate">{job.jobTitle}</span>
                      <VerificationBadge status={job.verificationStatus} />
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      {job.companyName} • {job.jobType} • {job.location || 'Unspecified'} • Opp: {job.opportunityScore}
                    </div>
                  </div>
                  <PriorityBadge score={job.matchScore} />
                </Link>
              ))}
            </div>
          ) : (
            <div className="mt-4">
              <EmptyState
                icon={Briefcase}
                title="No jobs discovered yet"
                description="Run a Hiring Scan or add official careers URLs (Greenhouse, Lever, Ashby) on any startup detail page."
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

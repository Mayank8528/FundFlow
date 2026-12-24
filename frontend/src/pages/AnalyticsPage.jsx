import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, ExternalLink } from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { EmptyState, LoadingState } from '../components/StateViews.jsx';
import { PriorityBadge } from '../components/PriorityBadge.jsx';

const PIE_COLORS = ['#6366F1', '#10B981', '#38BDF8', '#F59E0B', '#EC4899', '#8B5CF6'];

const tooltipStyle = {
  backgroundColor: '#0D1322',
  border: '1px solid #1E2942',
  borderRadius: '8px',
  color: '#E2E8F0',
  fontSize: '12px',
};

export function AnalyticsPage({ demoMode, refreshKey }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.get('/dashboard/analytics', { params: { demo: demoMode } });
        if (active) setData(res.data);
      } catch (err) {
        if (active) setError(extractApiError(err));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [demoMode, refreshKey]);

  if (loading) return <LoadingState label="Loading analytics..." />;
  if (error) return <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</div>;

  const hasData =
    (data?.overTime?.length || 0) > 0 || (data?.byStage?.length || 0) > 0;

  if (!hasData) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight text-white">Analytics</h1>
        <EmptyState
          icon={BarChart3}
          title="No analytics data yet"
          description="Charts populate automatically once funding events are stored in MongoDB."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Analytics</h1>
        <p className="mt-1 text-sm text-slate-400">
          Trends across discovered funding events, stages, industries, and regions.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="ff-card p-5">
          <h3 className="text-sm font-semibold text-white">Funding Announcements Over Time</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.overTime}>
                <defs>
                  <linearGradient id="ffArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366F1" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E2942" />
                <XAxis dataKey="date" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area type="monotone" dataKey="count" stroke="#6366F1" fill="url(#ffArea)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ff-card p-5">
          <h3 className="text-sm font-semibold text-white">Funding Stages</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byStage}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E2942" />
                <XAxis dataKey="stage" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" fill="#10B981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ff-card p-5">
          <h3 className="text-sm font-semibold text-white">Industry Distribution</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byIndustry} layout="vertical" margin={{ left: 30 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E2942" />
                <XAxis type="number" stroke="#64748B" fontSize={11} allowDecimals={false} />
                <YAxis type="category" dataKey="industry" stroke="#94A3B8" fontSize={11} width={130} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" fill="#38BDF8" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ff-card p-5">
          <h3 className="text-sm font-semibold text-white">Location Distribution</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.byLocation}
                  dataKey="count"
                  nameKey="region"
                  cx="50%"
                  cy="50%"
                  outerRadius={88}
                  label={({ name, percent }) => `${name} (${Math.round(percent * 100)}%)`}
                >
                  {data.byLocation.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* High Priority Startups Table */}
      <div className="ff-card p-5">
        <h3 className="text-sm font-semibold text-white">Top High-Priority Opportunities (Score 80+)</h3>
        {data.highPriorityList?.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-slate-400">
                <tr>
                  <th className="py-2 pr-4 font-medium">Startup</th>
                  <th className="py-2 pr-4 font-medium">Stage</th>
                  <th className="py-2 pr-4 font-medium">Amount</th>
                  <th className="py-2 pr-4 font-medium">Location</th>
                  <th className="py-2 pr-4 font-medium">Score</th>
                  <th className="py-2 font-medium text-right">Article</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {data.highPriorityList.map((item) => (
                  <tr key={item._id}>
                    <td className="py-2.5 pr-4 font-semibold text-white">{item.startupName}</td>
                    <td className="py-2.5 pr-4 text-slate-300">{item.fundingStage}</td>
                    <td className="py-2.5 pr-4 text-slate-300">{item.fundingAmount || 'Undisclosed'}</td>
                    <td className="py-2.5 pr-4 text-slate-400">{item.location || 'Global'}</td>
                    <td className="py-2.5 pr-4"><PriorityBadge score={item.priorityScore} /></td>
                    <td className="py-2.5 text-right">
                      <a href={item.primarySourceUrl} target="_blank" rel="noreferrer" className="inline-flex text-indigo-400 hover:text-indigo-300">
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-xs text-slate-500">No 80+ priority opportunities recorded yet.</p>
        )}
      </div>
    </div>
  );
}

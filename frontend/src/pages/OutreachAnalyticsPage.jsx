import React, { useEffect, useState } from 'react';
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
import { LoadingState } from '../components/StateViews.jsx';
import { StatCard } from '../components/StatCard.jsx';

const tt = { backgroundColor: '#0D1322', border: '1px solid #1E2942', borderRadius: 8, fontSize: 12 };

export function OutreachAnalyticsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/crm/analytics');
        setData(res.data);
      } catch (err) {
        setError(extractApiError(err));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <LoadingState label="Loading outreach analytics..." />;
  if (error) return <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</div>;

  const c = data?.conversionRates || {};
  const t = data?.totals || {};

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Outreach &amp; CRM Analytics</h1>
        <p className="mt-1 text-sm text-slate-400">Measure replies, interviews, offers, approach effectiveness &amp; category conversions.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <StatCard label="Reply Rate" value={`${c.replyRate ?? 0}%`} hint={`${t.totalReplies ?? 0} / ${t.totalSent ?? 0} sent`} tone="emerald" />
        <StatCard label="Interview Rate" value={`${c.interviewRate ?? 0}%`} hint={`${t.interviews ?? 0} / ${t.totalApplications ?? 0} apps`} tone="sky" />
        <StatCard label="Offer Rate" value={`${c.offerRate ?? 0}%`} hint={`${t.offers ?? 0} offers`} tone="amber" />
        <StatCard label="Total Contacts" value={t.totalContacts ?? 0} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="ff-card p-5">
          <h3 className="text-sm font-semibold text-white">Applications by Stage</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.stageBreakdown || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E2942" />
                <XAxis dataKey="stage" stroke="#64748B" fontSize={10} />
                <YAxis stroke="#64748B" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={tt} />
                <Bar dataKey="count" fill="#6366F1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ff-card p-5">
          <h3 className="text-sm font-semibold text-white">Outreach Approach Performance</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.byApproach || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E2942" />
                <XAxis dataKey="approach" stroke="#64748B" fontSize={10} />
                <YAxis stroke="#64748B" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={tt} />
                <Bar dataKey="sent" fill="#38BDF8" radius={[6, 6, 0, 0]} />
                <Bar dataKey="replied" fill="#10B981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}

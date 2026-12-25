import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Kanban, Mail, MessageSquare, Send, Users } from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { StatCard } from '../components/StatCard.jsx';
import { LoadingState } from '../components/StateViews.jsx';
import { formatDateTime } from '../utils/formatters.js';

export function OutreachDashboardPage() {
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

  if (loading) return <LoadingState label="Loading Outreach Dashboard..." />;
  if (error) return <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</div>;

  const t = data?.totals || {};
  const c = data?.conversionRates || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Outreach Dashboard</h1>
          <p className="mt-1 text-sm text-slate-400">
            Turn startup funding &amp; hiring discoveries into human-approved outreach and interviews.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/contacts" className="ff-btn-secondary !text-xs">Manage Contacts</Link>
          <Link to="/outreach-generator" className="ff-btn-primary !text-xs">Draft Outreach</Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Contacts Found" value={t.totalContacts ?? 0} icon={Users} />
        <StatCard label="Outreach Sent" value={t.totalSent ?? 0} hint={`${t.totalDrafts ?? 0} draft(s)`} icon={Send} tone="sky" />
        <StatCard label="Replies Received" value={t.totalReplies ?? 0} hint={`${c.replyRate ?? 0}% reply rate`} icon={MessageSquare} tone="emerald" />
        <StatCard label="Pending Follow-Ups" value={t.pendingFollowUps ?? 0} icon={CalendarClock} tone="amber" />
        <StatCard label="Applications Tracked" value={t.totalApplications ?? 0} icon={Kanban} />
        <StatCard label="Interviews" value={t.interviews ?? 0} hint={`${c.interviewRate ?? 0}% of apps`} icon={Mail} tone="emerald" />
        <StatCard label="Offers" value={t.offers ?? 0} hint={`${c.offerRate ?? 0}% of interviews`} icon={Mail} tone="emerald" />
      </div>

      <div className="ff-card p-5">
        <h3 className="text-sm font-semibold text-white">Recent CRM Activity</h3>
        {data?.recentActivity?.length ? (
          <ul className="mt-3 space-y-2 text-xs">
            {data.recentActivity.map((act) => (
              <li key={act._id} className="flex items-center justify-between gap-3 border-l-2 border-indigo-500/40 pl-3 py-1">
                <span className="text-slate-200">{act.summary}</span>
                <span className="shrink-0 text-slate-500">{formatDateTime(act.occurredAt)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-xs text-slate-500">No outreach activity recorded yet.</p>
        )}
      </div>
    </div>
  );
}

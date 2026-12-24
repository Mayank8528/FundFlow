import React from 'react';

const STATUS_MAP = {
  Tested: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
  Configured: 'bg-sky-500/10 text-sky-400 border-sky-500/30',
  'Not Configured': 'bg-slate-500/10 text-slate-400 border-slate-500/30',
  Failed: 'bg-red-500/10 text-red-400 border-red-500/30',
};

export function IntegrationBadge({ status = 'Not Configured' }) {
  const cls = STATUS_MAP[status] || STATUS_MAP['Not Configured'];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}

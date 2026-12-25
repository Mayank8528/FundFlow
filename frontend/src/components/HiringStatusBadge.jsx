import React from 'react';

const STYLES = {
  'Actively Hiring': 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
  'Hiring Signal Found': 'bg-amber-500/10 text-amber-400 border-amber-500/30',
  'No Current Opening Found': 'bg-slate-500/10 text-slate-400 border-slate-500/30',
  'Hiring Status Unknown': 'bg-slate-700/20 text-slate-400 border-slate-700/60',
};

export function HiringStatusBadge({ status = 'Hiring Status Unknown' }) {
  const cls = STYLES[status] || STYLES['Hiring Status Unknown'];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${cls}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}

export function VerificationBadge({ status = 'Unverified' }) {
  const cls =
    status === 'Verified'
      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
      : status === 'Expired'
      ? 'bg-red-500/10 text-red-400 border-red-500/30'
      : 'bg-amber-500/10 text-amber-300 border-amber-500/30';
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${cls}`}>
      {status}
    </span>
  );
}

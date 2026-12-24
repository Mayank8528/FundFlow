import React from 'react';
import { Inbox } from 'lucide-react';

export function EmptyState({ icon: Icon = Inbox, title, description, action }) {
  return (
    <div className="ff-card flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-3 rounded-xl border border-border bg-elevated p-3 text-slate-400">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="text-base font-semibold text-slate-100">{title}</h3>
      {description && <p className="mt-1.5 max-w-md text-sm text-slate-400">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function LoadingState({ label = 'Loading FundFlow data...' }) {
  return (
    <div className="flex items-center justify-center py-16 text-sm text-slate-400">
      <div className="mr-3 h-4 w-4 animate-spin rounded-full border-2 border-slate-700 border-t-accent" />
      {label}
    </div>
  );
}

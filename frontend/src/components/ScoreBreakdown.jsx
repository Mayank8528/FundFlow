import React from 'react';
import { getScoreStyles } from '../utils/formatters.js';

const ROWS = [
  { key: 'recency', label: 'Funding Recency' },
  { key: 'stage', label: 'Funding Stage' },
  { key: 'techRelevance', label: 'Technology Relevance' },
  { key: 'hiringSignals', label: 'Verified Hiring Signals' },
  { key: 'geography', label: 'Geographic Preference' },
  { key: 'sourceReliability', label: 'Source Reliability & Completeness' },
];

export function ScoreBreakdown({ score = 0, breakdown = {} }) {
  const styles = getScoreStyles(score);

  return (
    <div className="ff-card p-5">
      <div className="flex items-center justify-between border-b border-border pb-4">
        <div>
          <h3 className="text-sm font-semibold text-white">Priority Score Breakdown</h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Ranks outreach opportunity fit — not a prediction of actual hiring probability.
          </p>
        </div>
        <div className={`rounded-xl border px-3.5 py-2 text-center ${styles.bg} ${styles.border}`}>
          <div className={`text-2xl font-bold tabular-nums leading-none ${styles.text}`}>{score}</div>
          <div className="mt-1 text-[10px] uppercase tracking-wider text-slate-400">{styles.label}</div>
        </div>
      </div>

      <div className="mt-4 space-y-3.5">
        {ROWS.map(({ key, label }) => {
          const item = breakdown[key] || { score: 0, max: 10, reason: 'Not scored' };
          const pct = item.max > 0 ? Math.min(100, Math.round((item.score / item.max) * 100)) : 0;
          return (
            <div key={key}>
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200">{label}</span>
                <span className="font-mono text-slate-300 tabular-nums">
                  {item.score}/{item.max}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface">
                <div className={`h-full rounded-full transition-all ${styles.bar}`} style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1 text-[11px] text-slate-500">{item.reason}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

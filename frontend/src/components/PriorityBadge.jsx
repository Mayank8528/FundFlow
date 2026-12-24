import React from 'react';
import { getScoreStyles } from '../utils/formatters.js';

export function PriorityBadge({ score = 0, showLabel = false }) {
  const styles = getScoreStyles(score);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums ${styles.bg} ${styles.border} ${styles.text}`}
      title="Priority score ranks outreach relevance — not actual hiring probability"
    >
      <span className={`h-1.5 w-1.5 rounded-full ${styles.bar}`} />
      <span>{score}</span>
      {showLabel && <span className="font-normal opacity-90">{styles.label}</span>}
    </span>
  );
}

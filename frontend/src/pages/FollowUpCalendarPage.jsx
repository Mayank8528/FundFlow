import React, { useEffect, useState } from 'react';
import { CalendarClock, Check, X } from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { EmptyState, LoadingState } from '../components/StateViews.jsx';
import { formatDate } from '../utils/formatters.js';

export function FollowUpCalendarPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const res = await api.get('/followups');
      setItems(res.data.items || []);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function setStatus(id, status) {
    try {
      await api.patch(`/followups/${id}/status`, { status });
      load();
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Follow-up Calendar</h1>
        <p className="mt-1 text-sm text-slate-400">
          3-day first follow-up and 7-day final follow-up reminders. Auto-cancelled on reply; approval required before sending.
        </p>
      </div>

      {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</div>}

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No scheduled follow-ups"
          description="When you send an approved email from the Outreach Generator, 3-day and 7-day follow-up reminders are created automatically."
        />
      ) : (
        <div className="space-y-3">
          {items.map((fu) => (
            <div key={fu._id} className="ff-card p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-white">
                  Step {fu.sequenceStep} ({fu.sequenceStep === 1 ? 'First — +3d' : 'Final — +7d'}) • {fu.contactId?.name || 'Contact'} @ {fu.startupId?.name || 'Startup'}
                </div>
                <div className="mt-0.5 text-xs text-slate-400">
                  Due: {formatDate(fu.dueAt)} • Status: <strong className="text-indigo-300">{fu.status}</strong>
                </div>
              </div>
              {['scheduled', 'reminded'].includes(fu.status) && (
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setStatus(fu._id, 'approved')} className="ff-btn-secondary !py-1 !px-2.5 !text-xs !text-emerald-300">
                    <Check className="h-3.5 w-3.5" /> Approve
                  </button>
                  <button type="button" onClick={() => setStatus(fu._id, 'dismissed')} className="ff-btn-secondary !py-1 !px-2.5 !text-xs">
                    <X className="h-3.5 w-3.5" /> Dismiss
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

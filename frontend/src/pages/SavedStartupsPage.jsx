import React, { useEffect, useState } from 'react';
import { Bookmark, Globe, Linkedin, MapPin, Trash2 } from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { EmptyState, LoadingState } from '../components/StateViews.jsx';
import { PriorityBadge } from '../components/PriorityBadge.jsx';
import { safeExternalUrl } from '../utils/formatters.js';

export function SavedStartupsPage({ demoMode, refreshKey }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/startups/saved', { params: { demo: demoMode } });
      setItems(res.data.items || []);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [demoMode, refreshKey]);

  async function handleRemove(id) {
    try {
      await api.patch(`/startups/${id}/save`, { saved: false });
      setItems((prev) => prev.filter((s) => s._id !== id));
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Saved Startups</h1>
        <p className="mt-1 text-sm text-slate-400">
          Bookmarked companies queued for your engineering outreach.
        </p>
      </div>

      {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</div>}

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="No saved startups yet"
          description="Click Save on any startup card in Overview or Funding Feed to bookmark it here."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((st) => (
            <div key={st._id} className="ff-card p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-white">{st.name}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span>{st.latestFundingStage}</span>
                      <span>•</span>
                      <span>{st.latestFundingAmount || 'Undisclosed'}</span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" /> {st.location || 'Global'}
                      </span>
                    </div>
                  </div>
                  <PriorityBadge score={st.latestPriorityScore || 0} />
                </div>
                <p className="mt-3 text-sm text-slate-300 line-clamp-2">{st.description}</p>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-3">
                <div className="flex items-center gap-2">
                  {safeExternalUrl(st.website) && (
                    <a href={safeExternalUrl(st.website)} target="_blank" rel="noreferrer" className="ff-btn-secondary !py-1 !px-2.5 !text-xs">
                      <Globe className="h-3.5 w-3.5" /> Website
                    </a>
                  )}
                  {safeExternalUrl(st.linkedIn) && (
                    <a href={safeExternalUrl(st.linkedIn)} target="_blank" rel="noreferrer" className="ff-btn-secondary !py-1 !px-2.5 !text-xs">
                      <Linkedin className="h-3.5 w-3.5 text-sky-400" /> LinkedIn
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleRemove(st._id)}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-red-400 transition"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Database, Plus, Power, Trash2 } from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { EmptyState, LoadingState } from '../components/StateViews.jsx';
import { formatRelativeTime } from '../utils/formatters.js';

export function SourcesPage({ refreshKey }) {
  const [sources, setSources] = useState([]);
  const [category, setCategory] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    name: '',
    url: '',
    category: 'Global',
    sourceType: 'RSS',
    provider: 'rss',
    region: 'Global',
    reliabilityScore: 75,
  });

  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/sources', { params: { category } });
      setSources(res.data.items || []);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [category, refreshKey]);

  async function handleToggle(source) {
    try {
      await api.patch(`/sources/${source._id}`, { active: !source.active });
      setSources((prev) => prev.map((s) => (s._id === source._id ? { ...s, active: !s.active } : s)));
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  async function handleDelete(source) {
    try {
      await api.delete(`/sources/${source._id}`);
      setSources((prev) => prev.filter((s) => s._id !== source._id));
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    try {
      await api.post('/sources', form);
      setForm({
        name: '',
        url: '',
        category: 'Global',
        sourceType: 'RSS',
        provider: 'rss',
        region: 'Global',
        reliabilityScore: 75,
      });
      setShowAdd(false);
      load();
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Source Management</h1>
          <p className="mt-1 text-sm text-slate-400">
            Configure Indian, global, Google News RSS, VC announcement, and API discovery sources.
          </p>
        </div>
        <button type="button" onClick={() => setShowAdd((v) => !v)} className="ff-btn-primary !text-xs">
          <Plus className="h-4 w-4" /> Add Source
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} className="ff-card p-5 grid grid-cols-1 gap-3 md:grid-cols-3">
          <input
            required
            placeholder="Source name"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className="ff-input"
          />
          <input
            required
            type="url"
            placeholder="https://example.com/feed.xml"
            value={form.url}
            onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
            className="ff-input"
          />
          <select
            value={form.category}
            onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
            className="ff-input"
          >
            <option value="India">India</option>
            <option value="Global">Global</option>
            <option value="Google News">Google News</option>
            <option value="VC">VC</option>
            <option value="API">API</option>
          </select>
          <select
            value={form.region}
            onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))}
            className="ff-input"
          >
            <option value="India">Region: India</option>
            <option value="Global">Region: Global</option>
          </select>
          <input
            type="number"
            min="0"
            max="100"
            value={form.reliabilityScore}
            onChange={(e) => setForm((f) => ({ ...f, reliabilityScore: Number(e.target.value) }))}
            className="ff-input"
            placeholder="Reliability (0-100)"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="ff-btn-secondary !text-xs">
              Cancel
            </button>
            <button type="submit" className="ff-btn-primary !text-xs">
              Save Source
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        {['all', 'India', 'Global', 'Google News', 'VC', 'API'].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              category === cat
                ? 'border-accent/40 bg-accent/15 text-indigo-300'
                : 'border-border bg-surface text-slate-400 hover:text-white'
            }`}
          >
            {cat === 'all' ? 'All Sources' : cat}
          </button>
        ))}
      </div>

      {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</div>}

      {loading ? (
        <LoadingState />
      ) : sources.length === 0 ? (
        <EmptyState icon={Database} title="No sources found" description="Connect MongoDB to auto-seed default RSS, Google News, VC, and API sources." />
      ) : (
        <div className="ff-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-surface/60 text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Source</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Reliability</th>
                <th className="px-4 py-3 font-medium">Last Success</th>
                <th className="px-4 py-3 font-medium">Status / Error</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {sources.map((src) => (
                <tr key={src._id} className="hover:bg-elevated/30">
                  <td className="px-4 py-3">
                    <div className="font-medium text-white">{src.name}</div>
                    {src.requiresAuth && (
                      <div className="mt-0.5 text-[10px] text-amber-400">
                        Requires env var: {src.authEnvVar}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-300">{src.sourceType}</td>
                  <td className="px-4 py-3 text-slate-300">{src.category}</td>
                  <td className="px-4 py-3 text-slate-300 tabular-nums">{src.reliabilityScore}/100</td>
                  <td className="px-4 py-3 text-slate-400">{formatRelativeTime(src.lastSuccessfulScan)}</td>
                  <td className="px-4 py-3 max-w-xs">
                    {src.active ? (
                      src.lastError ? (
                        <span className="text-red-400 line-clamp-1" title={src.lastError}>
                          Error: {src.lastError}
                        </span>
                      ) : (
                        <span className="text-emerald-400">Active</span>
                      )
                    ) : (
                      <span className="text-slate-500">Inactive</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggle(src)}
                        className={`rounded-md border p-1.5 transition ${
                          src.active
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                            : 'border-border bg-surface text-slate-500 hover:text-slate-300'
                        }`}
                        title={src.active ? 'Disable source' : 'Enable source'}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(src)}
                        className="rounded-md border border-border bg-surface p-1.5 text-slate-500 hover:text-red-400"
                        title="Delete source"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Kanban, Plus, Trash2 } from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { EmptyState, LoadingState } from '../components/StateViews.jsx';
import { formatDate } from '../utils/formatters.js';

const STAGES = [
  'Discovered', 'Shortlisted', 'Contact Found', 'Outreach Drafted',
  'Contacted', 'Replied', 'Interview', 'Offer', 'Rejected', 'No Response',
];

export function ApplicationCrmPage() {
  const [items, setItems] = useState([]);
  const [startups, setStartups] = useState([]);
  const [stageFilter, setStageFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ startupId: '', stage: 'Shortlisted', notes: '' });

  async function load() {
    setLoading(true);
    try {
      const [aRes, fRes] = await Promise.all([
        api.get('/applications', { params: { stage: stageFilter } }),
        api.get('/funding', { params: { limit: 50 } }),
      ]);
      setItems(aRes.data.items || []);
      const seen = new Map();
      for (const ev of fRes.data.items || []) {
        if (ev.startup?._id && !seen.has(ev.startup._id)) seen.set(ev.startup._id, ev.startup);
      }
      const list = [...seen.values()];
      setStartups(list);
      if (!form.startupId && list[0]) setForm((f) => ({ ...f, startupId: list[0]._id }));
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [stageFilter]);

  async function handleCreate(e) {
    e.preventDefault();
    try {
      await api.post('/applications', form);
      setShowAdd(false);
      setForm((f) => ({ ...f, notes: '' }));
      load();
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    }
  }

  async function handleStageChange(id, stage) {
    try {
      await api.patch(`/applications/${id}`, { stage });
      load();
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    }
  }

  async function handleDelete(id) {
    try {
      await api.delete(`/applications/${id}`);
      setItems((prev) => prev.filter((a) => a._id !== id));
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Application CRM</h1>
          <p className="mt-1 text-sm text-slate-400">Track every startup &amp; application from discovery to offer.</p>
        </div>
        <button type="button" onClick={() => setShowAdd((v) => !v)} className="ff-btn-primary !text-xs">
          <Plus className="h-4 w-4" /> Track Application
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} className="ff-card p-4 grid grid-cols-1 gap-3 md:grid-cols-4">
          <select value={form.startupId} onChange={(e) => setForm((f) => ({ ...f, startupId: e.target.value }))} className="ff-input">
            {startups.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
          </select>
          <select value={form.stage} onChange={(e) => setForm((f) => ({ ...f, stage: e.target.value }))} className="ff-input">
            {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <input placeholder="Notes (optional)" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} className="ff-input" />
          <button type="submit" className="ff-btn-primary !text-xs">Add to CRM</button>
        </form>
      )}

      <div className="flex flex-wrap gap-1.5">
        {['all', ...STAGES].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStageFilter(s)}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
              stageFilter === s ? 'border-accent/40 bg-accent/15 text-indigo-300' : 'border-border bg-surface text-slate-400'
            }`}
          >
            {s === 'all' ? 'All' : s}
          </button>
        ))}
      </div>

      {msg && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-red-200">{msg.text}</div>}

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState icon={Kanban} title="No CRM applications yet" description="Track shortlisted startups and job openings here." />
      ) : (
        <div className="ff-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-surface/60 text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Company / Role</th>
                <th className="px-4 py-3 font-medium">Stage</th>
                <th className="px-4 py-3 font-medium">Contact</th>
                <th className="px-4 py-3 font-medium">Updated</th>
                <th className="px-4 py-3 font-medium">Notes</th>
                <th className="px-4 py-3 font-medium text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {items.map((a) => (
                <tr key={a._id}>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-white">{a.companyName}</div>
                    <div className="text-[11px] text-slate-400">{a.jobTitle || 'General Outreach'}</div>
                  </td>
                  <td className="px-4 py-3">
                    <select value={a.stage} onChange={(e) => handleStageChange(a._id, e.target.value)} className="ff-input !py-1 !px-2 !text-[11px]">
                      {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-slate-300">{a.contactId?.name || '—'}</td>
                  <td className="px-4 py-3 text-slate-400">{formatDate(a.updatedAt)}</td>
                  <td className="px-4 py-3 text-slate-400 max-w-xs truncate">{a.notes || '—'}</td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => handleDelete(a._id)} className="text-slate-500 hover:text-red-400">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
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

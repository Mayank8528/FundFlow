import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Linkedin, Mail, Plus, RefreshCw, Sparkles, Trash2, Users } from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { EmptyState, LoadingState } from '../components/StateViews.jsx';
import { safeExternalUrl } from '../utils/formatters.js';

export function ContactsPage() {
  const [contacts, setContacts] = useState([]);
  const [startups, setStartups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [discoverStartupId, setDiscoverStartupId] = useState('');
  const [discovering, setDiscovering] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [msg, setMsg] = useState(null);
  const [form, setForm] = useState({
    startupId: '',
    name: '',
    designation: '',
    roleType: 'founder',
    linkedInUrl: '',
    publicEmail: '',
    notes: '',
  });

  async function load() {
    setLoading(true);
    try {
      const [cRes, fRes] = await Promise.all([
        api.get('/contacts'),
        api.get('/funding', { params: { limit: 50 } }),
      ]);
      setContacts(cRes.data.items || []);
      const seen = new Map();
      for (const ev of fRes.data.items || []) {
        const s = ev.startup;
        if (s?._id && !seen.has(s._id)) seen.set(s._id, s);
      }
      const list = [...seen.values()];
      setStartups(list);
      if (!discoverStartupId && list[0]) setDiscoverStartupId(list[0]._id);
      if (!form.startupId && list[0]) setForm((f) => ({ ...f, startupId: list[0]._id }));
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleDiscover() {
    if (!discoverStartupId) return;
    setDiscovering(true);
    setMsg(null);
    try {
      const res = await api.post(`/contacts/discover/${discoverStartupId}`);
      setMsg({
        type: 'success',
        text: `Discovery finished for ${res.data.companyName}: ${res.data.contactsCreated} created, ${res.data.duplicatesMerged} duplicate(s) merged.`,
      });
      load();
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setDiscovering(false);
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    setMsg(null);
    try {
      await api.post('/contacts', form);
      setShowAdd(false);
      setForm((f) => ({ ...f, name: '', designation: '', linkedInUrl: '', publicEmail: '', notes: '' }));
      setMsg({ type: 'success', text: 'Contact added.' });
      load();
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    }
  }

  async function handleVerify(id, next) {
    try {
      await api.patch(`/contacts/${id}`, { verificationStatus: next });
      load();
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    }
  }

  async function handleDelete(id) {
    try {
      await api.delete(`/contacts/${id}`);
      setContacts((prev) => prev.filter((c) => c._id !== id));
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Contacts</h1>
          <p className="mt-1 text-sm text-slate-400">
            Founders, CTOs, engineering heads, hiring managers &amp; recruiters from permitted public sources.
          </p>
        </div>
        <button type="button" onClick={() => setShowAdd((v) => !v)} className="ff-btn-primary !text-xs">
          <Plus className="h-4 w-4" /> Add Contact
        </button>
      </div>

      {/* Discovery Bar */}
      <div className="ff-card p-4 flex flex-wrap items-center gap-3">
        <select value={discoverStartupId} onChange={(e) => setDiscoverStartupId(e.target.value)} className="ff-input flex-1 min-w-[200px] !text-xs">
          {startups.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
        </select>
        <button type="button" onClick={handleDiscover} disabled={discovering || !discoverStartupId} className="ff-btn-secondary !text-xs">
          <RefreshCw className={`h-3.5 w-3.5 ${discovering ? 'animate-spin' : ''}`} />
          {discovering ? 'Discovering...' : 'Discover Public Contacts'}
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} className="ff-card p-5 grid grid-cols-1 gap-3 md:grid-cols-3">
          <select value={form.startupId} onChange={(e) => setForm((f) => ({ ...f, startupId: e.target.value }))} className="ff-input">
            {startups.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
          </select>
          <input required placeholder="Full name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="ff-input" />
          <input placeholder="Designation (e.g. Co-Founder & CTO)" value={form.designation} onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))} className="ff-input" />
          <select value={form.roleType} onChange={(e) => setForm((f) => ({ ...f, roleType: e.target.value }))} className="ff-input">
            {['founder', 'cto', 'engineering_head', 'hiring_manager', 'recruiter', 'other'].map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <input type="url" placeholder="https://linkedin.com/in/..." value={form.linkedInUrl} onChange={(e) => setForm((f) => ({ ...f, linkedInUrl: e.target.value }))} className="ff-input" />
          <input type="email" placeholder="Public email (optional)" value={form.publicEmail} onChange={(e) => setForm((f) => ({ ...f, publicEmail: e.target.value }))} className="ff-input" />
          <div className="md:col-span-3 flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="ff-btn-secondary !text-xs">Cancel</button>
            <button type="submit" className="ff-btn-primary !text-xs">Save Contact</button>
          </div>
        </form>
      )}

      {msg && (
        <div className={`rounded-xl border p-3.5 text-sm ${msg.type === 'error' ? 'border-red-500/30 bg-red-500/10 text-red-200' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'}`}>
          {msg.text}
        </div>
      )}

      {loading ? (
        <LoadingState />
      ) : contacts.length === 0 ? (
        <EmptyState icon={Users} title="No contacts yet" description="Run public contact discovery on a tracked startup or add a verified contact manually." />
      ) : (
        <div className="ff-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-surface/60 text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Name &amp; Role</th>
                <th className="px-4 py-3 font-medium">Company</th>
                <th className="px-4 py-3 font-medium">Links</th>
                <th className="px-4 py-3 font-medium">Verification</th>
                <th className="px-4 py-3 font-medium">Source</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {contacts.map((c) => (
                <tr key={c._id} className="hover:bg-elevated/30">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-white">{c.name}</div>
                    <div className="text-[11px] text-slate-400">{c.designation || c.roleType}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-300">{c.companyName}</td>
                  <td className="px-4 py-3 space-x-2">
                    {safeExternalUrl(c.linkedInUrl) && (
                      <a href={safeExternalUrl(c.linkedInUrl)} target="_blank" rel="noreferrer" className="inline-flex text-sky-400 hover:text-sky-300">
                        <Linkedin className="h-3.5 w-3.5" />
                      </a>
                    )}
                    {c.publicEmail && (
                      <a href={`mailto:${c.publicEmail}`} className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300" title={c.publicEmail}>
                        <Mail className="h-3.5 w-3.5" />
                      </a>
                    )}
                    {!c.linkedInUrl && !c.publicEmail && <span className="text-slate-500">Not listed</span>}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={c.verificationStatus}
                      onChange={(e) => handleVerify(c._id, e.target.value)}
                      className="ff-input !py-1 !px-2 !text-[11px]"
                    >
                      <option value="Verified">Verified</option>
                      <option value="Unverified">Unverified</option>
                      <option value="Needs Review">Needs Review</option>
                    </select>
                  </td>
                  <td className="px-4 py-3 text-slate-400">
                    {safeExternalUrl(c.sourceUrl) ? (
                      <a href={safeExternalUrl(c.sourceUrl)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-indigo-300">
                        {c.sourceName} <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      c.sourceName
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <Link
                        to={`/outreach-generator?contactId=${c._id}`}
                        className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-1 text-[11px] text-indigo-300 hover:bg-indigo-500/20"
                        title="Generate personalized email"
                      >
                        <Sparkles className="h-3 w-3" /> Generate Email
                      </Link>
                      <button type="button" onClick={() => handleDelete(c._id)} className="text-slate-500 hover:text-red-400">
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

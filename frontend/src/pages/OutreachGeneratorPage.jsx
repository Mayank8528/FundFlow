import React, { useEffect, useState } from 'react';
import { CheckCircle2, Copy, MessageSquare, Send, Sparkles } from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { LoadingState } from '../components/StateViews.jsx';

export function OutreachGeneratorPage() {
  const [contacts, setContacts] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [msg, setMsg] = useState(null);
  const [form, setForm] = useState({
    contactId: '',
    channel: 'linkedin_connection',
    messageType: 'initial',
    approachTag: 'funding_first_mover',
  });
  const [editing, setEditing] = useState({});

  async function load() {
    setLoading(true);
    try {
      const [cRes, mRes] = await Promise.all([api.get('/contacts'), api.get('/outreach')]);
      const cList = cRes.data.items || [];
      setContacts(cList);
      setMessages(mRes.data.items || []);
      if (!form.contactId && cList[0]) setForm((f) => ({ ...f, contactId: cList[0]._id }));
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleGenerate(e) {
    e.preventDefault();
    const contact = contacts.find((c) => c._id === form.contactId);
    if (!contact) return;
    setGenerating(true);
    setMsg(null);
    try {
      await api.post('/outreach/generate', {
        startupId: contact.startupId?._id || contact.startupId,
        contactId: contact._id,
        channel: form.channel,
        messageType: form.messageType,
        approachTag: form.approachTag,
      });
      setMsg({ type: 'success', text: 'Draft generated. Review, edit, and approve explicitly before sending.' });
      load();
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setGenerating(false);
    }
  }

  async function handleSaveEdit(m) {
    const draft = editing[m._id];
    if (!draft) return;
    try {
      await api.patch(`/outreach/${m._id}`, draft);
      setMsg({ type: 'success', text: 'Draft saved (re-approve required before sending).' });
      load();
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    }
  }

  async function handleApprove(id) {
    try {
      await api.post(`/outreach/${id}/approve`, { approved: true });
      load();
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    }
  }

  async function handleSend(id) {
    try {
      await api.post(`/outreach/${id}/send`);
      setMsg({ type: 'success', text: 'Approved email sent and 3-day / 7-day follow-up reminders scheduled.' });
      load();
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    }
  }

  async function handleReplied(id) {
    try {
      const res = await api.post(`/outreach/${id}/replied`);
      setMsg({ type: 'success', text: `Marked replied — cancelled ${res.data.cancelledFollowUps || 0} pending follow-up(s).` });
      load();
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    }
  }

  if (loading) return <LoadingState label="Loading Outreach Generator..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">AI Outreach Generator</h1>
        <p className="mt-1 text-sm text-slate-400">
          Generate personalized drafts via Gemini. Nothing is ever sent without your explicit approval.
        </p>
      </div>

      <form onSubmit={handleGenerate} className="ff-card p-5 grid grid-cols-1 gap-3 md:grid-cols-4">
        <select value={form.contactId} onChange={(e) => setForm((f) => ({ ...f, contactId: e.target.value }))} className="ff-input">
          {contacts.length === 0 && <option value="">No contacts yet — add one in Contacts</option>}
          {contacts.map((c) => <option key={c._id} value={c._id}>{c.name} — {c.companyName}</option>)}
        </select>
        <select value={form.channel} onChange={(e) => setForm((f) => ({ ...f, channel: e.target.value }))} className="ff-input">
          <option value="linkedin_connection">LinkedIn Connection (&lt;300 chars)</option>
          <option value="linkedin_followup">LinkedIn Follow-Up</option>
          <option value="email">Cold Email</option>
          <option value="email_followup">Email Follow-Up</option>
        </select>
        <select value={form.approachTag} onChange={(e) => setForm((f) => ({ ...f, approachTag: e.target.value }))} className="ff-input">
          <option value="funding_first_mover">Funding First-Mover</option>
          <option value="role_specific">Specific Role Match</option>
          <option value="technical_curiosity">Technical / Product Hook</option>
        </select>
        <button type="submit" disabled={generating || !form.contactId} className="ff-btn-primary">
          <Sparkles className="h-4 w-4" /> {generating ? 'Generating...' : 'Generate Draft'}
        </button>
      </form>

      {msg && (
        <div className={`rounded-xl border p-3.5 text-sm ${msg.type === 'error' ? 'border-red-500/30 bg-red-500/10 text-red-200' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'}`}>
          {msg.text}
        </div>
      )}

      <div className="space-y-4">
        {messages.map((m) => {
          const val = editing[m._id] || { subject: m.subject, body: m.body };
          const isEmail = ['email', 'email_followup'].includes(m.channel);
          return (
            <div key={m._id} className="ff-card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-white">{m.contactId?.name || 'Contact'}</span>
                  <span className="text-slate-400 text-xs"> @ {m.startupId?.name || 'Startup'} • {m.channel} • {m.generatedBy}</span>
                </div>
                <span className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                  m.approvalStatus === 'sent' ? 'bg-emerald-500/15 text-emerald-400'
                  : m.approvalStatus === 'approved' ? 'bg-sky-500/15 text-sky-400'
                  : 'bg-amber-500/15 text-amber-300'
                }`}>
                  {m.approvalStatus}{m.repliedAt ? ' • Replied' : ''}
                </span>
              </div>

              {isEmail && (
                <input
                  value={val.subject}
                  disabled={m.approvalStatus === 'sent'}
                  onChange={(e) => setEditing((ed) => ({ ...ed, [m._id]: { ...val, subject: e.target.value } }))}
                  className="ff-input w-full text-xs"
                  placeholder="Subject"
                />
              )}
              <textarea
                rows={4}
                disabled={m.approvalStatus === 'sent'}
                value={val.body}
                onChange={(e) => setEditing((ed) => ({ ...ed, [m._id]: { ...val, body: e.target.value } }))}
                className="ff-input w-full text-xs"
              />

              <div className="flex flex-wrap items-center gap-2">
                {m.approvalStatus !== 'sent' && (
                  <>
                    <button type="button" onClick={() => handleSaveEdit(m)} className="ff-btn-secondary !py-1.5 !text-xs">Save Edit</button>
                    {m.approvalStatus !== 'approved' && (
                      <button type="button" onClick={() => handleApprove(m._id)} className="ff-btn-secondary !py-1.5 !text-xs !border-emerald-500/40 !text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                      </button>
                    )}
                    {isEmail && m.approvalStatus === 'approved' && (
                      <button type="button" onClick={() => handleSend(m._id)} className="ff-btn-primary !py-1.5 !text-xs">
                        <Send className="h-3.5 w-3.5" /> Send Approved Email
                      </button>
                    )}
                  </>
                )}
                <button
                  type="button"
                  onClick={() => { navigator.clipboard?.writeText(val.body); setMsg({ type: 'success', text: 'Copied draft to clipboard.' }); }}
                  className="ff-btn-secondary !py-1.5 !text-xs"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy
                </button>
                {!m.repliedAt && m.approvalStatus === 'sent' && (
                  <button type="button" onClick={() => handleReplied(m._id)} className="ff-btn-secondary !py-1.5 !text-xs !text-sky-300">
                    <MessageSquare className="h-3.5 w-3.5" /> Mark Replied
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

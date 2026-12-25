import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Copy,
  FileText,
  Mail,
  MessageSquare,
  Paperclip,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { LoadingState } from '../components/StateViews.jsx';

export function OutreachGeneratorPage() {
  const [searchParams] = useSearchParams();
  const [contacts, setContacts] = useState([]);
  const [resumes, setResumes] = useState([]);
  const [messages, setMessages] = useState([]);
  const [gmailStatus, setGmailStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState(null);
  const [form, setForm] = useState({
    contactId: searchParams.get('contactId') || '',
    resumeId: '',
    channel: searchParams.get('contactId') ? 'email' : 'linkedin_connection',
    messageType: 'initial',
    approachTag: 'funding_first_mover',
  });
  const [editing, setEditing] = useState({});
  const [previewSend, setPreviewSend] = useState(null);
  const [attachResume, setAttachResume] = useState(false);
  const [selectedSendResumeId, setSelectedSendResumeId] = useState('');

  async function load() {
    setLoading(true);
    try {
      const [cRes, mRes, rRes, gRes] = await Promise.all([
        api.get('/contacts'),
        api.get('/outreach'),
        api.get('/resumes').catch(() => ({ data: { items: [] } })),
        api.get('/gmail/status').catch(() => ({ data: null })),
      ]);
      const cList = cRes.data.items || [];
      const rList = rRes.data.items || [];
      setContacts(cList);
      setMessages(mRes.data.items || []);
      setResumes(rList);
      if (gRes.data) setGmailStatus(gRes.data);
      const paramContactId = searchParams.get('contactId');
      setForm((f) => ({
        ...f,
        contactId: paramContactId && cList.some((c) => c._id === paramContactId)
          ? paramContactId
          : f.contactId || cList[0]?._id || '',
        resumeId: f.resumeId || rList.find((r) => r.isDefault)?._id || rList[0]?._id || '',
      }));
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
        resumeId: form.resumeId || null,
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
      setEditing((ed) => {
        const next = { ...ed };
        delete next[m._id];
        return next;
      });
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

  function openSendPreview(m) {
    const defaultResumeId = m.resumeId?._id || m.resumeId || resumes.find((r) => r.isDefault)?._id || '';
    const rObj = resumes.find((r) => r._id === defaultResumeId);
    setSelectedSendResumeId(defaultResumeId);
    setAttachResume(Boolean(gmailStatus?.status === 'connected' && rObj?.fileMeta?.originalName));
    setPreviewSend(m);
  }

  async function handleConfirmSend() {
    if (!previewSend) return;
    setSending(true);
    setMsg(null);
    try {
      const res = await api.post(`/outreach/${previewSend._id}/send`, {
        attachResume: attachResume && Boolean(selectedSendResumeId),
        resumeId: selectedSendResumeId || null,
      });
      const provider = res.data?.message?.deliveryProvider === 'gmail_api' ? 'Gmail API' : 'configured alert email';
      setMsg({
        type: 'success',
        text: `Approved email sent via ${provider}. CRM updated and 3-day / 7-day follow-up reminders scheduled.`,
      });
      setPreviewSend(null);
      load();
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setSending(false);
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

  const gmailConnected = gmailStatus?.status === 'connected';
  const sendResumeObj = resumes.find((r) => r._id === selectedSendResumeId);
  const canAttachSelected = Boolean(gmailConnected && sendResumeObj?.fileMeta?.originalName);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">AI Outreach Generator</h1>
          <p className="mt-1 text-sm text-slate-400">
            Generate personalized drafts via Gemini. Nothing is ever sent without your explicit approval and confirmation.
          </p>
        </div>
        <Link
          to="/settings"
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
            gmailConnected
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-border bg-card text-slate-300 hover:border-indigo-500/40'
          }`}
        >
          <Mail className="h-3.5 w-3.5" />
          {gmailConnected ? `Gmail Connected: ${gmailStatus.connectedEmail}` : 'Connect Gmail in Settings'}
        </Link>
      </div>

      <form onSubmit={handleGenerate} className="ff-card p-5 grid grid-cols-1 gap-3 md:grid-cols-5">
        <select value={form.contactId} onChange={(e) => setForm((f) => ({ ...f, contactId: e.target.value }))} className="ff-input">
          {contacts.length === 0 && <option value="">No contacts yet — add one in Contacts</option>}
          {contacts.map((c) => <option key={c._id} value={c._id}>{c.name} — {c.companyName}</option>)}
        </select>
        <select value={form.resumeId} onChange={(e) => setForm((f) => ({ ...f, resumeId: e.target.value }))} className="ff-input">
          <option value="">Default Resume / Profile</option>
          {resumes.map((r) => (
            <option key={r._id} value={r._id}>
              {r.name} ({r.versionTag}){r.isDefault ? ' ★' : ''}
            </option>
          ))}
        </select>
        <select value={form.channel} onChange={(e) => setForm((f) => ({ ...f, channel: e.target.value }))} className="ff-input">
          <option value="linkedin_connection">LinkedIn Connection (&lt;300 chars)</option>
          <option value="linkedin_followup">LinkedIn Follow-Up</option>
          <option value="email">Personalized Email</option>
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
          const hasUnsaved = Boolean(editing[m._id]);
          return (
            <div key={m._id} className="ff-card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm">
                  <span className="font-semibold text-white">{m.contactId?.name || 'Contact'}</span>
                  <span className="text-slate-400 text-xs">
                    {' '}@ {m.startupId?.name || 'Startup'} • {m.channel} • {m.generatedBy}
                    {m.resumeId?.name ? ` • Resume: ${m.resumeId.name}` : ''}
                  </span>
                </div>
                <span className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                  m.approvalStatus === 'sent' ? 'bg-emerald-500/15 text-emerald-400'
                  : m.approvalStatus === 'approved' ? 'bg-sky-500/15 text-sky-400'
                  : 'bg-amber-500/15 text-amber-300'
                }`}>
                  {m.approvalStatus}{m.repliedAt ? ' • Replied' : ''}
                </span>
              </div>

              {m.approvalStatus === 'sent' && (m.deliveryProvider || m.gmailMessageId) && (
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                  <span>Provider: <code className="text-emerald-300">{m.deliveryProvider || 'email'}</code></span>
                  {m.gmailMessageId && <span>Gmail Msg ID: <code className="text-slate-300">{m.gmailMessageId}</code></span>}
                  {m.gmailThreadId && <span>Thread ID: <code className="text-slate-300">{m.gmailThreadId}</code></span>}
                </div>
              )}

              {m.lastError && m.approvalStatus !== 'sent' && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  Last send error: {m.lastError}
                </div>
              )}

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
                    <button type="button" onClick={() => handleSaveEdit(m)} disabled={!hasUnsaved} className="ff-btn-secondary !py-1.5 !text-xs disabled:opacity-50">
                      Save Edit
                    </button>
                    {m.approvalStatus !== 'approved' && (
                      <button type="button" onClick={() => handleApprove(m._id)} disabled={hasUnsaved} className="ff-btn-secondary !py-1.5 !text-xs !border-emerald-500/40 !text-emerald-300 disabled:opacity-50">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                      </button>
                    )}
                    {isEmail && m.approvalStatus === 'approved' && (
                      <button type="button" onClick={() => openSendPreview(m)} className="ff-btn-primary !py-1.5 !text-xs">
                        <Send className="h-3.5 w-3.5" /> Preview &amp; Send Email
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

      {/* Explicit Send Preview & Confirmation Modal */}
      {previewSend && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-white">Confirm &amp; Send Outreach Email</h2>
                <p className="text-xs text-slate-400">
                  Review every detail carefully. Emails are sent only after you click Confirm &amp; Send.
                </p>
              </div>
              <button type="button" onClick={() => setPreviewSend(null)} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl border border-border bg-surface p-4 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">To:</span>
                <span className="font-medium text-white">
                  {previewSend.contactId?.name} &lt;{previewSend.contactId?.publicEmail || 'missing email'}&gt;
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Via:</span>
                <span className={gmailConnected ? 'text-emerald-300 font-medium' : 'text-amber-300 font-medium'}>
                  {gmailConnected ? `Gmail OAuth (${gmailStatus.connectedEmail})` : 'Fallback Alert Email Provider (Brevo/SMTP)'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Subject:</span>
                <span className="font-medium text-white text-right">{previewSend.subject}</span>
              </div>
              <div className="pt-2 mt-2 border-t border-border whitespace-pre-line text-slate-200 max-h-56 overflow-y-auto">
                {previewSend.body}
              </div>
            </div>

            {/* Optional Resume Attachment */}
            <div className="rounded-xl border border-border bg-surface p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={attachResume}
                    disabled={!canAttachSelected}
                    onChange={(e) => setAttachResume(e.target.checked)}
                    className="rounded border-border bg-card text-accent"
                  />
                  <Paperclip className="h-3.5 w-3.5 text-indigo-400" />
                  Attach Resume File (PDF/DOCX)
                </label>
                <select
                  value={selectedSendResumeId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedSendResumeId(nextId);
                    const nextObj = resumes.find((r) => r._id === nextId);
                    if (!nextObj?.fileMeta?.originalName) setAttachResume(false);
                  }}
                  className="ff-input !py-1 !text-xs"
                >
                  <option value="">No resume selected</option>
                  {resumes.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.name} {r.fileMeta?.originalName ? `(${r.fileMeta.originalName})` : '(no file)'}
                    </option>
                  ))}
                </select>
              </div>
              {!gmailConnected && (
                <p className="text-[11px] text-amber-300">
                  Connect Gmail in Settings to enable resume attachments and Gmail thread reply tracking.
                </p>
              )}
              {gmailConnected && selectedSendResumeId && !sendResumeObj?.fileMeta?.originalName && (
                <p className="text-[11px] text-slate-400 flex items-center gap-1">
                  <FileText className="h-3 w-3" /> Selected resume version has no uploaded PDF/DOCX file.
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPreviewSend(null)} disabled={sending} className="ff-btn-secondary !text-xs">
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSend}
                disabled={sending || !previewSend.contactId?.publicEmail}
                className="ff-btn-primary !text-xs disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sending ? 'Sending...' : 'Confirm & Send Email'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

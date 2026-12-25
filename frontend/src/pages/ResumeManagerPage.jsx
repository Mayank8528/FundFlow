import React, { useEffect, useState } from 'react';
import { FileText, Plus, Sparkles, Trash2 } from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { EmptyState, LoadingState } from '../components/StateViews.jsx';

export function ResumeManagerPage() {
  const [resumes, setResumes] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [msg, setMsg] = useState(null);
  const [form, setForm] = useState({
    name: '',
    versionTag: 'v1',
    targetRolesText: 'Backend Developer, SDE',
    skillsText: '',
    projectsText: '',
    summary: '',
    isDefault: true,
  });

  async function load() {
    setLoading(true);
    try {
      const [rRes, jRes] = await Promise.all([api.get('/resumes'), api.get('/jobs', { params: { limit: 30 } })]);
      setResumes(rRes.data.items || []);
      const jList = jRes.data.items || [];
      setJobs(jList);
      if (!selectedJobId && jList[0]) setSelectedJobId(jList[0]._id);
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    try {
      await api.post('/resumes', {
        name: form.name,
        versionTag: form.versionTag,
        targetRoles: form.targetRolesText.split(',').map((s) => s.trim()).filter(Boolean),
        skills: form.skillsText.split(',').map((s) => s.trim()).filter(Boolean),
        projects: form.projectsText.split('|').map((s) => s.trim()).filter(Boolean),
        summary: form.summary,
        isDefault: form.isDefault,
      });
      setShowAdd(false);
      setForm({ name: '', versionTag: 'v1', targetRolesText: 'Backend Developer, SDE', skillsText: '', projectsText: '', summary: '', isDefault: false });
      load();
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    }
  }

  async function handleAnalyze() {
    if (!selectedJobId) return;
    setAnalyzing(true);
    setMsg(null);
    try {
      const res = await api.post(`/resumes/analyze/${selectedJobId}`);
      setAnalysis(res.data.analysis);
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleDelete(id) {
    try {
      await api.delete(`/resumes/${id}`);
      setResumes((prev) => prev.filter((r) => r._id !== id));
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Resume Manager</h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage resume versions and get honest Gemini JD recommendations (never invents experience).
          </p>
        </div>
        <button type="button" onClick={() => setShowAdd((v) => !v)} className="ff-btn-primary !text-xs">
          <Plus className="h-4 w-4" /> Add Resume Version
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} className="ff-card p-5 space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <input required placeholder="Name (e.g. Backend Node.js Resume)" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="ff-input" />
            <input placeholder="Version tag (e.g. v2-backend)" value={form.versionTag} onChange={(e) => setForm((f) => ({ ...f, versionTag: e.target.value }))} className="ff-input" />
            <input placeholder="Target roles (comma-separated)" value={form.targetRolesText} onChange={(e) => setForm((f) => ({ ...f, targetRolesText: e.target.value }))} className="ff-input" />
          </div>
          <input placeholder="Skills (comma-separated)" value={form.skillsText} onChange={(e) => setForm((f) => ({ ...f, skillsText: e.target.value }))} className="ff-input w-full" />
          <input placeholder="Projects (pipe | separated)" value={form.projectsText} onChange={(e) => setForm((f) => ({ ...f, projectsText: e.target.value }))} className="ff-input w-full" />
          <textarea rows={2} placeholder="Brief summary of real experience & focus" value={form.summary} onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))} className="ff-input w-full" />
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300">
              <input type="checkbox" checked={form.isDefault} onChange={(e) => setForm((f) => ({ ...f, isDefault: e.target.checked }))} />
              Set as default resume
            </label>
            <button type="submit" className="ff-btn-primary !text-xs">Save Version</button>
          </div>
        </form>
      )}

      {/* JD Analyzer */}
      <div className="ff-card p-4 flex flex-wrap items-center gap-3">
        <select value={selectedJobId} onChange={(e) => setSelectedJobId(e.target.value)} className="ff-input flex-1 min-w-[220px] !text-xs">
          {jobs.map((j) => <option key={j._id} value={j._id}>{j.jobTitle} — {j.companyName}</option>)}
        </select>
        <button type="button" onClick={handleAnalyze} disabled={analyzing || !selectedJobId || resumes.length === 0} className="ff-btn-primary !text-xs">
          <Sparkles className="h-3.5 w-3.5" /> {analyzing ? 'Analyzing...' : 'Recommend Best Resume'}
        </button>
      </div>

      {analysis && (
        <div className="ff-card p-5 border-indigo-500/30 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-white">Recommended: {analysis.recommendedResumeName}</span>
            <span className="font-mono font-bold text-emerald-400">Score: {analysis.matchScore}/100 ({analysis.method})</span>
          </div>
          <p className="text-slate-300">{analysis.rationale}</p>
          <div className="text-emerald-300"><strong>Matching:</strong> {(analysis.matchingSkills || []).join(', ') || 'None'}</div>
          <div className="text-amber-300"><strong>Missing:</strong> {(analysis.missingSkills || []).join(', ') || 'None'}</div>
          <ul className="list-disc pl-5 text-slate-300 space-y-1">
            {(analysis.improvementSuggestions || []).map((s, i) => <li key={i}>{s}</li>)}
          </ul>
        </div>
      )}

      {msg && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-red-200">{msg.text}</div>}

      {loading ? (
        <LoadingState />
      ) : resumes.length === 0 ? (
        <EmptyState icon={FileText} title="No resume versions yet" description="Add one or more real resume versions to unlock JD analysis and outreach personalization." />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {resumes.map((r) => (
            <div key={r._id} className="ff-card p-5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-white">{r.name} <span className="text-xs text-slate-400">({r.versionTag})</span></h3>
                  {r.isDefault && <span className="text-[10px] font-semibold uppercase text-emerald-400">Default</span>}
                </div>
                <button type="button" onClick={() => handleDelete(r._id)} className="text-slate-500 hover:text-red-400">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="text-xs text-slate-300">{r.summary || 'No summary'}</p>
              <div className="flex flex-wrap gap-1.5">
                {(r.skills || []).map((s) => (
                  <span key={s} className="rounded border border-border bg-surface px-2 py-0.5 text-[11px] text-slate-300">{s}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

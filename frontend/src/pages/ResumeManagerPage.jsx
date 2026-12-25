import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  GitCompare,
  Plus,
  Sparkles,
  Star,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { EmptyState, LoadingState } from '../components/StateViews.jsx';
import { formatDate } from '../utils/formatters.js';

function emptyParsedData() {
  return {
    personal: { fullName: '', email: '', phone: '', location: '', linkedIn: '', github: '', portfolio: '' },
    education: [],
    technicalSkills: { languages: [], frameworks: [], databases: [], developerTools: [], cloud: [], other: [] },
    experience: [],
    projects: [],
    additional: { certifications: [], achievements: [], hackathons: [], leadership: [] },
  };
}

function csvToArr(str) {
  return String(str || '').split(',').map((s) => s.trim()).filter(Boolean);
}

export function ResumeManagerPage() {
  const [resumes, setResumes] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState(null);

  // Upload state
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadMeta, setUploadMeta] = useState({ name: '', versionTag: 'v1', targetRoles: '' });
  const fileInputRef = useRef(null);

  // Review modal/panel state
  const [reviewDoc, setReviewDoc] = useState(null);
  const [reviewDraft, setReviewDraft] = useState(null);
  const [syncToProfile, setSyncToProfile] = useState(true);
  const [confirming, setConfirming] = useState(false);

  // Manual add toggle
  const [showManual, setShowManual] = useState(false);
  const [manualForm, setManualForm] = useState({
    name: '',
    versionTag: 'v1',
    targetRolesText: 'Backend Developer, SDE',
    skillsText: '',
    projectsText: '',
    summary: '',
    isDefault: false,
  });

  // Delete confirmation & Compare state
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [compareIds, setCompareIds] = useState([]);
  const [comparison, setComparison] = useState(null);

  async function load() {
    setLoading(true);
    try {
      const [rRes, jRes] = await Promise.all([api.get('/resumes'), api.get('/jobs', { params: { limit: 40 } })]);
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

  function openReview(doc) {
    const pd = doc.parsedData || emptyParsedData();
    const ts = pd.technicalSkills || {};
    const add = pd.additional || {};
    setReviewDoc(doc);
    setReviewDraft({
      name: doc.name || '',
      versionTag: doc.versionTag || 'v1',
      targetRolesText: (doc.targetRoles || []).join(', '),
      summary: doc.summary || '',
      isDefault: Boolean(doc.isDefault),
      personal: {
        fullName: pd.personal?.fullName || '',
        email: pd.personal?.email || '',
        phone: pd.personal?.phone || '',
        location: pd.personal?.location || '',
        linkedIn: pd.personal?.linkedIn || '',
        github: pd.personal?.github || '',
        portfolio: pd.personal?.portfolio || '',
      },
      languagesText: (ts.languages || []).join(', '),
      frameworksText: (ts.frameworks || []).join(', '),
      databasesText: (ts.databases || []).join(', '),
      developerToolsText: (ts.developerTools || []).join(', '),
      cloudText: (ts.cloud || []).join(', '),
      otherSkillsText: (ts.other || []).join(', '),
      education: pd.education || [],
      experience: pd.experience || [],
      projects: pd.projects || [],
      certificationsText: (add.certifications || []).join(', '),
      achievementsText: (add.achievements || []).join(', '),
      hackathonsText: (add.hackathons || []).join(', '),
      leadershipText: (add.leadership || []).join(', '),
    });
  }

  async function uploadFile(file) {
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.docx')) {
      setMsg({ type: 'error', text: 'Unsupported file format. Upload a PDF or DOCX resume.' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMsg({ type: 'error', text: 'File exceeds the 5 MB size limit.' });
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    if (uploadMeta.name.trim()) formData.append('name', uploadMeta.name.trim());
    if (uploadMeta.versionTag.trim()) formData.append('versionTag', uploadMeta.versionTag.trim());
    if (uploadMeta.targetRoles.trim()) formData.append('targetRoles', uploadMeta.targetRoles.trim());

    setUploading(true);
    setUploadProgress(0);
    setMsg(null);
    try {
      const res = await api.post('/resumes/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) setUploadProgress(Math.round((evt.loaded / evt.total) * 100));
        },
      });
      setUploadProgress(100);
      setUploadMeta({ name: '', versionTag: 'v1', targetRoles: '' });
      const uploadedDoc = res.data.resume;
      setMsg({
        type: res.data.warning ? 'info' : 'success',
        text: res.data.warning || 'Resume uploaded and parsed! Review extracted fields below before confirming.',
      });
      openReview(uploadedDoc);
      load();
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err, 'Failed to upload resume.') });
    } finally {
      setUploading(false);
    }
  }

  async function handleConfirmReview(e) {
    e.preventDefault();
    if (!reviewDoc || !reviewDraft) return;
    setConfirming(true);
    setMsg(null);
    try {
      const parsedData = {
        personal: reviewDraft.personal,
        education: reviewDraft.education,
        technicalSkills: {
          languages: csvToArr(reviewDraft.languagesText),
          frameworks: csvToArr(reviewDraft.frameworksText),
          databases: csvToArr(reviewDraft.databasesText),
          developerTools: csvToArr(reviewDraft.developerToolsText),
          cloud: csvToArr(reviewDraft.cloudText),
          other: csvToArr(reviewDraft.otherSkillsText),
        },
        experience: reviewDraft.experience,
        projects: reviewDraft.projects,
        additional: {
          certifications: csvToArr(reviewDraft.certificationsText),
          achievements: csvToArr(reviewDraft.achievementsText),
          hackathons: csvToArr(reviewDraft.hackathonsText),
          leadership: csvToArr(reviewDraft.leadershipText),
        },
      };
      const res = await api.post(`/resumes/${reviewDoc._id}/confirm`, {
        name: reviewDraft.name,
        versionTag: reviewDraft.versionTag,
        targetRoles: csvToArr(reviewDraft.targetRolesText),
        summary: reviewDraft.summary,
        isDefault: reviewDraft.isDefault,
        parsedData,
        syncToProfile,
      });
      setReviewDoc(null);
      setReviewDraft(null);
      setMsg({
        type: 'success',
        text: `Resume verified and saved!${res.data.profileUpdated ? ' Verified skills synced to Candidate Profile.' : ''}`,
      });
      load();
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setConfirming(false);
    }
  }

  async function handleManualCreate(e) {
    e.preventDefault();
    try {
      await api.post('/resumes', {
        name: manualForm.name,
        versionTag: manualForm.versionTag,
        targetRoles: csvToArr(manualForm.targetRolesText),
        skills: csvToArr(manualForm.skillsText),
        projects: manualForm.projectsText.split('|').map((s) => s.trim()).filter(Boolean),
        summary: manualForm.summary,
        isDefault: manualForm.isDefault,
      });
      setShowManual(false);
      setManualForm({ name: '', versionTag: 'v1', targetRolesText: 'Backend Developer, SDE', skillsText: '', projectsText: '', summary: '', isDefault: false });
      load();
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    }
  }

  async function handleSetDefault(id) {
    try {
      await api.patch(`/resumes/${id}`, { isDefault: true });
      load();
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    }
  }

  async function handleDelete(id) {
    try {
      await api.delete(`/resumes/${id}`);
      setConfirmDeleteId(null);
      setCompareIds((prev) => prev.filter((x) => x !== id));
      if (reviewDoc?._id === id) setReviewDoc(null);
      setResumes((prev) => prev.filter((r) => r._id !== id));
      setMsg({ type: 'success', text: 'Resume version deleted safely (CRM applications & outreach preserved).' });
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    }
  }

  async function handleCompare() {
    if (compareIds.length !== 2) return;
    try {
      const res = await api.post('/resumes/compare', { resumeIds: compareIds });
      setComparison(res.data.comparison);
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

  function toggleCompare(id) {
    setComparison(null);
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Resume Manager</h1>
          <p className="mt-1 text-sm text-slate-400">
            Upload PDF/DOCX resumes, review parsed details before saving, compare versions, and match against JDs.
          </p>
        </div>
        <button type="button" onClick={() => setShowManual((v) => !v)} className="ff-btn-secondary !text-xs">
          <Plus className="h-4 w-4" /> Add Manually
        </button>
      </div>

      {/* Upload Dropzone */}
      <div className="ff-card p-5 space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <input
            placeholder="Resume title (e.g. Backend Node.js Resume)"
            value={uploadMeta.name}
            onChange={(e) => setUploadMeta((m) => ({ ...m, name: e.target.value }))}
            className="ff-input !text-xs"
          />
          <input
            placeholder="Version tag (e.g. v2-backend)"
            value={uploadMeta.versionTag}
            onChange={(e) => setUploadMeta((m) => ({ ...m, versionTag: e.target.value }))}
            className="ff-input !text-xs"
          />
          <input
            placeholder="Target roles (comma-separated)"
            value={uploadMeta.targetRoles}
            onChange={(e) => setUploadMeta((m) => ({ ...m, targetRoles: e.target.value }))}
            className="ff-input !text-xs"
          />
        </div>

        <div
          onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            const f = e.dataTransfer.files?.[0];
            if (f) uploadFile(f);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition ${
            dragActive ? 'border-accent bg-accent/10' : 'border-border bg-surface hover:border-slate-600'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) uploadFile(f);
              e.target.value = '';
            }}
          />
          <UploadCloud className="h-8 w-8 text-indigo-400" />
          <p className="mt-2 text-sm font-medium text-white">
            {uploading ? `Uploading & parsing... ${uploadProgress}%` : 'Drop PDF or DOCX resume here, or click to browse'}
          </p>
          <p className="mt-1 text-xs text-slate-500">Max 5 MB • Stored privately in MongoDB • Reviewed before verifying</p>
          {uploading && (
            <div className="mt-3 h-1.5 w-64 overflow-hidden rounded-full bg-canvas">
              <div className="h-full rounded-full bg-indigo-500 transition-all" style={{ width: `${uploadProgress}%` }} />
            </div>
          )}
        </div>
      </div>

      {msg && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3.5 text-sm ${
            msg.type === 'error'
              ? 'border-red-500/30 bg-red-500/10 text-red-200'
              : msg.type === 'info'
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          {msg.type === 'error' ? <AlertTriangle className="h-4 w-4 shrink-0" /> : <CheckCircle2 className="h-4 w-4 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Structured Review & Edit Panel */}
      {reviewDoc && reviewDraft && (
        <form onSubmit={handleConfirmReview} className="ff-card border-indigo-500/40 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <h2 className="text-base font-semibold text-white">Review Parsed Resume Before Saving</h2>
              <p className="text-xs text-slate-400">
                Status: <strong className="text-amber-300">{reviewDoc.parseStatus}</strong> • Method: {reviewDoc.parseMethod}. Correct or remove any inaccurate extracted fields.
              </p>
            </div>
            <button type="button" onClick={() => setReviewDoc(null)} className="ff-btn-secondary !py-1 !px-2.5 !text-xs">Close</button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <input required placeholder="Resume Title" value={reviewDraft.name} onChange={(e) => setReviewDraft((d) => ({ ...d, name: e.target.value }))} className="ff-input !text-xs" />
            <input placeholder="Version Tag" value={reviewDraft.versionTag} onChange={(e) => setReviewDraft((d) => ({ ...d, versionTag: e.target.value }))} className="ff-input !text-xs" />
            <input placeholder="Target Roles" value={reviewDraft.targetRolesText} onChange={(e) => setReviewDraft((d) => ({ ...d, targetRolesText: e.target.value }))} className="ff-input !text-xs" />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[['fullName', 'Full Name'], ['email', 'Email'], ['phone', 'Phone'], ['location', 'Location'], ['linkedIn', 'LinkedIn URL'], ['github', 'GitHub URL']].map(([field, label]) => (
              <div key={field}>
                <label className="text-[11px] text-slate-400">{label}</label>
                <input
                  value={reviewDraft.personal[field]}
                  onChange={(e) => setReviewDraft((d) => ({ ...d, personal: { ...d.personal, [field]: e.target.value } }))}
                  className="ff-input mt-1 w-full !text-xs"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              ['languagesText', 'Languages'],
              ['frameworksText', 'Frameworks'],
              ['databasesText', 'Databases'],
              ['developerToolsText', 'Developer Tools'],
              ['cloudText', 'Cloud'],
              ['otherSkillsText', 'Other Technical Skills'],
            ].map(([field, label]) => (
              <div key={field}>
                <label className="text-[11px] text-slate-400">{label} (comma-separated)</label>
                <input
                  value={reviewDraft[field]}
                  onChange={(e) => setReviewDraft((d) => ({ ...d, [field]: e.target.value }))}
                  className="ff-input mt-1 w-full !text-xs"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-[11px] text-slate-400">Certifications</label>
              <input value={reviewDraft.certificationsText} onChange={(e) => setReviewDraft((d) => ({ ...d, certificationsText: e.target.value }))} className="ff-input mt-1 w-full !text-xs" />
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Hackathons / Achievements</label>
              <input value={reviewDraft.hackathonsText} onChange={(e) => setReviewDraft((d) => ({ ...d, hackathonsText: e.target.value }))} className="ff-input mt-1 w-full !text-xs" />
            </div>
          </div>

          <textarea
            rows={2}
            placeholder="Concise summary of verified experience & projects"
            value={reviewDraft.summary}
            onChange={(e) => setReviewDraft((d) => ({ ...d, summary: e.target.value }))}
            className="ff-input w-full !text-xs"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
            <div className="flex flex-wrap gap-4 text-xs text-slate-300">
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={reviewDraft.isDefault} onChange={(e) => setReviewDraft((d) => ({ ...d, isDefault: e.target.checked }))} />
                Set as default resume
              </label>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={syncToProfile} onChange={(e) => setSyncToProfile(e.target.checked)} />
                Sync verified skills into Candidate Profile
              </label>
            </div>
            <button type="submit" disabled={confirming} className="ff-btn-primary !text-xs">
              <CheckCircle2 className="h-4 w-4" /> {confirming ? 'Saving...' : 'Confirm & Save Verified Resume'}
            </button>
          </div>
        </form>
      )}

      {showManual && (
        <form onSubmit={handleManualCreate} className="ff-card p-5 space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <input required placeholder="Name" value={manualForm.name} onChange={(e) => setManualForm((f) => ({ ...f, name: e.target.value }))} className="ff-input !text-xs" />
            <input placeholder="Version tag" value={manualForm.versionTag} onChange={(e) => setManualForm((f) => ({ ...f, versionTag: e.target.value }))} className="ff-input !text-xs" />
            <input placeholder="Target roles" value={manualForm.targetRolesText} onChange={(e) => setManualForm((f) => ({ ...f, targetRolesText: e.target.value }))} className="ff-input !text-xs" />
          </div>
          <input placeholder="Skills (comma-separated)" value={manualForm.skillsText} onChange={(e) => setManualForm((f) => ({ ...f, skillsText: e.target.value }))} className="ff-input w-full !text-xs" />
          <input placeholder="Projects (pipe | separated)" value={manualForm.projectsText} onChange={(e) => setManualForm((f) => ({ ...f, projectsText: e.target.value }))} className="ff-input w-full !text-xs" />
          <textarea rows={2} placeholder="Brief summary" value={manualForm.summary} onChange={(e) => setManualForm((f) => ({ ...f, summary: e.target.value }))} className="ff-input w-full !text-xs" />
          <div className="flex justify-end">
            <button type="submit" className="ff-btn-primary !text-xs">Save Version</button>
          </div>
        </form>
      )}

      {/* JD Analyzer + Version Compare Bar */}
      <div className="ff-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2.5 min-w-[260px]">
          <select value={selectedJobId} onChange={(e) => setSelectedJobId(e.target.value)} className="ff-input flex-1 min-w-[200px] !text-xs">
            {jobs.map((j) => <option key={j._id} value={j._id}>{j.jobTitle} — {j.companyName}</option>)}
          </select>
          <button type="button" onClick={handleAnalyze} disabled={analyzing || !selectedJobId || resumes.length === 0} className="ff-btn-primary !text-xs">
            <Sparkles className="h-3.5 w-3.5" /> {analyzing ? 'Analyzing...' : 'Recommend Best Resume'}
          </button>
        </div>

        {compareIds.length === 2 && (
          <button type="button" onClick={handleCompare} className="ff-btn-secondary !text-xs !border-sky-500/40 !text-sky-300">
            <GitCompare className="h-3.5 w-3.5" /> Compare Selected (2)
          </button>
        )}
      </div>

      {analysis && (
        <div className="ff-card border-indigo-500/30 p-5 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-white">Recommended: {analysis.recommendedResumeName}</span>
            <span className="font-mono font-bold text-emerald-400">Score: {analysis.matchScore}/100 ({analysis.method})</span>
          </div>
          <p className="text-slate-300">{analysis.rationale}</p>
          <div className="text-emerald-300"><strong>Matching:</strong> {(analysis.matchingSkills || []).join(', ') || 'None'}</div>
          <div className="text-amber-300"><strong>Missing:</strong> {(analysis.missingSkills || []).join(', ') || 'None'}</div>
        </div>
      )}

      {comparison && (
        <div className="ff-card border-sky-500/30 p-5 space-y-3 text-xs">
          <h3 className="text-sm font-semibold text-white">
            Version Comparison: {comparison.left.name} vs {comparison.right.name}
          </h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div><strong className="text-emerald-400">Shared ({comparison.sharedSkills.length}):</strong> {comparison.sharedSkills.join(', ') || 'None'}</div>
            <div><strong className="text-indigo-300">Only in {comparison.left.name}:</strong> {comparison.uniqueToA.join(', ') || 'None'}</div>
            <div><strong className="text-sky-300">Only in {comparison.right.name}:</strong> {comparison.uniqueToB.join(', ') || 'None'}</div>
          </div>
        </div>
      )}

      {loading ? (
        <LoadingState />
      ) : resumes.length === 0 ? (
        <EmptyState icon={FileText} title="No resume versions yet" description="Upload a PDF or DOCX resume above to extract, review, and manage multiple targeted versions." />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {resumes.map((r) => (
            <div key={r._id} className="ff-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    {r.name} <span className="text-xs font-normal text-slate-400">({r.versionTag})</span>
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px]">
                    {r.isDefault && <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-semibold uppercase text-emerald-400">Default</span>}
                    <span className={`rounded px-1.5 py-0.5 font-semibold uppercase ${
                      r.parseStatus === 'verified' ? 'bg-emerald-500/10 text-emerald-300'
                      : r.parseStatus === 'scanned_pdf' ? 'bg-red-500/10 text-red-300'
                      : 'bg-amber-500/10 text-amber-300'
                    }`}>{r.parseStatus}</span>
                    {r.uploadedAt && <span className="text-slate-500">Uploaded {formatDate(r.uploadedAt)}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleCompare(r._id)}
                    className={`rounded border px-2 py-1 text-[10px] transition ${compareIds.includes(r._id) ? 'border-sky-500/50 bg-sky-500/15 text-sky-300' : 'border-border text-slate-400'}`}
                  >
                    Compare
                  </button>
                  {r.fileMeta?.originalName && (
                    <a href={`/api/resumes/${r._id}/download`} className="rounded border border-border p-1 text-slate-400 hover:text-white" title="Download original file">
                      <Download className="h-3.5 w-3.5" />
                    </a>
                  )}
                  <button type="button" onClick={() => setConfirmDeleteId(r._id)} className="p-1 text-slate-500 hover:text-red-400" title="Delete version">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-300 line-clamp-2">{r.summary || 'No summary'}</p>
              <div className="flex flex-wrap gap-1.5">
                {(r.skills || []).slice(0, 12).map((s) => (
                  <span key={s} className="rounded border border-border bg-surface px-2 py-0.5 text-[11px] text-slate-300">{s}</span>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-xs">
                <button type="button" onClick={() => openReview(r)} className="text-indigo-400 hover:text-indigo-300 font-medium">
                  Review / Edit Fields
                </button>
                {!r.isDefault && (
                  <button type="button" onClick={() => handleSetDefault(r._id)} className="inline-flex items-center gap-1 text-slate-400 hover:text-emerald-400">
                    <Star className="h-3 w-3" /> Set Default
                  </button>
                )}
              </div>

              {confirmDeleteId === r._id && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-200 flex items-center justify-between gap-2">
                  <span>Delete this version? CRM history is preserved.</span>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => handleDelete(r._id)} className="rounded bg-red-600 px-2 py-1 text-[10px] font-semibold text-white">Delete</button>
                    <button type="button" onClick={() => setConfirmDeleteId(null)} className="rounded bg-elevated px-2 py-1 text-[10px] text-slate-200">Cancel</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

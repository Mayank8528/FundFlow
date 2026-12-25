import React, { useEffect, useState } from 'react';
import { CheckCircle2, Save, UserCheck } from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { LoadingState } from '../components/StateViews.jsx';

export function CandidateProfilePage() {
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/candidate/profile');
        const p = res.data.profile;
        setForm({
          name: p.name || '',
          education: p.education || '',
          yearsOfExperience: p.yearsOfExperience ?? 0,
          skillsText: (p.skills || []).join(', '),
          preferredTechText: (p.preferredTechnologies || []).join(', '),
          preferredRolesText: (p.preferredRoles || []).join(', '),
          preferredLocationsText: (p.preferredLocations || []).join(', '),
          preferredWorkModes: p.preferredWorkModes || [],
          preferredJobTypes: p.preferredJobTypes || [],
        });
      } catch (err) {
        setMsg({ type: 'error', text: extractApiError(err) });
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  function splitCsv(str) {
    return String(str || '').split(',').map((s) => s.trim()).filter(Boolean);
  }

  function toggleList(field, value) {
    setForm((prev) => {
      const list = prev[field] || [];
      return {
        ...prev,
        [field]: list.includes(value) ? list.filter((x) => x !== value) : [...list, value],
      };
    });
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await api.put('/candidate/profile', {
        name: form.name,
        education: form.education,
        yearsOfExperience: Number(form.yearsOfExperience) || 0,
        skills: splitCsv(form.skillsText),
        preferredTechnologies: splitCsv(form.preferredTechText),
        preferredRoles: splitCsv(form.preferredRolesText),
        preferredLocations: splitCsv(form.preferredLocationsText),
        preferredWorkModes: form.preferredWorkModes,
        preferredJobTypes: form.preferredJobTypes,
      });
      setMsg({
        type: 'success',
        text: `Candidate profile saved! Recalculated match scores for ${res.data.jobsRecalculated || 0} job(s).`,
      });
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setSaving(false);
    }
  }

  if (loading || !form) return <LoadingState label="Loading candidate profile..." />;

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <UserCheck className="h-6 w-6 text-indigo-400" /> Candidate Profile
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Saving automatically recalculates Match Scores and Opportunity Scores across all discovered jobs.
          </p>
        </div>
        <button type="submit" disabled={saving} className="ff-btn-primary">
          <Save className="h-4 w-4" /> {saving ? 'Saving & Recalculating...' : 'Save Profile'}
        </button>
      </div>

      {msg && (
        <div className={`flex items-center gap-2 rounded-xl border p-3.5 text-sm ${msg.type === 'error' ? 'border-red-500/30 bg-red-500/10 text-red-200' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'}`}>
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {msg.text}
        </div>
      )}

      <div className="ff-card p-6 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="text-xs text-slate-400">Name</label>
            <input type="text" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="ff-input mt-1 w-full" />
          </div>
          <div>
            <label className="text-xs text-slate-400">Education</label>
            <input type="text" value={form.education} onChange={(e) => setForm((f) => ({ ...f, education: e.target.value }))} className="ff-input mt-1 w-full" />
          </div>
          <div>
            <label className="text-xs text-slate-400">Years of Experience</label>
            <input type="number" min="0" max="50" step="0.5" value={form.yearsOfExperience} onChange={(e) => setForm((f) => ({ ...f, yearsOfExperience: e.target.value }))} className="ff-input mt-1 w-full" />
          </div>
        </div>

        <div>
          <label className="text-xs text-slate-400">Technical Skills (comma-separated)</label>
          <textarea rows={3} value={form.skillsText} onChange={(e) => setForm((f) => ({ ...f, skillsText: e.target.value }))} className="ff-input mt-1 w-full" />
        </div>

        <div>
          <label className="text-xs text-slate-400">Preferred Technologies (comma-separated)</label>
          <input type="text" value={form.preferredTechText} onChange={(e) => setForm((f) => ({ ...f, preferredTechText: e.target.value }))} className="ff-input mt-1 w-full" />
        </div>

        <div>
          <label className="text-xs text-slate-400">Preferred Roles (comma-separated)</label>
          <input type="text" value={form.preferredRolesText} onChange={(e) => setForm((f) => ({ ...f, preferredRolesText: e.target.value }))} className="ff-input mt-1 w-full" />
        </div>

        <div>
          <label className="text-xs text-slate-400">Preferred Locations (comma-separated)</label>
          <input type="text" value={form.preferredLocationsText} onChange={(e) => setForm((f) => ({ ...f, preferredLocationsText: e.target.value }))} className="ff-input mt-1 w-full" />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-2">
          <div>
            <div className="text-xs text-slate-400 mb-2">Preferred Work Modes</div>
            <div className="flex flex-wrap gap-2">
              {['Remote', 'Hybrid', 'On-site'].map((mode) => (
                <button
                  type="button"
                  key={mode}
                  onClick={() => toggleList('preferredWorkModes', mode)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    form.preferredWorkModes.includes(mode)
                      ? 'border-accent/40 bg-accent/15 text-indigo-300'
                      : 'border-border bg-surface text-slate-400'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-400 mb-2">Preferred Job Types</div>
            <div className="flex flex-wrap gap-2">
              {['Internship', 'Full-time', 'Contract'].map((type) => (
                <button
                  type="button"
                  key={type}
                  onClick={() => toggleList('preferredJobTypes', type)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    form.preferredJobTypes.includes(type)
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-border bg-surface text-slate-400'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}

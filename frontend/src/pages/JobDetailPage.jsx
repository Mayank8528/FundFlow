import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, CheckCircle2, ExternalLink, MapPin } from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { LoadingState } from '../components/StateViews.jsx';
import { VerificationBadge } from '../components/HiringStatusBadge.jsx';
import { PriorityBadge } from '../components/PriorityBadge.jsx';
import { formatDate, safeExternalUrl } from '../utils/formatters.js';

export function JobDetailPage() {
  const { id } = useParams();
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const res = await api.get(`/jobs/${id}`);
      setPayload(res.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [id]);

  async function handleStatusChange(nextStatus) {
    try {
      await api.patch(`/jobs/${id}/status`, { status: nextStatus });
      setPayload((prev) => ({ ...prev, job: { ...prev.job, status: nextStatus } }));
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  if (loading) return <LoadingState label="Loading job details..." />;
  if (error) return <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</div>;

  const { job, fundingHistory = [] } = payload;
  const applyUrl = safeExternalUrl(job.applicationUrl);
  const srcUrl = safeExternalUrl(job.sourceUrl);
  const md = job.matchDetails || {};
  const mb = md.breakdown || {};
  const ob = job.opportunityBreakdown || {};

  return (
    <div className="space-y-6">
      <Link to="/jobs" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Back to Job Opportunities
      </Link>

      <div className="ff-card p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold text-white">{job.jobTitle}</h1>
              <VerificationBadge status={job.verificationStatus} />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-sm text-slate-400">
              <span className="font-semibold text-indigo-300">{job.companyName}</span>
              <span>•</span>
              <span>{job.jobType}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> {job.location || 'Unspecified'} ({job.workMode})
              </span>
              {job.experienceRequired && (
                <>
                  <span>•</span>
                  <span>Exp: {job.experienceRequired}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={job.status}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="ff-input !py-1.5 !text-xs"
            >
              {['Open', 'Saved', 'Applied', 'Ignored', 'Expired'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            {applyUrl && (
              <a href={applyUrl} target="_blank" rel="noreferrer" className="ff-btn-primary !text-xs">
                Apply Link <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            {srcUrl && (
              <a href={srcUrl} target="_blank" rel="noreferrer" className="ff-btn-secondary !text-xs">
                Source <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>

        <p className="text-sm leading-relaxed text-slate-300 whitespace-pre-line">
          {job.jobDescription || 'No job description extracted.'}
        </p>

        <div className="flex flex-wrap gap-3 border-t border-border pt-3 text-xs text-slate-400">
          <span>Discovered: {formatDate(job.discoveredAt)}</span>
          <span>•</span>
          <span>Published: {formatDate(job.publishedDate)}</span>
          <span>•</span>
          <span>Source: {job.sourceType}</span>
          <span>•</span>
          <span>Extractor: {job.extractionMethod}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          {/* Skill Matching */}
          <div className="ff-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-white">Candidate Skill Match</h3>
                <p className="text-xs text-slate-400">{md.explanation}</p>
              </div>
              <PriorityBadge score={job.matchScore} />
            </div>

            {md.eligibilityConcerns?.length > 0 && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5" /> Eligibility Concerns
                </div>
                {md.eligibilityConcerns.map((c, i) => <div key={i}>• {c}</div>)}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
              <div>
                <div className="font-semibold text-emerald-400 flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> Matching Skills</div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {md.matchingSkills?.length ? md.matchingSkills.map((s) => (
                    <span key={s} className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">{s}</span>
                  )) : <span className="text-slate-500">None explicitly listed</span>}
                </div>
              </div>
              <div>
                <div className="font-semibold text-amber-400">Missing Required Skills</div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {md.missingRequiredSkills?.length ? md.missingRequiredSkills.map((s) => (
                    <span key={s} className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-amber-300">{s}</span>
                  )) : <span className="text-slate-500">None</span>}
                </div>
              </div>
            </div>

            <div className="border-t border-border pt-3 grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-[11px]">
              {[
                ['Required', mb.requiredSkills],
                ['Preferred', mb.preferredSkills],
                ['Role', mb.roleRelevance],
                ['Eligibility', mb.experienceCompatibility],
                ['Location', mb.locationWorkMode],
              ].map(([label, item]) => (
                <div key={label} className="rounded bg-surface p-2 border border-border">
                  <div className="font-mono font-bold text-white">{item?.score ?? 0}/{item?.max ?? 0}</div>
                  <div className="text-slate-500">{label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-5 lg:col-span-5">
          {/* Separate Opportunity Score */}
          <div className="ff-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-white">Opportunity Score</h3>
                <p className="text-[11px] text-slate-400">Separate from Match Score • Not a hiring probability</p>
              </div>
              <span className="rounded-lg border border-indigo-500/30 bg-indigo-500/15 px-3 py-1 font-mono text-lg font-bold text-indigo-300">
                {job.opportunityScore}
              </span>
            </div>
            <div className="space-y-2 text-xs text-slate-300">
              <div className="flex justify-between"><span>Job Match (50%)</span><span className="font-mono">{ob.jobMatch?.score ?? 0}</span></div>
              <div className="flex justify-between"><span>Job Freshness (20%)</span><span className="font-mono">{ob.jobFreshness?.score ?? 0}</span></div>
              <div className="flex justify-between"><span>Funding Recency (15%)</span><span className="font-mono">{ob.fundingRecency?.score ?? 0}</span></div>
              <div className="flex justify-between"><span>Source Reliability (15%)</span><span className="font-mono">{ob.sourceReliability?.score ?? 0}</span></div>
            </div>
          </div>

          <div className="ff-card p-5 space-y-2.5">
            <h3 className="text-sm font-semibold text-white">Company Funding Context</h3>
            {fundingHistory.map((f) => (
              <div key={f._id} className="flex justify-between rounded-lg border border-border bg-surface px-3 py-2 text-xs">
                <div>
                  <div className="font-semibold text-white">{f.fundingStage}</div>
                  <div className="text-slate-400">{formatDate(f.announcementDate)}</div>
                </div>
                <div className="text-right text-emerald-400 font-semibold">{f.fundingAmount || 'Undisclosed'}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

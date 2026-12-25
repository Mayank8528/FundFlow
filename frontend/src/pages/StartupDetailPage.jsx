import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Linkedin,
  MapPin,
  Newspaper,
  Sparkles,
  Users,
} from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { LoadingState } from '../components/StateViews.jsx';
import { ScoreBreakdown } from '../components/ScoreBreakdown.jsx';
import { StartupHiringSection } from '../components/StartupHiringSection.jsx';
import { formatDate, formatDateTime, safeExternalUrl } from '../utils/formatters.js';

export function StartupDetailPage() {
  const { id } = useParams();
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/funding/${id}`);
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

  async function handleSaveToggle() {
    if (!payload?.event?.startup?._id) return;
    const nextSaved = !payload.event.startup.saved;
    try {
      await api.patch(`/startups/${payload.event.startup._id}/save`, { saved: nextSaved });
      setPayload((prev) => ({
        ...prev,
        event: {
          ...prev.event,
          startup: { ...prev.event.startup, saved: nextSaved },
        },
      }));
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  function handleCopyDraft() {
    const text = payload?.event?.outreach?.linkedInConnectionDraft;
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  if (loading) return <LoadingState label="Loading startup details..." />;
  if (error) {
    return (
      <div className="space-y-4">
        <Link to="/feed" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Back to feed
        </Link>
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</div>
      </div>
    );
  }

  const { event, fundingHistory = [] } = payload;
  const websiteUrl = safeExternalUrl(event.companyWebsite);
  const linkedInUrl = safeExternalUrl(event.companyLinkedIn);
  const articleUrl = safeExternalUrl(event.primarySourceUrl);
  const isSaved = Boolean(event.startup?.saved);

  return (
    <div className="space-y-6">
      <Link to="/feed" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Back to Funding Feed
      </Link>

      {/* Header Card */}
      <div className="ff-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold text-white">{event.startupName}</h1>
              <span className="rounded-lg bg-accent/15 border border-accent/30 px-2.5 py-0.5 text-xs font-semibold text-indigo-300">
                {event.fundingStage}
              </span>
              {event.isDemo && (
                <span className="rounded bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-300">
                  Demo Record
                </span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-400">
              <span className="font-semibold text-white">{event.fundingAmount || 'Amount Undisclosed'}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {event.location || 'Location Undisclosed'}
              </span>
              <span>•</span>
              <span>Announced: {formatDate(event.announcementDate || event.articlePublicationDate)}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSaveToggle}
              className={`ff-btn-secondary ${isSaved ? '!border-indigo-500/40 !bg-indigo-500/15 !text-indigo-300' : ''}`}
            >
              <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
              {isSaved ? 'Saved' : 'Save Startup'}
            </button>
            {articleUrl && (
              <a href={articleUrl} target="_blank" rel="noreferrer" className="ff-btn-primary">
                Read Funding News <ExternalLink className="h-4 w-4" />
              </a>
            )}
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-300">
          {event.description || 'No description extracted.'}
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {(event.industries || []).map((ind) => (
            <span key={ind} className="rounded-md border border-border bg-surface px-2.5 py-1 text-xs text-slate-300">
              {ind}
            </span>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap gap-3 border-t border-border pt-4 text-xs">
          {websiteUrl ? (
            <a href={websiteUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-indigo-400 hover:text-indigo-300">
              <Globe className="h-3.5 w-3.5" /> {websiteUrl}
            </a>
          ) : (
            <span className="text-slate-500">Website: Unavailable</span>
          )}
          <span className="text-slate-700">|</span>
          {linkedInUrl ? (
            <a href={linkedInUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sky-400 hover:text-sky-300">
              <Linkedin className="h-3.5 w-3.5" /> Company LinkedIn
            </a>
          ) : (
            <span className="text-slate-500">LinkedIn: Unavailable</span>
          )}
          <span className="text-slate-700">|</span>
          <span className="text-slate-400">Detected: {formatDateTime(event.detectedAt)}</span>
          <span className="text-slate-700">|</span>
          <span className="text-slate-400">
            Extractor: <strong className="text-slate-200 uppercase">{event.extractionMethod}</strong> ({event.confidenceScore}% conf.)
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <StartupHiringSection startupId={event.startup?._id || event.startup} />
          {/* Founders & Investors */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="ff-card p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Users className="h-4 w-4 text-indigo-400" /> Founders
              </div>
              {event.founders?.length ? (
                <ul className="mt-3 space-y-1.5 text-sm text-slate-300">
                  {event.founders.map((f) => <li key={f}>{f}</li>)}
                </ul>
              ) : (
                <p className="mt-3 text-xs text-slate-500">Not verified in source article.</p>
              )}
            </div>

            <div className="ff-card p-5">
              <div className="text-sm font-semibold text-white">Investors</div>
              {event.investors?.length ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {event.investors.map((inv) => (
                    <span key={inv} className="rounded-md bg-elevated px-2 py-1 text-xs text-slate-200">
                      {inv}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs text-slate-500">Not disclosed in source article.</p>
              )}
            </div>
          </div>

          {/* Hiring Signals */}
          <div className="ff-card p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Sparkles className="h-4 w-4 text-emerald-400" /> Hiring Signals
            </div>
            {event.hasVerifiedHiringSignal && event.hiringSignals?.length ? (
              <ul className="mt-3 space-y-1.5 text-sm text-emerald-300">
                {event.hiringSignals.map((sig, i) => <li key={i}>• {sig}</li>)}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-slate-400">
                Hiring status unconfirmed in news article. Unknown hiring status is not treated as no hiring.
              </p>
            )}
          </div>

          {/* First-Mover Outreach Intelligence */}
          <div className="ff-card p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-white">First-Mover Outreach Intelligence</h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Based on verified funding data and your configured candidate profile. No messages are auto-sent.
              </p>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">Why Approach</div>
                <p className="mt-1 text-slate-300">{event.outreach?.whyApproach || event.opportunitySummary}</p>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">What Funding Means</div>
                <p className="mt-1 text-slate-300">{event.outreach?.expansionSignal}</p>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">Suggested Approach</div>
                <p className="mt-1 text-slate-300">{event.outreach?.founderApproachTip}</p>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">Matching Skills</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {(event.outreach?.skillMatch || []).map((skill) => (
                    <span key={skill} className="rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-xs text-indigo-300">
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {event.outreach?.linkedInConnectionDraft && (
              <div className="rounded-lg border border-border bg-surface p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Optional LinkedIn Connection Draft
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyDraft}
                    className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-200">
                  {event.outreach.linkedInConnectionDraft}
                </p>
              </div>
            )}
          </div>

          {/* Source Articles */}
          <div className="ff-card p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Newspaper className="h-4 w-4 text-sky-400" /> Source Articles ({event.sources?.length || 1})
            </div>
            <div className="mt-3 space-y-2.5">
              {(event.sources || []).map((src, idx) => (
                <div key={idx} className="flex items-start justify-between gap-3 rounded-lg border border-border bg-surface p-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white truncate">{src.articleTitle || src.sourceName}</div>
                    <div className="mt-1 text-[11px] text-slate-400">
                      {src.sourceName} • Published: {formatDate(src.articlePublicationDate)} • Reliability: {src.reliabilityScore}/100
                    </div>
                  </div>
                  {safeExternalUrl(src.sourceUrl) && (
                    <a
                      href={safeExternalUrl(src.sourceUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 text-indigo-400 hover:text-indigo-300"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="space-y-6 lg:col-span-5">
          <ScoreBreakdown score={event.priorityScore} breakdown={event.scoreBreakdown} />

          <div className="ff-card p-5">
            <h3 className="text-sm font-semibold text-white">Funding History</h3>
            <div className="mt-3 space-y-2.5">
              {fundingHistory.map((item) => (
                <div
                  key={item._id}
                  className="flex items-center justify-between rounded-lg border border-border bg-surface px-3 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">{item.fundingStage}</div>
                    <div className="text-slate-400">{formatDate(item.announcementDate || item.detectedAt)}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold text-emerald-400">{item.fundingAmount || 'Undisclosed'}</div>
                    <div className="text-slate-500">Score {item.priorityScore}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

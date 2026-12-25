import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, Clock, ExternalLink, RefreshCw, Save } from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { HiringStatusBadge, VerificationBadge } from './HiringStatusBadge.jsx';
import { PriorityBadge } from './PriorityBadge.jsx';
import { formatDateTime, formatRelativeTime, safeExternalUrl } from '../utils/formatters.js';

export function StartupHiringSection({ startupId }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [savingLinks, setSavingLinks] = useState(false);
  const [careersUrl, setCareersUrl] = useState('');
  const [website, setWebsite] = useState('');
  const [msg, setMsg] = useState(null);

  async function load() {
    if (!startupId) return;
    setLoading(true);
    try {
      const res = await api.get(`/startups/${startupId}/hiring`);
      setData(res.data);
      setCareersUrl(res.data?.startup?.careersUrl || '');
      setWebsite(res.data?.startup?.website || '');
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [startupId]);

  async function handleSaveLinks(e) {
    e.preventDefault();
    setSavingLinks(true);
    setMsg(null);
    try {
      await api.patch(`/startups/${startupId}/links`, { careersUrl, website });
      setMsg({ type: 'success', text: 'Company website & careers page updated.' });
      load();
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setSavingLinks(false);
    }
  }

  async function handleDiscoverCareers() {
    setDiscovering(true);
    setMsg(null);
    try {
      const res = await api.post(`/hiring/discover-careers/${startupId}`);
      setMsg({
        type: 'success',
        text: `Careers discovery: ${res.data.result?.careersStatus} — ${res.data.result?.note || ''}`,
      });
      load();
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setDiscovering(false);
    }
  }

  async function handleScanStartup() {
    setScanning(true);
    setMsg(null);
    try {
      const res = await api.post(`/hiring/scan/${startupId}`);
      setMsg({
        type: 'success',
        text: `Hiring scan finished (${res.data.scanLog?.status}): ${res.data.scanLog?.jobsDiscovered || 0} new, ${res.data.scanLog?.duplicatesIgnored || 0} duplicate(s).`,
      });
      load();
    } catch (err) {
      setMsg({ type: 'error', text: extractApiError(err) });
    } finally {
      setScanning(false);
    }
  }

  if (loading && !data) {
    return <div className="ff-card p-5 text-xs text-slate-400">Loading hiring intelligence...</div>;
  }

  const hiring = data?.hiring || {};
  const jobs = hiring.jobs || [];
  const timeline = hiring.timeline || [];

  return (
    <div className="ff-card p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-semibold text-white">Hiring Intelligence (V2)</h3>
            <HiringStatusBadge status={hiring.status} />
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {hiring.openingsCount || 0} current opening(s) • Last scan:{' '}
            {formatRelativeTime(hiring.lastHiringScanAt)} • Last activity:{' '}
            {formatRelativeTime(hiring.lastHiringActivityAt)}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDiscoverCareers}
            disabled={discovering}
            className="ff-btn-secondary !py-1.5 !px-3 !text-xs"
          >
            {discovering ? 'Discovering...' : 'Auto-Discover Careers'}
          </button>
          <button
            type="button"
            onClick={handleScanStartup}
            disabled={scanning}
            className="ff-btn-secondary !py-1.5 !px-3 !text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
            {scanning ? 'Scanning...' : 'Scan Hiring Now'}
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs ${
            msg.type === 'error'
              ? 'border-red-500/30 bg-red-500/10 text-red-200'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Official Website & Careers URL Editor */}
      {data?.startup?.careersVerificationStatus === 'needs_review' && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
          <strong>Manual Review Needed:</strong> {data.startup.careersDiscoveryNote || 'No verified public careers/ATS URL found automatically.'}
        </div>
      )}
      <form onSubmit={handleSaveLinks} className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 rounded-lg border border-border bg-surface p-3">
        <input
          type="url"
          placeholder="Official website URL (https://...)"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          className="ff-input !py-1.5 !text-xs sm:col-span-5"
        />
        <input
          type="url"
          placeholder="Official careers / Greenhouse / Lever / Ashby URL"
          value={careersUrl}
          onChange={(e) => setCareersUrl(e.target.value)}
          className="ff-input !py-1.5 !text-xs sm:col-span-5"
        />
        <button type="submit" disabled={savingLinks} className="ff-btn-primary !py-1.5 !text-xs sm:col-span-2">
          <Save className="h-3.5 w-3.5" /> Save
        </button>
      </form>

      {/* Relevant Jobs */}
      <div>
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Discovered Openings &amp; Hiring Signals ({jobs.length})
        </h4>
        {jobs.length > 0 ? (
          <div className="mt-2.5 space-y-2">
            {jobs.map((job) => (
              <div key={job._id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/jobs/${job._id}`} className="text-sm font-medium text-white hover:text-indigo-300">
                      {job.jobTitle}
                    </Link>
                    <VerificationBadge status={job.verificationStatus} />
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {job.jobType} • {job.location || 'Unspecified'} ({job.workMode}) • Opp: {job.opportunityScore}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <PriorityBadge score={job.matchScore} />
                  {safeExternalUrl(job.applicationUrl || job.sourceUrl) && (
                    <a
                      href={safeExternalUrl(job.applicationUrl || job.sourceUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-indigo-400 hover:text-indigo-300"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-500">
            No jobs discovered yet. Add an official careers page (Greenhouse, Lever, Ashby, or company careers URL) and click Scan Hiring Now.
          </p>
        )}
      </div>

      {/* Hiring Timeline */}
      {timeline.length > 0 && (
        <div>
          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <Clock className="h-3.5 w-3.5" /> Hiring Timeline
          </h4>
          <ul className="mt-2 space-y-1.5 text-xs text-slate-300">
            {timeline.slice(0, 8).map((ev, idx) => (
              <li key={idx} className="flex items-center justify-between gap-2 border-l-2 border-indigo-500/40 pl-3 py-0.5">
                <span>{ev.summary}</span>
                <span className="shrink-0 text-[11px] text-slate-500">{formatDateTime(ev.occurredAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

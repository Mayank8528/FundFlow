import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, ExternalLink, Filter, Search } from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { EmptyState, LoadingState } from '../components/StateViews.jsx';
import { PriorityBadge } from '../components/PriorityBadge.jsx';
import { VerificationBadge } from '../components/HiringStatusBadge.jsx';
import { formatDate, safeExternalUrl } from '../utils/formatters.js';

export function JobOpportunitiesPage({ demoMode, refreshKey }) {
  const [filters, setFilters] = useState({
    search: '',
    role: '',
    jobType: 'all',
    workMode: 'all',
    location: '',
    skill: '',
    fundingStage: 'all',
    fundingDays: 'all',
    verificationStatus: 'all',
    minMatch: '',
    sort: 'match',
    actualVacancyOnly: false,
  });
  const [data, setData] = useState({ items: [], pagination: { page: 1, total: 0, totalPages: 1 } });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function fetchJobs(targetPage = page) {
    setLoading(true);
    setError('');
    try {
      const params = {
        demo: demoMode,
        page: targetPage,
        limit: 15,
        sort: filters.sort,
      };
      for (const key of ['search', 'role', 'location', 'skill', 'minMatch']) {
        if (String(filters[key]).trim()) params[key] = String(filters[key]).trim();
      }
      for (const key of ['jobType', 'workMode', 'fundingStage', 'fundingDays', 'verificationStatus']) {
        if (filters[key] !== 'all') params[key] = filters[key];
      }
      if (filters.actualVacancyOnly) params.actualVacancyOnly = 'true';

      const res = await api.get('/jobs', { params });
      setData(res.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    fetchJobs(1);
  }, [demoMode, refreshKey, filters.jobType, filters.workMode, filters.fundingStage, filters.fundingDays, filters.verificationStatus, filters.sort, filters.actualVacancyOnly]);

  function onSubmit(e) {
    e.preventDefault();
    setPage(1);
    fetchJobs(1);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Job Opportunities</h1>
        <p className="mt-1 text-sm text-slate-400">
          {data.pagination?.total || 0} software engineering opportunities matched against your candidate profile.
        </p>
      </div>

      <form onSubmit={onSubmit} className="ff-card p-4 space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              type="text"
              placeholder="Search role, company, skill..."
              value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
              className="ff-input w-full pl-9"
            />
          </div>

          <select value={filters.jobType} onChange={(e) => setFilters((f) => ({ ...f, jobType: e.target.value }))} className="ff-input md:col-span-2">
            <option value="all">All Types</option>
            <option value="Internship">Internship</option>
            <option value="Full-time">Full-time</option>
            <option value="Contract">Contract</option>
            <option value="Unknown">Unknown</option>
          </select>

          <select value={filters.workMode} onChange={(e) => setFilters((f) => ({ ...f, workMode: e.target.value }))} className="ff-input md:col-span-2">
            <option value="all">All Modes</option>
            <option value="Remote">Remote</option>
            <option value="Hybrid">Hybrid</option>
            <option value="On-site">On-site</option>
          </select>

          <select value={filters.verificationStatus} onChange={(e) => setFilters((f) => ({ ...f, verificationStatus: e.target.value }))} className="ff-input md:col-span-2">
            <option value="all">Any Verification</option>
            <option value="Verified">Verified</option>
            <option value="Unverified">Unverified</option>
            <option value="Expired">Expired</option>
          </select>

          <select value={filters.sort} onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value }))} className="ff-input md:col-span-2">
            <option value="match">Sort: Highest Match</option>
            <option value="opportunity">Sort: Opportunity Score</option>
            <option value="newest">Sort: Newest Jobs</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <input type="text" placeholder="Location" value={filters.location} onChange={(e) => setFilters((f) => ({ ...f, location: e.target.value }))} className="ff-input w-28 !py-1.5 !text-xs" />
            <input type="text" placeholder="Skill (e.g. Node.js)" value={filters.skill} onChange={(e) => setFilters((f) => ({ ...f, skill: e.target.value }))} className="ff-input w-36 !py-1.5 !text-xs" />
            <input type="number" min="0" max="100" placeholder="Min match" value={filters.minMatch} onChange={(e) => setFilters((f) => ({ ...f, minMatch: e.target.value }))} className="ff-input w-24 !py-1.5 !text-xs" />
            <select value={filters.fundingStage} onChange={(e) => setFilters((f) => ({ ...f, fundingStage: e.target.value }))} className="ff-input !py-1.5 !text-xs">
              <option value="all">Any Stage</option>
              <option value="Pre-Seed">Pre-Seed</option>
              <option value="Seed">Seed</option>
              <option value="Series A">Series A</option>
              <option value="Series B">Series B</option>
            </select>
            <select value={filters.fundingDays} onChange={(e) => setFilters((f) => ({ ...f, fundingDays: e.target.value }))} className="ff-input !py-1.5 !text-xs">
              <option value="all">Any Funding Date</option>
              <option value="7">Funded &lt; 7d</option>
              <option value="30">Funded &lt; 30d</option>
              <option value="90">Funded &lt; 90d</option>
            </select>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-300">
              <input type="checkbox" checked={filters.actualVacancyOnly} onChange={(e) => setFilters((f) => ({ ...f, actualVacancyOnly: e.target.checked }))} className="rounded border-border bg-surface text-accent" />
              Actual vacancies only
            </label>
          </div>
          <button type="submit" className="ff-btn-secondary !py-1.5 !text-xs">
            <Filter className="h-3.5 w-3.5" /> Apply
          </button>
        </div>
      </form>

      {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</div>}

      {loading ? (
        <LoadingState label="Loading job opportunities..." />
      ) : data.items?.length > 0 ? (
        <div className="ff-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-surface/60 text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Role &amp; Company</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Location</th>
                <th className="px-4 py-3 font-medium">Match</th>
                <th className="px-4 py-3 font-medium">Opportunity</th>
                <th className="px-4 py-3 font-medium">Verification</th>
                <th className="px-4 py-3 font-medium">Discovered</th>
                <th className="px-4 py-3 font-medium text-right">Apply</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {data.items.map((job) => {
                const applyUrl = safeExternalUrl(job.applicationUrl || job.sourceUrl);
                return (
                  <tr key={job._id} className="hover:bg-elevated/30">
                    <td className="px-4 py-3">
                      <Link to={`/jobs/${job._id}`} className="font-semibold text-white hover:text-indigo-300">
                        {job.jobTitle}
                      </Link>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {job.companyName} • {job.fundingStageSnapshot}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-300">{job.jobType}</td>
                    <td className="px-4 py-3 text-slate-400">
                      {job.location || 'Unspecified'}
                      <div className="text-[10px] text-slate-500">{job.workMode}</div>
                    </td>
                    <td className="px-4 py-3"><PriorityBadge score={job.matchScore} /></td>
                    <td className="px-4 py-3 font-mono text-indigo-300 tabular-nums">{job.opportunityScore}/100</td>
                    <td className="px-4 py-3"><VerificationBadge status={job.verificationStatus} /></td>
                    <td className="px-4 py-3 text-slate-400">{formatDate(job.discoveredAt)}</td>
                    <td className="px-4 py-3 text-right">
                      {applyUrl ? (
                        <a href={applyUrl} target="_blank" rel="noreferrer" className="ff-btn-secondary !py-1 !px-2.5 !text-[11px]">
                          Open <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={Briefcase}
          title="No matching job opportunities"
          description="Try clearing filters, adding official careers links to tracked startups, or running a Hiring Scan."
        />
      )}
    </div>
  );
}

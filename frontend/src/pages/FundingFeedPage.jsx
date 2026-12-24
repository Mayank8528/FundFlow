import React, { useEffect, useState } from 'react';
import { Filter, Search, Zap } from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { FundingCard } from '../components/FundingCard.jsx';
import { EmptyState, LoadingState } from '../components/StateViews.jsx';

const STAGES = ['Pre-Seed', 'Seed', 'Series A', 'Series B', 'Series C', 'Series D+', 'Undisclosed'];
const INDUSTRIES = [
  'Artificial Intelligence',
  'Generative AI',
  'Machine Learning',
  'SaaS',
  'Developer Tools',
  'Backend Infrastructure',
  'Cloud Computing',
  'Cybersecurity',
  'FinTech',
  'DeepTech',
  'Data Analytics',
  'Robotics',
  'Enterprise Software',
  'HealthTech',
  'EdTech',
  'Web3',
];

export function FundingFeedPage({ demoMode, refreshKey }) {
  const [filters, setFilters] = useState({
    search: '',
    stage: 'all',
    industry: 'all',
    region: 'all',
    minScore: '',
    days: 'all',
    source: '',
    verifiedHiring: false,
    sort: 'latest',
  });
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1, total: 0 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function fetchFeed(targetPage = page) {
    setLoading(true);
    setError('');
    try {
      const params = {
        demo: demoMode,
        page: targetPage,
        limit: 12,
        sort: filters.sort,
      };
      if (filters.search.trim()) params.search = filters.search.trim();
      if (filters.stage !== 'all') params.stage = filters.stage;
      if (filters.industry !== 'all') params.industry = filters.industry;
      if (filters.region !== 'all') params.region = filters.region;
      if (filters.minScore !== '') params.minScore = filters.minScore;
      if (filters.days !== 'all') params.days = filters.days;
      if (filters.source.trim()) params.source = filters.source.trim();
      if (filters.verifiedHiring) params.verifiedHiring = 'true';

      const res = await api.get('/funding', { params });
      setData(res.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    fetchFeed(1);
  }, [demoMode, refreshKey, filters.stage, filters.industry, filters.region, filters.days, filters.sort, filters.verifiedHiring]);

  async function handleToggleSave(startupId, saved) {
    try {
      await api.patch(`/startups/${startupId}/save`, { saved });
      fetchFeed(page);
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    setPage(1);
    fetchFeed(1);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Funding Feed</h1>
          <p className="mt-1 text-sm text-slate-400">
            {data.pagination?.total || 0} discovered funding event{data.pagination?.total === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <form onSubmit={handleSearchSubmit} className="ff-card p-4 space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              type="text"
              placeholder="Search startup, investor, keyword..."
              value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
              className="ff-input w-full pl-9"
            />
          </div>

          <select
            value={filters.stage}
            onChange={(e) => setFilters((f) => ({ ...f, stage: e.target.value }))}
            className="ff-input md:col-span-2"
          >
            <option value="all">All Stages</option>
            {STAGES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            value={filters.industry}
            onChange={(e) => setFilters((f) => ({ ...f, industry: e.target.value }))}
            className="ff-input md:col-span-2"
          >
            <option value="all">All Industries</option>
            {INDUSTRIES.map((i) => (
              <option key={i} value={i}>{i}</option>
            ))}
          </select>

          <select
            value={filters.region}
            onChange={(e) => setFilters((f) => ({ ...f, region: e.target.value }))}
            className="ff-input md:col-span-2"
          >
            <option value="all">India + Global</option>
            <option value="india">India Only</option>
            <option value="global">Global Only</option>
          </select>

          <select
            value={filters.sort}
            onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value }))}
            className="ff-input md:col-span-2"
          >
            <option value="latest">Sort: Latest Detected</option>
            <option value="score">Sort: Priority Score</option>
            <option value="announced">Sort: Announcement Date</option>
            <option value="amount">Sort: Funding Amount</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={filters.days}
              onChange={(e) => setFilters((f) => ({ ...f, days: e.target.value }))}
              className="ff-input !py-1.5 !text-xs"
            >
              <option value="all">Any Date</option>
              <option value="1">Last 24 hours</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
            </select>

            <input
              type="number"
              min="0"
              max="100"
              placeholder="Min score"
              value={filters.minScore}
              onChange={(e) => setFilters((f) => ({ ...f, minScore: e.target.value }))}
              className="ff-input w-28 !py-1.5 !text-xs"
            />

            <input
              type="text"
              placeholder="Source name"
              value={filters.source}
              onChange={(e) => setFilters((f) => ({ ...f, source: e.target.value }))}
              className="ff-input w-36 !py-1.5 !text-xs"
            />

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={filters.verifiedHiring}
                onChange={(e) => setFilters((f) => ({ ...f, verifiedHiring: e.target.checked }))}
                className="rounded border-border bg-surface text-accent focus:ring-accent"
              />
              Verified hiring only
            </label>
          </div>

          <button type="submit" className="ff-btn-secondary !py-1.5 !text-xs">
            <Filter className="h-3.5 w-3.5" />
            Apply
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingState />
      ) : data.items?.length > 0 ? (
        <>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {data.items.map((ev) => (
              <FundingCard key={ev._id} event={ev} onToggleSave={handleToggleSave} />
            ))}
          </div>

          {data.pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => {
                  const next = page - 1;
                  setPage(next);
                  fetchFeed(next);
                }}
                className="ff-btn-secondary !text-xs"
              >
                Previous
              </button>
              <span className="text-xs text-slate-400">
                Page {page} of {data.pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= data.pagination.totalPages}
                onClick={() => {
                  const next = page + 1;
                  setPage(next);
                  fetchFeed(next);
                }}
                className="ff-btn-secondary !text-xs"
              >
                Next
              </button>
            </div>
          )}
        </>
      ) : (
        <EmptyState
          icon={Zap}
          title="No matching funding announcements"
          description="Try widening your filters or trigger a fresh scan from the header bar."
        />
      )}
    </div>
  );
}

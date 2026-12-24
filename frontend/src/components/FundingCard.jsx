import React from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  ExternalLink,
  Globe,
  Linkedin,
  MapPin,
  Newspaper,
  Sparkles,
} from 'lucide-react';
import { PriorityBadge } from './PriorityBadge.jsx';
import { formatDate, safeExternalUrl } from '../utils/formatters.js';

export function FundingCard({ event, onToggleSave }) {
  const websiteUrl = safeExternalUrl(event.companyWebsite);
  const linkedInUrl = safeExternalUrl(event.companyLinkedIn);
  const articleUrl = safeExternalUrl(event.primarySourceUrl);
  const isSaved = Boolean(event.startup?.saved);
  const startupId = event.startup?._id || event.startup;

  return (
    <article className="ff-card flex flex-col justify-between p-5 transition hover:border-slate-700">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/funding/${event._id}`}
                className="truncate text-base font-semibold text-white hover:text-accent-hover transition"
              >
                {event.startupName}
              </Link>
              {event.isDemo && (
                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-400">
                  Demo
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
              <span className="font-semibold text-slate-200">{event.fundingAmount || 'Amount Undisclosed'}</span>
              <span>•</span>
              <span className="rounded bg-elevated px-1.5 py-0.5 text-[11px] text-indigo-300">
                {event.fundingStage || 'Undisclosed'}
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 text-slate-500" />
                {event.location || 'Location Undisclosed'}
              </span>
            </div>
          </div>
          <PriorityBadge score={event.priorityScore} />
        </div>

        <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-slate-300">
          {event.description || 'No description extracted from source article.'}
        </p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {(event.industries || []).slice(0, 4).map((ind) => (
            <span
              key={ind}
              className="rounded-md border border-border bg-surface px-2 py-0.5 text-[11px] text-slate-300"
            >
              {ind}
            </span>
          ))}
        </div>

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Newspaper className="h-3 w-3 text-slate-500" />
              {event.primarySourceName}
            </span>
            {event.sources?.length > 1 && (
              <span className="rounded bg-surface px-1.5 py-0.5 text-[10px] text-slate-400">
                +{event.sources.length - 1} more
              </span>
            )}
            <span>•</span>
            <span>{formatDate(event.announcementDate || event.articlePublicationDate)}</span>
          </div>

          {event.hasVerifiedHiringSignal ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
              <Sparkles className="h-3 w-3" />
              Verified Hiring
            </span>
          ) : (
            <span className="text-[10px] text-slate-500">Hiring: Unconfirmed</span>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/funding/${event._id}`} className="ff-btn-primary !px-3 !py-1.5 !text-xs">
            View Details
          </Link>
          {articleUrl && (
            <a href={articleUrl} target="_blank" rel="noreferrer" className="ff-btn-secondary !px-2.5 !py-1.5 !text-xs">
              News <ExternalLink className="h-3 w-3" />
            </a>
          )}
          {websiteUrl && (
            <a href={websiteUrl} target="_blank" rel="noreferrer" className="ff-btn-secondary !px-2.5 !py-1.5 !text-xs" title="Visit Website">
              <Globe className="h-3.5 w-3.5" />
            </a>
          )}
          {linkedInUrl && (
            <a href={linkedInUrl} target="_blank" rel="noreferrer" className="ff-btn-secondary !px-2.5 !py-1.5 !text-xs" title="View LinkedIn">
              <Linkedin className="h-3.5 w-3.5 text-sky-400" />
            </a>
          )}
        </div>

        {onToggleSave && startupId && (
          <button
            type="button"
            onClick={() => onToggleSave(startupId, !isSaved)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              isSaved
                ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300'
                : 'border-border bg-surface text-slate-400 hover:text-slate-200'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
            {isSaved ? 'Saved' : 'Save'}
          </button>
        )}
      </div>
    </article>
  );
}

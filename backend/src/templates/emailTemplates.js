import { APP_NAME } from '../config/constants.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(date) {
  if (!date) return 'Not specified';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return 'Not specified';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function safeList(arr, fallback = 'Not disclosed') {
  if (!Array.isArray(arr) || arr.length === 0) return fallback;
  return arr.join(', ');
}

function scoreColor(score) {
  if (score >= 80) return '#10B981';
  if (score >= 60) return '#F59E0B';
  return '#64748B';
}

export function buildFundingAlertEmail(event, dashboardUrl = 'http://localhost:5173') {
  const stage = event.fundingStage || 'Undisclosed';
  const subject = `🚀 New Funding Alert: ${event.startupName} – ${stage}`;
  const color = scoreColor(event.priorityScore || 0);

  const websiteBtn = event.companyWebsite
    ? `<a href="${escapeHtml(event.companyWebsite)}" style="display:inline-block;padding:10px 16px;background:#172038;color:#E2E8F0;text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;border:1px solid #2A3756;margin-right:8px;">Visit Website</a>`
    : '';
  const linkedInBtn = event.companyLinkedIn
    ? `<a href="${escapeHtml(event.companyLinkedIn)}" style="display:inline-block;padding:10px 16px;background:#172038;color:#38BDF8;text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;border:1px solid #2A3756;margin-right:8px;">LinkedIn</a>`
    : '';

  const hiringSection = event.hasVerifiedHiringSignal && event.hiringSignals?.length
    ? `<div style="margin-top:16px;padding:12px 14px;background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.3);border-radius:8px;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#10B981;margin-bottom:4px;">Verified Hiring Signals</div>
        <div style="font-size:13px;color:#E2E8F0;">${escapeHtml(event.hiringSignals.join(' • '))}</div>
      </div>`
    : `<div style="margin-top:16px;padding:12px 14px;background:#0F172A;border:1px solid #1E2942;border-radius:8px;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#94A3B8;margin-bottom:4px;">Hiring Signal Status</div>
        <div style="font-size:13px;color:#94A3B8;">Not explicitly confirmed in the article (do not assume no hiring).</div>
      </div>`;

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#070B14;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Arial,sans-serif;color:#E2E8F0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#070B14;padding:28px 14px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#0D1322;border:1px solid #1E2942;border-radius:14px;overflow:hidden;">
          <tr>
            <td style="padding:20px 26px;background:linear-gradient(135deg,#11182B 0%,#172038 100%);border-bottom:1px solid #1E2942;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <span style="font-size:12px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#818CF8;">${APP_NAME} • Funding Radar</span>
                    <h1 style="margin:6px 0 0;font-size:24px;color:#F8FAFC;font-weight:700;">${escapeHtml(event.startupName)}</h1>
                    <p style="margin:6px 0 0;font-size:14px;color:#94A3B8;">${escapeHtml(event.fundingAmount || 'Amount Undisclosed')} &nbsp;•&nbsp; ${escapeHtml(stage)} &nbsp;•&nbsp; ${escapeHtml(event.location || 'Location Undisclosed')}</p>
                  </td>
                  <td align="right" valign="top" style="width:92px;">
                    <div style="display:inline-block;padding:10px 12px;border-radius:10px;background:#070B14;border:1px solid ${color};text-align:center;">
                      <div style="font-size:22px;font-weight:800;color:${color};line-height:1;">${event.priorityScore ?? 0}</div>
                      <div style="font-size:10px;color:#94A3B8;margin-top:4px;text-transform:uppercase;">Score</div>
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:22px 26px;">
              <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#CBD5E1;">${escapeHtml(event.description || 'No summary extracted from source.')}</p>

              <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:13px;">
                <tr>
                  <td style="padding:8px 0;color:#64748B;width:36%;border-bottom:1px solid #1E2942;">Funding Amount</td>
                  <td style="padding:8px 0;color:#F8FAFC;font-weight:600;border-bottom:1px solid #1E2942;">${escapeHtml(event.fundingAmount || 'Undisclosed')}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;color:#64748B;border-bottom:1px solid #1E2942;">Funding Stage</td>
                  <td style="padding:8px 0;color:#F8FAFC;font-weight:600;border-bottom:1px solid #1E2942;">${escapeHtml(stage)}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;color:#64748B;border-bottom:1px solid #1E2942;">Industry</td>
                  <td style="padding:8px 0;color:#E2E8F0;border-bottom:1px solid #1E2942;">${escapeHtml(safeList(event.industries, 'Technology'))}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;color:#64748B;border-bottom:1px solid #1E2942;">Headquarters</td>
                  <td style="padding:8px 0;color:#E2E8F0;border-bottom:1px solid #1E2942;">${escapeHtml(event.location || 'Not disclosed')}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;color:#64748B;border-bottom:1px solid #1E2942;">Founders</td>
                  <td style="padding:8px 0;color:#E2E8F0;border-bottom:1px solid #1E2942;">${escapeHtml(safeList(event.founders))}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;color:#64748B;border-bottom:1px solid #1E2942;">Investors</td>
                  <td style="padding:8px 0;color:#E2E8F0;border-bottom:1px solid #1E2942;">${escapeHtml(safeList(event.investors))}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;color:#64748B;border-bottom:1px solid #1E2942;">Announcement Date</td>
                  <td style="padding:8px 0;color:#E2E8F0;border-bottom:1px solid #1E2942;">${escapeHtml(formatDate(event.announcementDate || event.articlePublicationDate))}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;color:#64748B;">Source</td>
                  <td style="padding:8px 0;color:#E2E8F0;">${escapeHtml(event.primarySourceName || 'News Source')}</td>
                </tr>
              </table>

              ${hiringSection}

              <div style="margin-top:16px;padding:14px 16px;background:rgba(99,102,241,0.08);border:1px solid rgba(99,102,241,0.28);border-radius:8px;">
                <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#818CF8;margin-bottom:6px;">Why This Startup Is Worth Approaching</div>
                <div style="font-size:13px;line-height:1.55;color:#E2E8F0;">${escapeHtml(event.outreach?.whyApproach || event.opportunitySummary || 'Recently funded technology startup worth reviewing for early engineering outreach.')}</div>
              </div>

              <div style="margin-top:22px;">
                <a href="${escapeHtml(event.primarySourceUrl)}" style="display:inline-block;padding:10px 16px;background:#6366F1;color:#FFFFFF;text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;margin-right:8px;">Read Funding News</a>
                ${websiteBtn}
                ${linkedInBtn}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 26px;background:#090E1A;border-top:1px solid #1E2942;font-size:11px;color:#64748B;">
              Sent automatically by <strong style="color:#94A3B8;">${APP_NAME}</strong> • Priority score ranks outreach relevance, not hiring probability.
              <a href="${escapeHtml(dashboardUrl)}" style="color:#818CF8;text-decoration:none;float:right;">Open Dashboard →</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = `${APP_NAME} — New Funding Alert
Startup: ${event.startupName}
Stage: ${stage}
Amount: ${event.fundingAmount || 'Undisclosed'}
Location: ${event.location || 'Not disclosed'}
Industry: ${safeList(event.industries, 'Technology')}
Founders: ${safeList(event.founders)}
Investors: ${safeList(event.investors)}
Announcement Date: ${formatDate(event.announcementDate || event.articlePublicationDate)}
Priority Score: ${event.priorityScore ?? 0}/100 (${event.priorityBand || 'Low Priority'})
Hiring Signals: ${event.hasVerifiedHiringSignal ? event.hiringSignals.join(', ') : 'Not explicitly verified'}

Why approach: ${event.outreach?.whyApproach || event.opportunitySummary || ''}
News Article: ${event.primarySourceUrl}
Website: ${event.companyWebsite || 'N/A'}
LinkedIn: ${event.companyLinkedIn || 'N/A'}`;

  return { subject, html, text };
}

export function buildDailyDigestEmail(events, dashboardUrl = 'http://localhost:5173') {
  const subject = `📊 ${APP_NAME} Daily Digest: ${events.length} New Funding Alert${events.length === 1 ? '' : 's'}`;
  const rows = events
    .slice(0, 20)
    .map(
      (ev) => `<tr>
        <td style="padding:10px 8px;border-bottom:1px solid #1E2942;">
          <a href="${escapeHtml(ev.primarySourceUrl)}" style="color:#F8FAFC;font-weight:600;text-decoration:none;">${escapeHtml(ev.startupName)}</a>
          <div style="font-size:11px;color:#94A3B8;margin-top:2px;">${escapeHtml(safeList(ev.industries, 'Tech'))} • ${escapeHtml(ev.location || 'Global')}</div>
        </td>
        <td style="padding:10px 8px;border-bottom:1px solid #1E2942;color:#CBD5E1;font-size:12px;">${escapeHtml(ev.fundingStage)}<br/><span style="color:#94A3B8;">${escapeHtml(ev.fundingAmount || 'Undisclosed')}</span></td>
        <td style="padding:10px 8px;border-bottom:1px solid #1E2942;text-align:right;font-weight:700;color:${scoreColor(ev.priorityScore)};">${ev.priorityScore}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background:#070B14;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Arial,sans-serif;color:#E2E8F0;">
  <div style="max-width:620px;margin:0 auto;background:#0D1322;border:1px solid #1E2942;border-radius:14px;overflow:hidden;">
    <div style="padding:20px 24px;border-bottom:1px solid #1E2942;">
      <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#818CF8;font-weight:700;">${APP_NAME} • Daily Digest</div>
      <h1 style="margin:6px 0 0;font-size:20px;color:#F8FAFC;">${events.length} newly discovered startup${events.length === 1 ? '' : 's'}</h1>
    </div>
    <div style="padding:16px 24px;">
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
        <thead>
          <tr>
            <th align="left" style="padding:6px 8px;font-size:11px;color:#64748B;text-transform:uppercase;border-bottom:1px solid #1E2942;">Startup</th>
            <th align="left" style="padding:6px 8px;font-size:11px;color:#64748B;text-transform:uppercase;border-bottom:1px solid #1E2942;">Round</th>
            <th align="right" style="padding:6px 8px;font-size:11px;color:#64748B;text-transform:uppercase;border-bottom:1px solid #1E2942;">Score</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <div style="margin-top:20px;">
        <a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;padding:10px 18px;background:#6366F1;color:#FFF;border-radius:8px;text-decoration:none;font-size:13px;font-weight:600;">Open ${APP_NAME} Dashboard</a>
      </div>
    </div>
  </div>
</body>
</html>`;

  const text = `${APP_NAME} Daily Digest (${events.length} startups)\n\n${events
    .map((ev) => `- ${ev.startupName} (${ev.fundingStage}, ${ev.fundingAmount || 'Undisclosed'}) | Score: ${ev.priorityScore}/100 | ${ev.primarySourceUrl}`)
    .join('\n')}`;

  return { subject, html, text };
}

export function buildTestEmail(recipient) {
  const subject = `✅ ${APP_NAME} Test Alert: Email Notifications Active`;
  const html = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background:#070B14;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Arial,sans-serif;color:#E2E8F0;">
  <div style="max-width:520px;margin:0 auto;background:#0D1322;border:1px solid #1E2942;border-radius:14px;padding:24px;">
    <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#10B981;font-weight:700;">${APP_NAME} • Integration Verified</div>
    <h2 style="margin:8px 0 12px;color:#F8FAFC;">Gmail SMTP delivery is working 🎉</h2>
    <p style="font-size:14px;line-height:1.6;color:#CBD5E1;">This test email confirms that <strong>${APP_NAME}</strong> can deliver automated startup funding alerts to <strong>${escapeHtml(recipient)}</strong>.</p>
    <p style="font-size:12px;color:#64748B;margin-top:16px;">Timestamp: ${new Date().toISOString()}</p>
  </div>
</body>
</html>`;
  const text = `${APP_NAME} test email succeeded for ${recipient} at ${new Date().toISOString()}.`;
  return { subject, html, text };
}

export function buildJobAlertEmail(job, { notificationType = 'new_verified', dashboardUrl = 'http://localhost:5173' } = {}) {
  const typeLabels = {
    new_verified: 'Verified Opening',
    high_match: 'High-Match Opportunity',
    became_verified: 'Newly Verified',
    saved_startup_job: 'Saved Startup Hiring',
    expired: 'Listing Expired',
  };
  const badge = typeLabels[notificationType] || 'Hiring Alert';
  const subject =
    notificationType === 'expired'
      ? `${APP_NAME} – Listing Expired: ${job.jobTitle} at ${job.companyName}`
      : `${APP_NAME} – New ${job.jobTitle} Opportunity at ${job.companyName}`;

  const matchColor = (job.matchScore || 0) >= 75 ? '#10B981' : (job.matchScore || 0) >= 55 ? '#F59E0B' : '#64748B';
  const isUnverified = job.verificationStatus !== 'Verified';
  const unverifiedBanner = isUnverified && notificationType !== 'expired'
    ? `<div style="margin-bottom:16px;padding:10px 14px;background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.35);border-radius:8px;font-size:12px;color:#FCD34D;">
        <strong>Unverified Hiring Signal:</strong> This listing has not yet been confirmed on the company's official careers page. Verify via source link before applying.
      </div>`
    : '';

  const applyBtn = job.applicationUrl && notificationType !== 'expired'
    ? `<a href="${escapeHtml(job.applicationUrl)}" style="display:inline-block;padding:10px 16px;background:#10B981;color:#FFFFFF;text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;margin-right:8px;">Apply on Official Link</a>`
    : '';

  const matching = safeList(job.matchDetails?.matchingSkills, 'None explicitly detected');
  const missingReq = safeList(job.matchDetails?.missingRequiredSkills, 'None');
  const fundingLine = job.fundingStageSnapshot
    ? `${job.fundingStageSnapshot}${job.fundingAmountSnapshot ? ` (${job.fundingAmountSnapshot})` : ''}`
    : 'Not disclosed';

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#070B14;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Arial,sans-serif;color:#E2E8F0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#070B14;padding:28px 14px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#0D1322;border:1px solid #1E2942;border-radius:14px;overflow:hidden;">
          <tr>
            <td style="padding:20px 26px;background:linear-gradient(135deg,#11182B 0%,#172038 100%);border-bottom:1px solid #1E2942;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <span style="font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#818CF8;">${APP_NAME} V2 • ${escapeHtml(badge)}</span>
                    <h1 style="margin:6px 0 0;font-size:21px;color:#F8FAFC;font-weight:700;">${escapeHtml(job.jobTitle)}</h1>
                    <p style="margin:5px 0 0;font-size:14px;color:#94A3B8;">${escapeHtml(job.companyName)} &nbsp;•&nbsp; ${escapeHtml(job.jobType || 'Unknown')} &nbsp;•&nbsp; ${escapeHtml(job.location || 'Location unspecified')} (${escapeHtml(job.workMode || 'Unknown')})</p>
                  </td>
                  <td align="right" valign="top" style="width:94px;">
                    <div style="display:inline-block;padding:10px 12px;border-radius:10px;background:#070B14;border:1px solid ${matchColor};text-align:center;">
                      <div style="font-size:22px;font-weight:800;color:${matchColor};line-height:1;">${job.matchScore ?? 0}</div>
                      <div style="font-size:10px;color:#94A3B8;margin-top:4px;text-transform:uppercase;">Match</div>
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:22px 26px;">
              ${unverifiedBanner}
              <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#CBD5E1;">${escapeHtml((job.jobDescription || '').slice(0, 500) || 'No description provided.')}</p>

              <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:13px;">
                <tr>
                  <td style="padding:7px 0;color:#64748B;width:36%;border-bottom:1px solid #1E2942;">Funding</td>
                  <td style="padding:7px 0;color:#F8FAFC;border-bottom:1px solid #1E2942;">${escapeHtml(fundingLine)}</td>
                </tr>
                <tr>
                  <td style="padding:7px 0;color:#64748B;border-bottom:1px solid #1E2942;">Verification Status</td>
                  <td style="padding:7px 0;color:#F8FAFC;border-bottom:1px solid #1E2942;">${escapeHtml(job.verificationStatus)}</td>
                </tr>
                <tr>
                  <td style="padding:7px 0;color:#64748B;border-bottom:1px solid #1E2942;">Opportunity Score</td>
                  <td style="padding:7px 0;color:#F8FAFC;border-bottom:1px solid #1E2942;">${job.opportunityScore ?? 0}/100 <span style="color:#64748B;font-size:11px;">(separate from Match Score)</span></td>
                </tr>
                <tr>
                  <td style="padding:7px 0;color:#64748B;border-bottom:1px solid #1E2942;">Matching Skills</td>
                  <td style="padding:7px 0;color:#34D399;border-bottom:1px solid #1E2942;">${escapeHtml(matching)}</td>
                </tr>
                <tr>
                  <td style="padding:7px 0;color:#64748B;">Missing Required Skills</td>
                  <td style="padding:7px 0;color:#FBBF24;">${escapeHtml(missingReq)}</td>
                </tr>
              </table>

              <div style="margin-top:20px;">
                ${applyBtn}
                <a href="${escapeHtml(job.sourceUrl)}" style="display:inline-block;padding:10px 16px;background:#172038;color:#E2E8F0;text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;border:1px solid #2A3756;">View Source</a>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 26px;background:#090E1A;border-top:1px solid #1E2942;font-size:11px;color:#64748B;">
              Sent automatically by <strong style="color:#94A3B8;">${APP_NAME} V2</strong> • Scores rank relevance, not interview or hiring probability.
              <a href="${escapeHtml(dashboardUrl)}/jobs" style="color:#818CF8;text-decoration:none;float:right;">Open Jobs →</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = `${APP_NAME} V2 — ${badge}
Company: ${job.companyName}
Role: ${job.jobTitle} (${job.jobType || 'Unknown'})
Location: ${job.location || 'Unspecified'} (${job.workMode || 'Unknown'})
Match Score: ${job.matchScore ?? 0}/100 | Opportunity Score: ${job.opportunityScore ?? 0}/100
Verification: ${job.verificationStatus}
Funding: ${fundingLine}
Matching Skills: ${matching}
Missing Required Skills: ${missingReq}
Apply: ${job.applicationUrl || 'Not provided'}
Source: ${job.sourceUrl}`;

  return { subject, html, text };
}

export function buildJobDigestEmail(jobs, dashboardUrl = 'http://localhost:5173') {
  const subject = `${APP_NAME} V2 Daily Jobs Digest: ${jobs.length} High-Relevance Opening${jobs.length === 1 ? '' : 's'}`;
  const rows = jobs
    .slice(0, 20)
    .map(
      (j) => `<tr>
        <td style="padding:10px 8px;border-bottom:1px solid #1E2942;">
          <a href="${escapeHtml(j.applicationUrl || j.sourceUrl)}" style="color:#F8FAFC;font-weight:600;text-decoration:none;">${escapeHtml(j.jobTitle)}</a>
          <div style="font-size:11px;color:#94A3B8;margin-top:2px;">${escapeHtml(j.companyName)} • ${escapeHtml(j.jobType)} • ${escapeHtml(j.verificationStatus)}</div>
        </td>
        <td style="padding:10px 8px;border-bottom:1px solid #1E2942;text-align:right;font-weight:700;color:#10B981;">${j.matchScore}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #1E2942;text-align:right;color:#818CF8;">${j.opportunityScore}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background:#070B14;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Arial,sans-serif;color:#E2E8F0;">
  <div style="max-width:620px;margin:0 auto;background:#0D1322;border:1px solid #1E2942;border-radius:14px;overflow:hidden;">
    <div style="padding:20px 24px;border-bottom:1px solid #1E2942;">
      <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#818CF8;font-weight:700;">${APP_NAME} V2 • Daily Jobs Digest</div>
      <h1 style="margin:6px 0 0;font-size:20px;color:#F8FAFC;">${jobs.length} matching engineering role${jobs.length === 1 ? '' : 's'}</h1>
    </div>
    <div style="padding:16px 24px;">
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
        <thead>
          <tr>
            <th align="left" style="padding:6px 8px;font-size:11px;color:#64748B;text-transform:uppercase;border-bottom:1px solid #1E2942;">Role</th>
            <th align="right" style="padding:6px 8px;font-size:11px;color:#64748B;text-transform:uppercase;border-bottom:1px solid #1E2942;">Match</th>
            <th align="right" style="padding:6px 8px;font-size:11px;color:#64748B;text-transform:uppercase;border-bottom:1px solid #1E2942;">Opp</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <div style="margin-top:20px;">
        <a href="${escapeHtml(dashboardUrl)}/jobs" style="display:inline-block;padding:10px 18px;background:#6366F1;color:#FFF;border-radius:8px;text-decoration:none;font-size:13px;font-weight:600;">Browse Jobs →</a>
      </div>
    </div>
  </div>
</body>
</html>`;

  const text = `${APP_NAME} V2 Daily Jobs Digest\n\n${jobs
    .map((j) => `- ${j.jobTitle} @ ${j.companyName} | Match: ${j.matchScore} | Opp: ${j.opportunityScore} | ${j.applicationUrl || j.sourceUrl}`)
    .join('\n')}`;

  return { subject, html, text };
}

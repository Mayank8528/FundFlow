import { FundingEvent, Startup } from '../../models/index.js';
import { Job, HiringScan, JobNotification } from './hiring.model.js';
import { runHiringMonitoringPipeline, scanStartupHiring } from './hiring.service.js';
import { getHiringSchedulerStatus } from './hiring.scheduler.js';
import {
  discoverCareersForAllStartups,
  discoverCareersForStartup,
} from './hiring.careersDiscovery.js';
import { isValidHttpUrl } from '../../utils/urlNormalizer.js';

function buildJobFilter(query = {}) {
  const {
    search = '',
    role = '',
    jobType = 'all',
    workMode = 'all',
    location = '',
    skill = '',
    fundingStage = 'all',
    fundingDays = 'all',
    verificationStatus = 'all',
    status = 'all',
    minMatch,
    actualVacancyOnly = 'false',
    includeExcluded = 'false',
    roleCategory = 'all',
    demo = 'false',
  } = query;

  const filter = { isDemo: String(demo).toLowerCase() === 'true' };
  if (roleCategory !== 'all') {
    filter.roleCategory = roleCategory;
  } else if (String(includeExcluded).toLowerCase() !== 'true') {
    filter.isRoleEligible = { $ne: false };
  }

  if (search.trim()) {
    const safe = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { companyName: { $regex: safe, $options: 'i' } },
      { jobTitle: { $regex: safe, $options: 'i' } },
      { jobDescription: { $regex: safe, $options: 'i' } },
      { requiredSkills: { $regex: safe, $options: 'i' } },
    ];
  }

  if (role.trim()) {
    const safe = role.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.jobTitle = { $regex: safe, $options: 'i' };
  }

  if (jobType !== 'all') filter.jobType = jobType;
  if (workMode !== 'all') filter.workMode = workMode;

  if (location.trim()) {
    const safe = location.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.location = { $regex: safe, $options: 'i' };
  }

  if (skill.trim()) {
    const safe = skill.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$and = [
      ...(filter.$and || []),
      { $or: [{ requiredSkills: { $regex: safe, $options: 'i' } }, { preferredSkills: { $regex: safe, $options: 'i' } }] },
    ];
  }

  if (fundingStage !== 'all') filter.fundingStageSnapshot = fundingStage;

  if (fundingDays !== 'all') {
    const d = Number(fundingDays);
    if (Number.isFinite(d) && d > 0) {
      filter.fundingDateSnapshot = { $gte: new Date(Date.now() - d * 24 * 60 * 60 * 1000) };
    }
  }

  if (verificationStatus !== 'all') filter.verificationStatus = verificationStatus;
  if (status !== 'all') filter.status = status;
  else filter.status = { $ne: 'Ignored' };

  if (minMatch !== undefined && minMatch !== '') {
    const m = Number(minMatch);
    if (Number.isFinite(m)) filter.matchScore = { $gte: m };
  }

  if (actualVacancyOnly === 'true') filter.isActualVacancy = true;

  return filter;
}

export async function listJobs(req, res, next) {
  try {
    const filter = buildJobFilter(req.query);
    const sortKey = req.query.sort || 'match';
    let sortObj = { matchScore: -1, opportunityScore: -1, discoveredAt: -1 };
    if (sortKey === 'newest') sortObj = { discoveredAt: -1, matchScore: -1 };
    else if (sortKey === 'opportunity') sortObj = { opportunityScore: -1, matchScore: -1 };

    const page = Math.max(1, Number.parseInt(req.query.page || '1', 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit || '20', 10) || 20));
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      Job.find(filter)
        .populate('companyId', 'name website careersUrl hiringStatus saved latestFundingStage latestFundingAmount')
        .sort(sortObj)
        .skip(skip)
        .limit(limit),
      Job.countDocuments(filter),
    ]);

    res.json({
      ok: true,
      items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    next(error);
  }
}

export async function listHighMatchJobs(req, res, next) {
  try {
    const minMatch = Number(req.query.minMatch || 65);
    const items = await Job.find({
      isDemo: String(req.query.demo || 'false') === 'true',
      status: { $nin: ['Expired', 'Ignored'] },
      matchScore: { $gte: minMatch },
    })
      .sort({ matchScore: -1, opportunityScore: -1 })
      .limit(25);
    res.json({ ok: true, items });
  } catch (error) {
    next(error);
  }
}

export async function listRecentJobs(req, res, next) {
  try {
    const items = await Job.find({
      isDemo: String(req.query.demo || 'false') === 'true',
      status: { $ne: 'Ignored' },
    })
      .sort({ discoveredAt: -1 })
      .limit(25);
    res.json({ ok: true, items });
  } catch (error) {
    next(error);
  }
}

export async function getJobById(req, res, next) {
  try {
    const job = await Job.findById(req.params.id).populate('companyId');
    if (!job) return res.status(404).json({ ok: false, error: 'Job not found' });

    const fundingHistory = await FundingEvent.find({ startup: job.companyId._id })
      .sort({ announcementDate: -1, detectedAt: -1 })
      .select('fundingStage fundingAmount announcementDate investors priorityScore primarySourceUrl');

    res.json({ ok: true, job, fundingHistory });
  } catch (error) {
    next(error);
  }
}

export async function updateJobStatus(req, res, next) {
  try {
    const allowed = ['Open', 'Applied', 'Saved', 'Ignored', 'Expired'];
    const { status } = req.body || {};
    if (!allowed.includes(status)) {
      return res.status(400).json({ ok: false, error: `Status must be one of: ${allowed.join(', ')}` });
    }

    const job = await Job.findById(req.params.id);
    if (!job) return res.status(404).json({ ok: false, error: 'Job not found' });

    job.status = status;
    if (status === 'Expired') job.verificationStatus = 'Expired';
    await job.save();

    res.json({ ok: true, job });
  } catch (error) {
    next(error);
  }
}

export async function getStartupHiringDetails(req, res, next) {
  try {
    const startup = await Startup.findById(req.params.id);
    if (!startup) return res.status(404).json({ ok: false, error: 'Startup not found' });

    const [jobs, fundingHistory, scans] = await Promise.all([
      Job.find({ companyId: startup._id }).sort({ status: 1, matchScore: -1, discoveredAt: -1 }),
      FundingEvent.find({ startup: startup._id }).sort({ announcementDate: -1, detectedAt: -1 }),
      HiringScan.find({ companyId: startup._id }).sort({ scanStartedAt: -1 }).limit(10),
    ]);

    res.json({
      ok: true,
      startup,
      hiring: {
        status: startup.hiringStatus || 'Hiring Status Unknown',
        openingsCount: startup.openingsCount || 0,
        lastHiringScanAt: startup.lastHiringScanAt,
        lastSuccessfulHiringScanAt: startup.lastSuccessfulHiringScanAt,
        lastHiringActivityAt: startup.lastHiringActivityAt,
        careersUrl: startup.careersUrl,
        timeline: startup.hiringTimeline || [],
        jobs,
        scans,
      },
      fundingHistory,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateStartupCareersUrl(req, res, next) {
  try {
    const { careersUrl, website } = req.body || {};
    const updates = {};

    if (careersUrl !== undefined) {
      if (careersUrl === '' || careersUrl === null) {
        updates.careersUrl = null;
        updates.careersUrlSource = 'unknown';
        updates.careersVerificationStatus = 'needs_review';
      } else if (isValidHttpUrl(careersUrl)) {
        updates.careersUrl = careersUrl.trim();
        updates.careersUrlSource = 'manual';
        updates.careersVerificationStatus = 'manual';
        updates.careersDiscoveryNote = 'Manually configured by user (protected from auto-overwrite).';
      } else return res.status(400).json({ ok: false, error: 'Invalid careers URL' });
    }

    if (website !== undefined) {
      if (website === '' || website === null) {
        updates.website = null;
        updates.websiteSource = 'unknown';
      } else if (isValidHttpUrl(website)) {
        updates.website = website.trim();
        updates.websiteSource = 'manual';
      } else return res.status(400).json({ ok: false, error: 'Invalid website URL' });
    }

    const startup = await Startup.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true });
    if (!startup) return res.status(404).json({ ok: false, error: 'Startup not found' });

    res.json({ ok: true, startup });
  } catch (error) {
    next(error);
  }
}

export async function getHiringStats(req, res, next) {
  try {
    const isDemo = String(req.query.demo || 'false') === 'true';
    const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [
      totalTrackedStartups,
      activelyHiringStartups,
      totalVerifiedOpenings,
      newJobsThisWeek,
      highMatchOpportunities,
      statusDistribution,
      topMatches,
    ] = await Promise.all([
      Startup.countDocuments({ isDemo }),
      Startup.countDocuments({ isDemo, hiringStatus: 'Actively Hiring' }),
      Job.countDocuments({ isDemo, status: { $nin: ['Expired', 'Ignored'] }, verificationStatus: 'Verified', isActualVacancy: true }),
      Job.countDocuments({ isDemo, discoveredAt: { $gte: since7d } }),
      Job.countDocuments({ isDemo, status: { $nin: ['Expired', 'Ignored'] }, matchScore: { $gte: 65 } }),
      Startup.aggregate([
        { $match: { isDemo } },
        { $group: { _id: { $ifNull: ['$hiringStatus', 'Hiring Status Unknown'] }, count: { $sum: 1 } } },
      ]),
      Job.find({ isDemo, status: { $nin: ['Expired', 'Ignored'] } })
        .sort({ matchScore: -1, opportunityScore: -1 })
        .limit(8),
    ]);

    res.json({
      ok: true,
      stats: {
        totalTrackedStartups,
        activelyHiringStartups,
        totalVerifiedOpenings,
        newJobsThisWeek,
        highMatchOpportunities,
      },
      statusDistribution: statusDistribution.map((x) => ({ status: x._id, count: x.count })),
      topMatches,
      scheduler: getHiringSchedulerStatus(),
    });
  } catch (error) {
    next(error);
  }
}

export async function getHiringHealth(req, res, next) {
  try {
    const [lastScan, recentScans, notifStats, agg] = await Promise.all([
      HiringScan.findOne({ status: { $in: ['completed', 'partial'] } }).sort({ scanCompletedAt: -1 }),
      HiringScan.find({}).sort({ scanStartedAt: -1 }).limit(15),
      JobNotification.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      HiringScan.aggregate([
        {
          $group: {
            _id: null,
            sourcesAttempted: { $sum: '$sourcesAttempted' },
            sourcesFailed: { $sum: '$sourcesFailed' },
            jobsDiscovered: { $sum: '$jobsDiscovered' },
            duplicatesIgnored: { $sum: '$duplicatesIgnored' },
            geminiFailures: { $sum: '$geminiFailures' },
          },
        },
      ]),
    ]);

    const totals = agg[0] || {
      sourcesAttempted: 0,
      sourcesFailed: 0,
      jobsDiscovered: 0,
      duplicatesIgnored: 0,
      geminiFailures: 0,
    };

    const notifMap = Object.fromEntries(notifStats.map((n) => [n._id, n.count]));

    res.json({
      ok: true,
      scheduler: getHiringSchedulerStatus(),
      lastSuccessfulHiringScan: lastScan?.scanCompletedAt || null,
      totals,
      notifications: {
        sent: notifMap.sent || 0,
        failed: notifMap.failed || 0,
        pending: notifMap.pending || 0,
      },
      recentScans,
    });
  } catch (error) {
    next(error);
  }
}

export async function triggerHiringScan(req, res, next) {
  try {
    const scheduler = getHiringSchedulerStatus();
    if (scheduler.isHiringScanRunning) {
      return res.status(409).json({ ok: false, error: 'A hiring scan is already running.' });
    }

    if (String(req.query.sync || 'false') === 'true') {
      const result = await runHiringMonitoringPipeline({ trigger: 'manual' });
      return res.json({ ok: true, ...result });
    }

    runHiringMonitoringPipeline({ trigger: 'manual' }).catch(() => {});
    res.status(202).json({
      ok: true,
      message: 'Hiring intelligence scan started in the background.',
      startedAt: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

export async function triggerCompanyHiringScan(req, res, next) {
  try {
    const result = await scanStartupHiring(req.params.companyId, { trigger: 'manual', skipCooldown: true });
    res.json(result);
  } catch (error) {
    if (error.message === 'Startup not found') {
      return res.status(404).json({ ok: false, error: 'Startup not found' });
    }
    next(error);
  }
}

export async function triggerDiscoverCareersAll(req, res, next) {
  try {
    const result = await discoverCareersForAllStartups();
    res.json({ ok: true, ...result });
  } catch (error) {
    next(error);
  }
}

export async function triggerDiscoverCareersOne(req, res, next) {
  try {
    const result = await discoverCareersForStartup(req.params.companyId);
    res.json({ ok: true, result });
  } catch (error) {
    if (error.message === 'Startup not found') {
      return res.status(404).json({ ok: false, error: 'Startup not found' });
    }
    next(error);
  }
}

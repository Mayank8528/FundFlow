import {
  FundingEvent,
  NewsArticle,
  Notification,
  ScanLog,
  Source,
  Startup,
} from '../models/index.js';
import { isDbConnected } from '../config/db.js';
import { getSchedulerStatus } from '../jobs/scheduler.js';
import { getIntegrationsOverview } from '../services/integrationStatus.js';

function parseDemoFlag(req) {
  return String(req.query.demo || 'false').toLowerCase() === 'true';
}

export async function getOverview(req, res, next) {
  try {
    const isDemo = parseDemoFlag(req);
    const scheduler = getSchedulerStatus();
    const integrations = getIntegrationsOverview();

    if (!isDbConnected()) {
      return res.json({
        ok: true,
        dbConnected: false,
        isDemo,
        stats: {
          totalStartups: 0,
          eventsLast24h: 0,
          eventsLast7d: 0,
          seedStartups: 0,
          seriesAStartups: 0,
          aiStartups: 0,
          highPriority: 0,
          verifiedHiring: 0,
        },
        recentEvents: [],
        scheduler,
        integrations,
        systemSummary: {
          activeSources: 0,
          failedSources: 0,
          articlesProcessed: 0,
          lastSuccessfulScan: null,
        },
      });
    }

    const baseFilter = { isDemo };
    const now = Date.now();
    const since24h = new Date(now - 24 * 60 * 60 * 1000);
    const since7d = new Date(now - 7 * 24 * 60 * 60 * 1000);

    const [
      totalStartups,
      eventsLast24h,
      eventsLast7d,
      seedStartups,
      seriesAStartups,
      aiStartups,
      highPriority,
      verifiedHiring,
      recentEvents,
      activeSources,
      failedSources,
      articlesProcessed,
      lastScan,
    ] = await Promise.all([
      Startup.countDocuments(baseFilter),
      FundingEvent.countDocuments({ ...baseFilter, detectedAt: { $gte: since24h } }),
      FundingEvent.countDocuments({ ...baseFilter, detectedAt: { $gte: since7d } }),
      FundingEvent.countDocuments({ ...baseFilter, fundingStage: 'Seed' }),
      FundingEvent.countDocuments({ ...baseFilter, fundingStage: 'Series A' }),
      FundingEvent.countDocuments({
        ...baseFilter,
        industries: { $in: ['Artificial Intelligence', 'Generative AI', 'Machine Learning'] },
      }),
      FundingEvent.countDocuments({ ...baseFilter, priorityScore: { $gte: 80 } }),
      FundingEvent.countDocuments({ ...baseFilter, hasVerifiedHiringSignal: true }),
      FundingEvent.find(baseFilter)
        .populate('startup', 'name saved website linkedIn')
        .sort({ detectedAt: -1 })
        .limit(8),
      Source.countDocuments({ active: true }),
      Source.countDocuments({ active: true, consecutiveFailures: { $gt: 0 } }),
      NewsArticle.countDocuments({ status: { $in: ['processed', 'duplicate', 'ignored'] } }),
      ScanLog.findOne({ status: { $in: ['completed', 'partial'] } }).sort({ finishedAt: -1 }),
    ]);

    res.json({
      ok: true,
      dbConnected: true,
      isDemo,
      stats: {
        totalStartups,
        eventsLast24h,
        eventsLast7d,
        seedStartups,
        seriesAStartups,
        aiStartups,
        highPriority,
        verifiedHiring,
      },
      recentEvents,
      scheduler,
      integrations,
      systemSummary: {
        activeSources,
        failedSources,
        articlesProcessed,
        lastSuccessfulScan: lastScan?.finishedAt || null,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getAnalytics(req, res, next) {
  try {
    const isDemo = parseDemoFlag(req);
    const match = { isDemo };

    const [overTime, byStage, byIndustry, byLocation, priorityDistribution, highPriorityList] =
      await Promise.all([
        FundingEvent.aggregate([
          { $match: match },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: '%Y-%m-%d',
                  date: { $ifNull: ['$announcementDate', '$detectedAt'] },
                },
              },
              count: { $sum: 1 },
              avgScore: { $avg: '$priorityScore' },
            },
          },
          { $sort: { _id: 1 } },
          { $limit: 30 },
        ]),
        FundingEvent.aggregate([
          { $match: match },
          { $group: { _id: '$fundingStage', count: { $sum: 1 } } },
          { $sort: { count: -1 } },
        ]),
        FundingEvent.aggregate([
          { $match: match },
          { $unwind: { path: '$industries', preserveNullAndEmptyArrays: false } },
          { $group: { _id: '$industries', count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 10 },
        ]),
        FundingEvent.aggregate([
          { $match: match },
          {
            $group: {
              _id: { $cond: ['$isIndia', 'India', 'Global'] },
              count: { $sum: 1 },
            },
          },
        ]),
        FundingEvent.aggregate([
          { $match: match },
          { $group: { _id: '$priorityBand', count: { $sum: 1 } } },
        ]),
        FundingEvent.find({ ...match, priorityScore: { $gte: 80 } })
          .sort({ priorityScore: -1, detectedAt: -1 })
          .limit(10)
          .select('startupName fundingStage fundingAmount location priorityScore industries detectedAt primarySourceUrl'),
      ]);

    res.json({
      ok: true,
      isDemo,
      overTime: overTime.map((x) => ({ date: x._id, count: x.count, avgScore: Math.round(x.avgScore || 0) })),
      byStage: byStage.map((x) => ({ stage: x._id || 'Undisclosed', count: x.count })),
      byIndustry: byIndustry.map((x) => ({ industry: x._id, count: x.count })),
      byLocation: byLocation.map((x) => ({ region: x._id, count: x.count })),
      priorityDistribution: priorityDistribution.map((x) => ({ band: x._id, count: x.count })),
      highPriorityList,
    });
  } catch (error) {
    next(error);
  }
}

export async function getSystemHealth(req, res, next) {
  try {
    const scheduler = getSchedulerStatus();
    const integrations = getIntegrationsOverview();

    if (!isDbConnected()) {
      return res.json({
        ok: true,
        dbConnected: false,
        scheduler,
        integrations,
        sources: { total: 0, active: 0, failed: 0 },
        articles: { total: 0, processed: 0, relevant: 0, ignored: 0, duplicate: 0, failed: 0 },
        events: { total: 0 },
        notifications: { total: 0, sent: 0, failed: 0, pending: 0, lastSentAt: null },
        recentScans: [],
      });
    }

    const [
      totalSources,
      activeSources,
      failedSources,
      articleStats,
      totalEvents,
      notifStats,
      lastSentNotif,
      recentScans,
      lastSuccessfulScan,
    ] = await Promise.all([
      Source.countDocuments({}),
      Source.countDocuments({ active: true }),
      Source.countDocuments({ active: true, consecutiveFailures: { $gt: 0 } }),
      NewsArticle.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      FundingEvent.countDocuments({ isDemo: false }),
      Notification.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Notification.findOne({ status: 'sent' }).sort({ sentAt: -1 }).select('sentAt'),
      ScanLog.find({}).sort({ startedAt: -1 }).limit(15),
      ScanLog.findOne({ status: { $in: ['completed', 'partial'] } }).sort({ finishedAt: -1 }),
    ]);

    const articleMap = Object.fromEntries(articleStats.map((a) => [a._id, a.count]));
    const notifMap = Object.fromEntries(notifStats.map((n) => [n._id, n.count]));

    res.json({
      ok: true,
      dbConnected: true,
      scheduler,
      integrations,
      lastSuccessfulScan: lastSuccessfulScan?.finishedAt || null,
      sources: { total: totalSources, active: activeSources, failed: failedSources },
      articles: {
        total: Object.values(articleMap).reduce((a, b) => a + b, 0),
        processed: articleMap.processed || 0,
        relevant: articleMap.relevant || 0,
        ignored: articleMap.ignored || 0,
        duplicate: articleMap.duplicate || 0,
        failed: articleMap.failed || 0,
      },
      events: { total: totalEvents },
      notifications: {
        total: Object.values(notifMap).reduce((a, b) => a + b, 0),
        sent: notifMap.sent || 0,
        failed: notifMap.failed || 0,
        pending: notifMap.pending || 0,
        lastSentAt: lastSentNotif?.sentAt || null,
      },
      recentScans,
    });
  } catch (error) {
    next(error);
  }
}

import { FundingEvent } from '../models/index.js';

export async function listFundingEvents(req, res, next) {
  try {
    const {
      search = '',
      stage,
      industry,
      location,
      region,
      minScore,
      minAmountUsd,
      source,
      days,
      verifiedHiring,
      sort = 'latest',
      page = '1',
      limit = '20',
      demo = 'false',
    } = req.query;

    const filter = { isDemo: String(demo).toLowerCase() === 'true' };

    if (search.trim()) {
      const safe = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { startupName: { $regex: safe, $options: 'i' } },
        { description: { $regex: safe, $options: 'i' } },
        { industries: { $regex: safe, $options: 'i' } },
        { investors: { $regex: safe, $options: 'i' } },
      ];
    }

    if (stage && stage !== 'all') {
      filter.fundingStage = { $in: stage.split(',').map((s) => s.trim()) };
    }

    if (industry && industry !== 'all') {
      filter.industries = { $in: industry.split(',').map((s) => s.trim()) };
    }

    if (region === 'india') filter.isIndia = true;
    else if (region === 'global') filter.isIndia = false;

    if (location && location.trim()) {
      const safeLoc = location.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.location = { $regex: safeLoc, $options: 'i' };
    }

    if (minScore !== undefined && minScore !== '') {
      const scoreNum = Number(minScore);
      if (Number.isFinite(scoreNum)) filter.priorityScore = { $gte: scoreNum };
    }

    if (minAmountUsd !== undefined && minAmountUsd !== '') {
      const amtNum = Number(minAmountUsd);
      if (Number.isFinite(amtNum) && amtNum > 0) filter.fundingAmountUsd = { $gte: amtNum };
    }

    if (source && source.trim() && source !== 'all') {
      const safeSrc = source.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.primarySourceName = { $regex: safeSrc, $options: 'i' };
    }

    if (days !== undefined && days !== '' && days !== 'all') {
      const daysNum = Number(days);
      if (Number.isFinite(daysNum) && daysNum > 0) {
        filter.detectedAt = { $gte: new Date(Date.now() - daysNum * 24 * 60 * 60 * 1000) };
      }
    }

    if (verifiedHiring === 'true') {
      filter.hasVerifiedHiringSignal = true;
    }

    let sortObj = { detectedAt: -1 };
    if (sort === 'score') sortObj = { priorityScore: -1, detectedAt: -1 };
    else if (sort === 'amount') sortObj = { fundingAmountUsd: -1, detectedAt: -1 };
    else if (sort === 'announced') sortObj = { announcementDate: -1, detectedAt: -1 };

    const pageNum = Math.max(1, Number.parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, Number.parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const [items, total] = await Promise.all([
      FundingEvent.find(filter)
        .populate('startup', 'name saved website linkedIn logoUrl totalRounds')
        .sort(sortObj)
        .skip(skip)
        .limit(limitNum),
      FundingEvent.countDocuments(filter),
    ]);

    res.json({
      ok: true,
      items,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getFundingEventById(req, res, next) {
  try {
    const event = await FundingEvent.findById(req.params.id).populate('startup');
    if (!event) {
      return res.status(404).json({ ok: false, error: 'Funding event not found' });
    }

    const fundingHistory = await FundingEvent.find({ startup: event.startup._id })
      .sort({ announcementDate: -1, detectedAt: -1 })
      .select('fundingStage fundingAmount announcementDate detectedAt priorityScore primarySourceName primarySourceUrl');

    res.json({
      ok: true,
      event,
      fundingHistory,
    });
  } catch (error) {
    next(error);
  }
}

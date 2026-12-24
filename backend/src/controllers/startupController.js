import { FundingEvent, Startup } from '../models/index.js';

export async function listSavedStartups(req, res, next) {
  try {
    const isDemo = String(req.query.demo || 'false').toLowerCase() === 'true';
    const startups = await Startup.find({ saved: true, isDemo }).sort({ savedAt: -1, updatedAt: -1 });
    res.json({ ok: true, items: startups });
  } catch (error) {
    next(error);
  }
}

export async function getStartupById(req, res, next) {
  try {
    const startup = await Startup.findById(req.params.id);
    if (!startup) {
      return res.status(404).json({ ok: false, error: 'Startup not found' });
    }

    const fundingEvents = await FundingEvent.find({ startup: startup._id }).sort({
      announcementDate: -1,
      detectedAt: -1,
    });

    res.json({ ok: true, startup, fundingEvents });
  } catch (error) {
    next(error);
  }
}

export async function toggleSaveStartup(req, res, next) {
  try {
    const startup = await Startup.findById(req.params.id);
    if (!startup) {
      return res.status(404).json({ ok: false, error: 'Startup not found' });
    }

    const desired = typeof req.body?.saved === 'boolean' ? req.body.saved : !startup.saved;
    startup.saved = desired;
    startup.savedAt = desired ? new Date() : null;
    if (typeof req.body?.notes === 'string') {
      startup.notes = req.body.notes.slice(0, 2000);
    }
    await startup.save();

    res.json({ ok: true, startup });
  } catch (error) {
    next(error);
  }
}

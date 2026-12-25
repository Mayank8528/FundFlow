import { ActivityLog, APPLICATION_STAGES, Application } from './crm.model.js';
import { createApplication, getCrmAnalytics, updateApplication } from './crm.service.js';

export async function handleListApplications(req, res, next) {
  try {
    const filter = {};
    if (req.query.stage && req.query.stage !== 'all') filter.stage = req.query.stage;
    if (req.query.startupId) filter.startupId = req.query.startupId;
    const items = await Application.find(filter)
      .populate('startupId', 'name latestFundingStage latestFundingAmount hiringStatus')
      .populate('contactId', 'name designation publicEmail linkedInUrl')
      .populate('jobId', 'jobTitle jobType matchScore verificationStatus')
      .populate('resumeId', 'name versionTag')
      .sort({ updatedAt: -1 })
      .limit(100);
    res.json({ ok: true, items, stages: APPLICATION_STAGES });
  } catch (error) {
    next(error);
  }
}

export async function handleCreateApplication(req, res, next) {
  try {
    const application = await createApplication(req.body || {});
    res.status(201).json({ ok: true, application });
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateApplication(req, res, next) {
  try {
    const application = await updateApplication(req.params.id, req.body || {});
    res.json({ ok: true, application });
  } catch (error) {
    next(error);
  }
}

export async function handleDeleteApplication(req, res, next) {
  try {
    const deleted = await Application.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ ok: false, error: 'Application not found' });
    res.json({ ok: true, deletedId: req.params.id });
  } catch (error) {
    next(error);
  }
}

export async function handleCrmAnalytics(req, res, next) {
  try {
    const analytics = await getCrmAnalytics();
    res.json({ ok: true, ...analytics });
  } catch (error) {
    next(error);
  }
}

export async function handleListActivity(req, res, next) {
  try {
    const filter = req.query.startupId ? { startupId: req.query.startupId } : {};
    const items = await ActivityLog.find(filter).sort({ occurredAt: -1 }).limit(50);
    res.json({ ok: true, items });
  } catch (error) {
    next(error);
  }
}

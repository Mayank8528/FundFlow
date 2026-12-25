import { FollowUp, OutreachMessage } from './outreach.model.js';
import {
  approveOutreachMessage,
  createOutreachDraft,
  markOutreachReplied,
  scheduleFollowUpSequence,
  sendApprovedEmailOutreach,
  updateOutreachDraft,
} from './outreach.service.js';

export async function handleListOutreach(req, res, next) {
  try {
    const filter = {};
    if (req.query.approvalStatus && req.query.approvalStatus !== 'all') {
      filter.approvalStatus = req.query.approvalStatus;
    }
    if (req.query.startupId) filter.startupId = req.query.startupId;
    const items = await OutreachMessage.find(filter)
      .populate('startupId', 'name latestFundingStage latestFundingAmount')
      .populate('contactId', 'name designation roleType linkedInUrl publicEmail status')
      .populate('jobId', 'jobTitle jobType')
      .populate('resumeId', 'name versionTag fileMeta.originalName parseStatus')
      .sort({ createdAt: -1 })
      .limit(100);
    res.json({ ok: true, items });
  } catch (error) {
    next(error);
  }
}

export async function handleGenerateOutreach(req, res, next) {
  try {
    const message = await createOutreachDraft(req.body || {});
    res.status(201).json({ ok: true, message });
  } catch (error) {
    next(error);
  }
}

export async function handleEditOutreach(req, res, next) {
  try {
    const message = await updateOutreachDraft(req.params.id, req.body || {});
    res.json({ ok: true, message });
  } catch (error) {
    next(error);
  }
}

export async function handleApproveOutreach(req, res, next) {
  try {
    const approved = req.body?.approved !== false;
    const message = await approveOutreachMessage(req.params.id, approved);
    res.json({ ok: true, message });
  } catch (error) {
    next(error);
  }
}

export async function handleSendOutreach(req, res, next) {
  try {
    const message = await sendApprovedEmailOutreach(req.params.id, {
      scheduleFollowUps: req.body?.scheduleFollowUps !== false,
      attachResume: req.body?.attachResume === true,
      resumeId: req.body?.resumeId || null,
    });
    res.json({ ok: true, message });
  } catch (error) {
    next(error);
  }
}

export async function handleMarkReplied(req, res, next) {
  try {
    const result = await markOutreachReplied(req.params.id, req.body?.replyNotes || '');
    res.json({ ok: true, ...result });
  } catch (error) {
    next(error);
  }
}

export async function handleListFollowUps(req, res, next) {
  try {
    const filter = {};
    if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
    const items = await FollowUp.find(filter)
      .populate('startupId', 'name')
      .populate('contactId', 'name designation publicEmail linkedInUrl status')
      .sort({ dueAt: 1 })
      .limit(100);
    res.json({ ok: true, items });
  } catch (error) {
    next(error);
  }
}

export async function handleScheduleFollowUps(req, res, next) {
  try {
    const created = await scheduleFollowUpSequence(req.body || {});
    res.status(201).json({ ok: true, items: created });
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateFollowUpStatus(req, res, next) {
  try {
    const allowed = ['scheduled', 'approved', 'sent', 'cancelled_replied', 'dismissed'];
    if (!allowed.includes(req.body?.status)) {
      return res.status(400).json({ ok: false, error: 'Invalid follow-up status' });
    }
    const fu = await FollowUp.findByIdAndUpdate(
      req.params.id,
      { $set: { status: req.body.status } },
      { new: true }
    );
    if (!fu) return res.status(404).json({ ok: false, error: 'Follow-up not found' });
    res.json({ ok: true, followUp: fu });
  } catch (error) {
    next(error);
  }
}

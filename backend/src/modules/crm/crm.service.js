import { Startup } from '../../models/index.js';
import { Job } from '../hiring/hiring.model.js';
import { Contact } from '../contacts/contact.model.js';
import { FollowUp, OutreachMessage } from '../outreach/outreach.model.js';
import { ActivityLog, APPLICATION_STAGES, Application } from './crm.model.js';

export async function logActivity({ startupId = null, entityType, entityId = null, action, summary }) {
  try {
    return await ActivityLog.create({
      startupId,
      entityType,
      entityId,
      action,
      summary,
      occurredAt: new Date(),
    });
  } catch {
    return null;
  }
}

export function buildApplicationKey(startupId, jobId) {
  return `${String(startupId)}::${jobId ? String(jobId) : 'general'}`;
}

export async function createApplication(payload = {}) {
  const { startupId, jobId = null, contactId = null, resumeId = null, stage = 'Shortlisted', notes = '', nextActionDate = null } = payload;
  const startup = await Startup.findById(startupId);
  if (!startup) throw Object.assign(new Error('Startup not found'), { statusCode: 404 });

  if (!APPLICATION_STAGES.includes(stage)) {
    throw Object.assign(new Error(`Invalid stage. Must be one of: ${APPLICATION_STAGES.join(', ')}`), { statusCode: 400 });
  }

  const job = jobId ? await Job.findById(jobId) : null;
  const uniqueApplicationKey = buildApplicationKey(startup._id, job?._id || null);
  const existing = await Application.findOne({ uniqueApplicationKey });
  if (existing) {
    throw Object.assign(new Error('An application record already exists for this startup/job.'), { statusCode: 409 });
  }

  const appDoc = await Application.create({
    startupId: startup._id,
    companyName: startup.name,
    jobId: job?._id || null,
    jobTitle: job?.jobTitle || null,
    contactId: contactId || null,
    resumeId: resumeId || null,
    uniqueApplicationKey,
    stage,
    appliedAt: stage === 'Contacted' ? new Date() : null,
    nextActionDate: nextActionDate ? new Date(nextActionDate) : null,
    notes: String(notes || '').trim(),
    stageHistory: [{ stage, note: 'Created', changedAt: new Date() }],
  });

  await logActivity({
    startupId: startup._id,
    entityType: 'application',
    entityId: appDoc._id,
    action: 'created',
    summary: `Added ${startup.name}${job ? ` (${job.jobTitle})` : ''} to CRM as ${stage}`,
  });

  return appDoc;
}

export async function updateApplication(id, payload = {}) {
  const appDoc = await Application.findById(id);
  if (!appDoc) throw Object.assign(new Error('Application not found'), { statusCode: 404 });

  if (payload.stage && payload.stage !== appDoc.stage) {
    if (!APPLICATION_STAGES.includes(payload.stage)) {
      throw Object.assign(new Error('Invalid CRM stage'), { statusCode: 400 });
    }
    appDoc.stage = payload.stage;
    appDoc.stageHistory.push({
      stage: payload.stage,
      note: String(payload.stageNote || '').slice(0, 240),
      changedAt: new Date(),
    });
    if (payload.stage === 'Contacted' && !appDoc.appliedAt) appDoc.appliedAt = new Date();

    // Auto-stop follow-ups when application reaches Replied/Interview/Offer/Rejected
    if (['Replied', 'Interview', 'Offer', 'Rejected'].includes(payload.stage)) {
      await FollowUp.updateMany(
        {
          $or: [
            { applicationId: appDoc._id },
            ...(appDoc.contactId ? [{ contactId: appDoc.contactId }] : []),
          ],
          status: { $in: ['scheduled', 'reminded', 'approved'] },
        },
        { $set: { status: 'cancelled_replied' } }
      );
    }

    await logActivity({
      startupId: appDoc.startupId,
      entityType: 'application',
      entityId: appDoc._id,
      action: 'stage_changed',
      summary: `${appDoc.companyName} moved to ${payload.stage}`,
    });
  }

  if (payload.notes !== undefined) appDoc.notes = String(payload.notes || '').trim();
  if (payload.contactId !== undefined) appDoc.contactId = payload.contactId || null;
  if (payload.resumeId !== undefined) appDoc.resumeId = payload.resumeId || null;
  if (payload.nextActionDate !== undefined) {
    appDoc.nextActionDate = payload.nextActionDate ? new Date(payload.nextActionDate) : null;
  }

  await appDoc.save();
  return appDoc;
}

export async function getCrmAnalytics() {
  const [
    totalContacts,
    totalDrafts,
    totalSent,
    totalReplies,
    totalApplications,
    interviews,
    offers,
    stageBreakdown,
    byApproach,
    byJobCategory,
    recentActivity,
    pendingFollowUps,
  ] = await Promise.all([
    Contact.countDocuments({}),
    OutreachMessage.countDocuments({ approvalStatus: { $in: ['draft', 'approved'] } }),
    OutreachMessage.countDocuments({ approvalStatus: 'sent' }),
    OutreachMessage.countDocuments({ repliedAt: { $ne: null } }),
    Application.countDocuments({}),
    Application.countDocuments({ stage: 'Interview' }),
    Application.countDocuments({ stage: 'Offer' }),
    Application.aggregate([{ $group: { _id: '$stage', count: { $sum: 1 } } }]),
    OutreachMessage.aggregate([
      {
        $group: {
          _id: '$approachTag',
          sent: { $sum: { $cond: [{ $eq: ['$approvalStatus', 'sent'] }, 1, 0] } },
          replied: { $sum: { $cond: [{ $ne: ['$repliedAt', null] }, 1, 0] } },
        },
      },
    ]),
    Application.aggregate([
      {
        $lookup: {
          from: 'jobs',
          localField: 'jobId',
          foreignField: '_id',
          as: 'job',
        },
      },
      { $unwind: { path: '$job', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: { $ifNull: ['$job.roleCategory', 'general'] },
          total: { $sum: 1 },
          replied: { $sum: { $cond: [{ $in: ['$stage', ['Replied', 'Interview', 'Offer']] }, 1, 0] } },
        },
      },
    ]),
    ActivityLog.find({}).sort({ occurredAt: -1 }).limit(20),
    FollowUp.countDocuments({ status: { $in: ['scheduled', 'reminded'] } }),
  ]);

  const pct = (num, den) => (den > 0 ? Math.round((num / den) * 1000) / 10 : 0);

  return {
    totals: {
      totalContacts,
      totalDrafts,
      totalSent,
      totalReplies,
      totalApplications,
      interviews,
      offers,
      pendingFollowUps,
    },
    conversionRates: {
      replyRate: pct(totalReplies, totalSent),
      interviewRate: pct(interviews, totalApplications),
      offerRate: pct(offers, interviews),
    },
    stageBreakdown: stageBreakdown.map((s) => ({ stage: s._id, count: s.count })),
    byApproach: byApproach.map((a) => ({
      approach: a._id || 'default',
      sent: a.sent,
      replied: a.replied,
      replyRate: pct(a.replied, a.sent),
    })),
    byJobCategory: byJobCategory.map((c) => ({
      category: c._id,
      total: c.total,
      replied: c.replied,
    })),
    recentActivity,
  };
}

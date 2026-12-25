import { FundingEvent, Startup } from '../../models/index.js';
import { Contact } from '../contacts/contact.model.js';
import { Job } from '../hiring/hiring.model.js';
import { getOrCreateCandidateProfile } from '../candidate/candidate.service.js';
import { FollowUp, OutreachMessage } from './outreach.model.js';
import { generateOutreachDraft } from './outreach.generator.js';
import { deliverEmail, isEmailConfigured } from '../../services/emailService.js';
import { logActivity } from '../crm/crm.service.js';
import { Resume } from '../resumes/resume.model.js';

export async function createOutreachDraft(payload = {}) {
  const {
    startupId,
    contactId,
    jobId = null,
    resumeId = null,
    channel = 'email',
    messageType = 'initial',
    approachTag = 'funding_first_mover',
  } = payload;

  const [startup, contact, candidate] = await Promise.all([
    Startup.findById(startupId),
    Contact.findById(contactId),
    getOrCreateCandidateProfile(),
  ]);
  if (!startup) throw Object.assign(new Error('Startup not found'), { statusCode: 404 });
  if (!contact) throw Object.assign(new Error('Contact not found'), { statusCode: 404 });

  const [fundingEvent, job, resume] = await Promise.all([
    FundingEvent.findOne({ startup: startup._id }).sort({ announcementDate: -1, detectedAt: -1 }),
    jobId ? Job.findById(jobId) : Promise.resolve(null),
    resumeId ? Resume.findById(resumeId) : Resume.findOne({ isDefault: true }),
  ]);

  const draft = await generateOutreachDraft({
    startup,
    fundingEvent,
    contact,
    job,
    candidate,
    resume,
    channel,
    messageType,
    approachTag,
  });

  const msg = await OutreachMessage.create({
    startupId: startup._id,
    jobId: job?._id || null,
    contactId: contact._id,
    channel,
    messageType,
    subject: draft.subject,
    body: draft.body,
    approachTag,
    approvalStatus: 'draft',
    generatedBy: draft.generatedBy,
  });

  await logActivity({
    startupId: startup._id,
    entityType: 'outreach',
    entityId: msg._id,
    action: 'draft_created',
    summary: `Drafted ${channel} outreach to ${contact.name} (${draft.generatedBy})`,
  });

  return msg;
}

export async function updateOutreachDraft(id, payload = {}) {
  const msg = await OutreachMessage.findById(id);
  if (!msg) throw Object.assign(new Error('Outreach message not found'), { statusCode: 404 });
  if (msg.approvalStatus === 'sent') {
    throw Object.assign(new Error('Sent messages cannot be edited.'), { statusCode: 400 });
  }

  if (typeof payload.subject === 'string') msg.subject = payload.subject.trim();
  if (typeof payload.body === 'string' && payload.body.trim()) msg.body = payload.body.trim();
  if (typeof payload.approachTag === 'string') msg.approachTag = payload.approachTag.trim();

  // Editing resets approved status back to draft so human must re-approve before sending
  if (msg.approvalStatus === 'approved' && (payload.subject !== undefined || payload.body !== undefined)) {
    msg.approvalStatus = 'draft';
    msg.approvedAt = null;
  }

  await msg.save();
  return msg;
}

export async function approveOutreachMessage(id, approved = true) {
  const msg = await OutreachMessage.findById(id);
  if (!msg) throw Object.assign(new Error('Outreach message not found'), { statusCode: 404 });
  if (msg.approvalStatus === 'sent') {
    throw Object.assign(new Error('Message has already been sent.'), { statusCode: 400 });
  }

  msg.approvalStatus = approved ? 'approved' : 'rejected';
  msg.approvedAt = approved ? new Date() : null;
  await msg.save();

  await logActivity({
    startupId: msg.startupId,
    entityType: 'outreach',
    entityId: msg._id,
    action: approved ? 'approved' : 'rejected',
    summary: `Outreach message ${approved ? 'approved for sending' : 'rejected'}`,
  });

  return msg;
}

/**
 * Schedules suggested 3-day (first) and 7-day (final) follow-up reminders.
 * Follow-ups NEVER auto-send — they remind the user to approve & send manually.
 */
export async function scheduleFollowUpSequence({
  startupId,
  contactId,
  applicationId = null,
  outreachMessageId = null,
  firstDays = 3,
  finalDays = 7,
}) {
  const now = Date.now();
  const created = [];

  for (const [step, days] of [
    [1, Math.max(1, Number(firstDays) || 3)],
    [2, Math.max(2, Number(finalDays) || 7)],
  ]) {
    const dueAt = new Date(now + days * 24 * 60 * 60 * 1000);
    const fu = await FollowUp.create({
      startupId,
      contactId,
      applicationId,
      outreachMessageId,
      sequenceStep: step,
      dueAt,
      status: 'scheduled',
      draftSubject: step === 1 ? 'Quick follow-up on engineering role' : 'Final follow-up note',
      draftBody: '',
    });
    created.push(fu);
  }

  return created;
}

export async function cancelPendingFollowUpsForContact(contactId) {
  const res = await FollowUp.updateMany(
    { contactId, status: { $in: ['scheduled', 'reminded', 'approved'] } },
    { $set: { status: 'cancelled_replied' } }
  );
  return res.modifiedCount || 0;
}

/**
 * Explicitly sends an APPROVED email outreach message via V1's Gmail SMTP transport.
 * HARD SAFETY GATE: refuses to send unless approvalStatus === 'approved' AND contact has a valid publicEmail.
 */
export async function sendApprovedEmailOutreach(id, { scheduleFollowUps = true } = {}) {
  const msg = await OutreachMessage.findById(id).populate('contactId');
  if (!msg) throw Object.assign(new Error('Outreach message not found'), { statusCode: 404 });

  if (msg.approvalStatus !== 'approved') {
    throw Object.assign(
      new Error('Human approval required before sending. Approve the draft first.'),
      { statusCode: 403 }
    );
  }
  if (!['email', 'email_followup'].includes(msg.channel)) {
    throw Object.assign(
      new Error('Only email messages can be sent via Gmail SMTP. LinkedIn messages must be copied and sent manually.'),
      { statusCode: 400 }
    );
  }

  const contact = msg.contactId;
  if (!contact?.publicEmail) {
    throw Object.assign(
      new Error('Contact has no verified publicEmail address. Add one manually before sending.'),
      { statusCode: 400 }
    );
  }
  if (!isEmailConfigured()) {
    throw Object.assign(new Error('Gmail SMTP is not configured.'), { statusCode: 503 });
  }

  try {
    await deliverEmail({
      to: contact.publicEmail,
      subject: msg.subject || 'Software Engineering Opportunity',
      text: msg.body,
      html: `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#111827;white-space:pre-line;">${msg.body
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')}</div>`,
    });

    msg.approvalStatus = 'sent';
    msg.sentAt = new Date();
    msg.lastError = null;
    await msg.save();

    contact.status = 'Contacted';
    await contact.save();

    await logActivity({
      startupId: msg.startupId,
      entityType: 'outreach',
      entityId: msg._id,
      action: 'sent',
      summary: `Sent approved email to ${contact.name} <${contact.publicEmail}>`,
    });

    if (scheduleFollowUps && msg.messageType === 'initial') {
      await scheduleFollowUpSequence({
        startupId: msg.startupId,
        contactId: contact._id,
        outreachMessageId: msg._id,
      });
    }

    return msg;
  } catch (error) {
    msg.lastError = error.message;
    await msg.save();
    throw error;
  }
}

export async function markOutreachReplied(id, replyNotes = '') {
  const msg = await OutreachMessage.findById(id);
  if (!msg) throw Object.assign(new Error('Outreach message not found'), { statusCode: 404 });

  msg.repliedAt = new Date();
  msg.replyNotes = String(replyNotes || '').trim();
  await msg.save();

  await Contact.updateOne({ _id: msg.contactId }, { $set: { status: 'Replied' } });
  const cancelledFollowUps = await cancelPendingFollowUpsForContact(msg.contactId);

  await logActivity({
    startupId: msg.startupId,
    entityType: 'outreach',
    entityId: msg._id,
    action: 'replied',
    summary: `Reply recorded — auto-cancelled ${cancelledFollowUps} pending follow-up(s)`,
  });

  return { message: msg, cancelledFollowUps };
}

import cron from 'node-cron';
import { FollowUp } from './outreach.model.js';
import { UserSettings } from '../../models/index.js';
import { deliverEmail, isEmailConfigured, resolveRecipient } from '../../services/emailService.js';
import { logger } from '../../utils/logger.js';

let reminderTask = null;
let isReminderRunning = false;

/**
 * Checks for due follow-ups every hour and sends a REMINDER ONLY to the candidate's
 * own NOTIFICATION_EMAIL inbox. NEVER sends follow-ups to external founders automatically.
 */
export async function processDueFollowUpReminders() {
  if (isReminderRunning) {
    return { reminded: 0, skipped: true, reason: 'Reminder check already running' };
  }
  isReminderRunning = true;
  try {
    const due = await FollowUp.find({
      status: 'scheduled',
      dueAt: { $lte: new Date() },
    })
      .populate('contactId', 'name companyName status')
      .limit(25);

    if (due.length === 0) return { reminded: 0 };

    const activeDue = [];
    for (const fu of due) {
      if (fu.contactId?.status === 'Replied') {
        fu.status = 'cancelled_replied';
        await fu.save();
      } else {
        activeDue.push(fu);
      }
    }

    const settings = await UserSettings.findOne({ key: 'default' }).catch(() => null);
    const recipient = resolveRecipient(settings);
    if (activeDue.length === 0 || !isEmailConfigured() || !recipient) {
      return { reminded: 0 };
    }

    const lines = activeDue
      .map(
        (f) =>
          `- Step ${f.sequenceStep} follow-up for ${f.contactId?.name || 'Contact'} @ ${f.contactId?.companyName || 'Startup'} (due ${f.dueAt.toISOString().slice(0, 10)})`
      )
      .join('\n');

    try {
      await deliverEmail({
        to: recipient,
        subject: `FundFlow V3 Reminder: ${activeDue.length} Follow-Up(s) Ready for Your Approval`,
        text: `These follow-ups are due. Open FundFlow to review, edit, and manually approve before sending:\n\n${lines}`,
        html: `<div style="font-family:Arial,sans-serif;padding:16px;background:#0D1322;color:#E2E8F0;border-radius:10px;">
        <h3 style="margin-top:0;color:#818CF8;">FundFlow V3 — Follow-Up Reminder</h3>
        <p>${activeDue.length} follow-up(s) are ready for your review and approval (nothing is auto-sent):</p>
        <pre style="white-space:pre-line;font-family:inherit;color:#CBD5E1;">${lines}</pre>
      </div>`,
      });

      const ids = activeDue.map((f) => f._id);
      await FollowUp.updateMany(
        { _id: { $in: ids } },
        { $set: { status: 'reminded', remindedAt: new Date() } }
      );
      return { reminded: activeDue.length };
    } catch (err) {
      logger.warn('Follow-up reminder email failed', { error: err.message });
      return { reminded: 0, error: err.message };
    }
  } finally {
    isReminderRunning = false;
  }
}

export function startFollowUpScheduler() {
  stopFollowUpScheduler();
  reminderTask = cron.schedule('0 * * * *', async () => {
    await processDueFollowUpReminders().catch(() => {});
  });
  logger.info('FundFlow V3 follow-up reminder scheduler started (hourly, reminders only)');
}

export function stopFollowUpScheduler() {
  if (reminderTask) {
    reminderTask.stop();
    reminderTask = null;
  }
}

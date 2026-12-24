import { Notification } from '../models/index.js';
import { retryFailedNotifications } from '../services/emailService.js';

export async function listNotifications(req, res, next) {
  try {
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit || '30', 10) || 30));
    const items = await Notification.find({})
      .populate('fundingEvent', 'startupName fundingStage fundingAmount priorityScore')
      .sort({ createdAt: -1 })
      .limit(limit);

    res.json({ ok: true, items });
  } catch (error) {
    next(error);
  }
}

export async function retryNotifications(req, res, next) {
  try {
    const result = await retryFailedNotifications();
    res.json({ ok: true, ...result });
  } catch (error) {
    next(error);
  }
}

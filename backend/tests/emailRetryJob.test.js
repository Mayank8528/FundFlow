import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { createSessionToken } from '../src/middleware/authGuard.js';
import { EmailRetryJob, FundingEvent, Notification } from '../src/models/index.js';
import {
  buildRetryEligibleQuery,
  processEmailRetryJob,
  queueEmailRetryJob,
  recoverInterruptedRetryJobs,
} from '../src/services/emailRetryJobService.js';

test('buildRetryEligibleQuery excludes exhausted unless explicitly requested and protects non-immediate/sent rows', () => {
  const normal = buildRetryEligibleQuery({ includeExhausted: false });
  assert.equal(normal.status, 'failed');
  assert.equal(normal.notificationType, 'immediate');
  assert.deepEqual(normal.processingLock, { $ne: true });
  assert.deepEqual(normal.$expr, { $lt: ['$attempts', '$maxAttempts'] });

  const exhausted = buildRetryEligibleQuery({ includeExhausted: true });
  assert.equal(exhausted.status, 'failed');
  assert.equal(exhausted.notificationType, 'immediate');
  assert.equal(exhausted.$expr, undefined);
});

/**
 * Lightweight in-memory stub harness for Mongoose models (zero production DB touches!).
 */
function stubModels({ notifications = [], events = {}, initialJobs = [] }) {
  const orig = {
    jFindOne: EmailRetryJob.findOne,
    jCreate: EmailRetryJob.create,
    jUpdateMany: EmailRetryJob.updateMany,
    jFindOneAndUpdate: EmailRetryJob.findOneAndUpdate,
    nFind: Notification.find,
    nFindOneAndUpdate: Notification.findOneAndUpdate,
    nUpdateMany: Notification.updateMany,
    eFindById: FundingEvent.findById,
    eUpdateOne: FundingEvent.updateOne,
  };

  const jobs = [...initialJobs];
  const notifs = new Map(notifications.map((n) => [String(n._id), {
    save: async function () { return this; },
    ...n,
  }]));

  const makeJobDoc = (doc) => ({
    ...doc,
    processedCount: doc.processedCount || 0,
    sentCount: doc.sentCount || 0,
    failedCount: doc.failedCount || 0,
    skippedCount: doc.skippedCount || 0,
    itemResults: doc.itemResults || [],
    save: async function () { return this; },
  });

  EmailRetryJob.findOne = (q) => ({
    select: async () => jobs.find((j) => (!q.status?.$in || q.status.$in.includes(j.status)) && (!q.jobId || j.jobId === q.jobId)) || null,
  });
  EmailRetryJob.create = async (data) => {
    const doc = makeJobDoc(data);
    jobs.push(doc);
    return doc;
  };
  EmailRetryJob.updateMany = async (q, update) => {
    let mod = 0;
    for (const j of jobs) {
      if (q.status?.$in?.includes(j.status)) {
        if (q.lastHeartbeatAt?.$lte && !(new Date(j.lastHeartbeatAt) <= q.lastHeartbeatAt.$lte)) {
          continue;
        }
        Object.assign(j, update.$set);
        mod += 1;
      }
    }
    return { modifiedCount: mod };
  };
  EmailRetryJob.findOneAndUpdate = async (q, update) => {
    const j = jobs.find((x) => x.jobId === q.jobId && q.status.$in.includes(x.status));
    if (!j) return null;
    Object.assign(j, update.$set);
    return j;
  };

  Notification.find = (q) => ({
    sort: () => ({
      limit: (lim) => ({
        select: async () =>
          [...notifs.values()]
            .filter((n) => {
              if (q.status && n.status !== q.status) return false;
              if (q.notificationType && n.notificationType !== q.notificationType) return false;
              if (q.processingLock?.$ne === true && n.processingLock === true) return false;
              if (q.$expr && !(n.attempts < n.maxAttempts)) return false;
              return true;
            })
            .slice(0, lim),
      }),
    }),
  });
  Notification.findOneAndUpdate = async (q, update) => {
    const n = notifs.get(String(q._id));
    if (!n) return null;
    if (q.status && n.status !== q.status) return null;
    if (q.notificationType && n.notificationType !== q.notificationType) return null;
    if (q.processingLock?.$ne === true && n.processingLock === true) return null;
    if (q.$expr && !(n.attempts < n.maxAttempts)) return null;
    Object.assign(n, update.$set);
    return n;
  };
  Notification.updateMany = async (q, update) => {
    let mod = 0;
    for (const n of notifs.values()) {
      if (q.processingLock === true && n.processingLock === true) {
        Object.assign(n, update.$set);
        mod += 1;
      }
    }
    return { modifiedCount: mod };
  };

  FundingEvent.findById = async (id) => events[String(id)] || null;
  FundingEvent.updateOne = async () => ({ modifiedCount: 1 });

  return {
    jobs,
    notifs,
    restore() {
      EmailRetryJob.findOne = orig.jFindOne;
      EmailRetryJob.create = orig.jCreate;
      EmailRetryJob.updateMany = orig.jUpdateMany;
      EmailRetryJob.findOneAndUpdate = orig.jFindOneAndUpdate;
      Notification.find = orig.nFind;
      Notification.findOneAndUpdate = orig.nFindOneAndUpdate;
      Notification.updateMany = orig.nUpdateMany;
      FundingEvent.findById = orig.eFindById;
      FundingEvent.updateOne = orig.eUpdateOne;
    },
  };
}

test('async retry job succeeds, tracks progress, skips already-sent, and preserves exhausted history', async () => {
  const harness = stubModels({
    notifications: [
      { _id: 'n1', status: 'failed', notificationType: 'immediate', attempts: 1, maxAttempts: 3, recipient: 'u@test.io', subject: 'A', fundingEvent: 'e1', processingLock: false },
      { _id: 'n2', status: 'sent', notificationType: 'immediate', attempts: 1, maxAttempts: 3, recipient: 'u@test.io', subject: 'AlreadySent', fundingEvent: 'e1', processingLock: false },
      { _id: 'n3', status: 'failed', notificationType: 'immediate', attempts: 3, maxAttempts: 3, recipient: 'u@test.io', subject: 'Exhausted', fundingEvent: 'e1', processingLock: false },
    ],
    events: { e1: { _id: 'e1', startupName: 'TestCo', fundingStage: 'Seed', priorityScore: 80, primarySourceUrl: 'https://example.com' } },
  });

  try {
    const sentTo = [];
    const mockDeliver = async ({ subject }) => { sentTo.push(subject); return { messageId: 'm-1' }; };

    // 1. Normal mode: only n1 eligible (n2 already sent, n3 exhausted)
    const job1 = await queueEmailRetryJob({ includeExhausted: false, deliverFn: mockDeliver, autoRun: false });
    assert.equal(job1.totalCount, 1);
    await processEmailRetryJob(job1.jobId, { deliverFn: mockDeliver, delayMs: 0 });
    assert.equal(job1.status, 'completed');
    assert.equal(job1.sentCount, 1);
    assert.equal(job1.failedCount, 0);
    assert.equal(harness.notifs.get('n1').status, 'sent');
    assert.equal(harness.notifs.get('n2').status, 'sent'); // untouched!
    assert.equal(harness.notifs.get('n3').status, 'failed'); // untouched!

    // 2. Exhausted mode: explicitly retries n3, preserving attempts history (3 -> 4, maxAttempts 3 -> 4, manualRetryCount 1)
    const job2 = await queueEmailRetryJob({ includeExhausted: true, deliverFn: mockDeliver, autoRun: false });
    assert.equal(job2.totalCount, 1);
    await processEmailRetryJob(job2.jobId, { deliverFn: mockDeliver, delayMs: 0 });
    assert.equal(job2.status, 'completed');
    assert.equal(job2.sentCount, 1);
    const n3 = harness.notifs.get('n3');
    assert.equal(n3.status, 'sent');
    assert.equal(n3.attempts, 4);
    assert.equal(n3.maxAttempts, 4);
    assert.equal(n3.manualRetryCount, 1);
    assert.equal(n3.processingLock, false);
  } finally {
    harness.restore();
  }
});

test('Brevo API failure releases lock cleanly and increments failedCount', async () => {
  const harness = stubModels({
    notifications: [
      { _id: 'f1', status: 'failed', notificationType: 'immediate', attempts: 1, maxAttempts: 3, recipient: 'u@test.io', subject: 'Fail', fundingEvent: 'e1', processingLock: false },
    ],
    events: { e1: { _id: 'e1', startupName: 'FailCo', fundingStage: 'Seed', priorityScore: 70, primarySourceUrl: 'https://example.com' } },
  });

  try {
    const failingDeliver = async () => { throw new Error('Brevo API error: rate limit exceeded'); };
    const job = await queueEmailRetryJob({ includeExhausted: false, deliverFn: failingDeliver, autoRun: false });
    await processEmailRetryJob(job.jobId, { deliverFn: failingDeliver, delayMs: 0 });

    assert.equal(job.status, 'completed');
    assert.equal(job.failedCount, 1);
    assert.equal(job.sentCount, 0);
    const n = harness.notifs.get('f1');
    assert.equal(n.status, 'failed');
    assert.equal(n.processingLock, false);
    assert.match(n.lastError, /Brevo API error/i);
  } finally {
    harness.restore();
  }
});

test('duplicate retry job is rejected with 409 RETRY_JOB_ACTIVE', async () => {
  const harness = stubModels({
    initialJobs: [{ jobId: 'active-1', status: 'running', lastHeartbeatAt: new Date() }],
  });

  try {
    await assert.rejects(
      () => queueEmailRetryJob({ deliverFn: async () => ({}), autoRun: false }),
      (err) => err.statusCode === 409 && err.code === 'RETRY_JOB_ACTIVE' && err.activeJobId === 'active-1'
    );
  } finally {
    harness.restore();
  }
});

test('recoverInterruptedRetryJobs marks crashed jobs interrupted and releases locks', async () => {
  const harness = stubModels({
    notifications: [{ _id: 'lk1', status: 'failed', processingLock: true, lockedAt: new Date(0) }],
    initialJobs: [{ jobId: 'stuck-1', status: 'running', lastHeartbeatAt: new Date(0) }],
  });

  try {
    const res = await recoverInterruptedRetryJobs({ forceAllRunning: true });
    assert.equal(res.interruptedJobs, 1);
    assert.equal(res.releasedLocks, 1);
    assert.equal(harness.jobs[0].status, 'interrupted');
    assert.equal(harness.notifs.get('lk1').processingLock, false);
  } finally {
    harness.restore();
  }
});

test('POST /api/notifications/retry enforces authentication (401) and CSRF (403)', async () => {
  const savedPass = env.adminPassword;
  const savedSec = env.sessionSecret;
  const savedProd = env.isProduction;
  env.adminPassword = 'retry-test-password';
  env.sessionSecret = 'retry-test-secret';
  env.isProduction = true;

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  try {
    const unauth = await fetch(`${base}/api/notifications/retry`, { method: 'POST' });
    assert.equal(unauth.status, 401);

    const { token } = createSessionToken();
    const noCsrf = await fetch(`${base}/api/notifications/retry`, {
      method: 'POST',
      headers: { Cookie: `ff_session=${encodeURIComponent(token)}` },
    });
    assert.equal(noCsrf.status, 403);
    const body = await noCsrf.json();
    assert.equal(body.code, 'CSRF_INVALID');

    const unauthStatus = await fetch(`${base}/api/notifications/retry/latest`);
    assert.equal(unauthStatus.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    env.adminPassword = savedPass;
    env.sessionSecret = savedSec;
    env.isProduction = savedProd;
  }
});

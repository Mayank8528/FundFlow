import test from 'node:test';
import assert from 'node:assert/strict';
import {
  preFilterArticleForFunding,
  doesEventMatchNotificationPrefs,
} from '../src/services/fundingFilter.js';

test('preFilterArticleForFunding accepts recent funding news and excludes layoffs/rumors', () => {
  assert.equal(
    preFilterArticleForFunding({
      title: 'ByteScale secures $10M Series A funding',
      snippet: 'Developer tools platform announces round.',
      publishedAt: new Date(),
    }).relevant,
    true
  );

  assert.equal(
    preFilterArticleForFunding({
      title: 'BigStartup announces layoffs of 200 employees',
      snippet: 'After funding last year.',
      publishedAt: new Date(),
    }).relevant,
    false
  );

  assert.equal(
    preFilterArticleForFunding({
      title: 'CloudCo in talks to raise $30M',
      snippet: 'Reports say talks continue.',
      publishedAt: new Date(),
    }).relevant,
    false
  );
});

test('doesEventMatchNotificationPrefs honors score, India, AI/SaaS, and stage toggles', () => {
  const event = {
    priorityScore: 78,
    isIndia: false,
    fundingStage: 'Series B',
    industries: ['FinTech'],
    fundingAmountUsd: 25_000_000,
  };

  assert.equal(doesEventMatchNotificationPrefs(event, { enabled: true, minPriorityScore: 60 }).matches, true);
  assert.equal(doesEventMatchNotificationPrefs(event, { enabled: true, minPriorityScore: 80 }).matches, false);
  assert.equal(doesEventMatchNotificationPrefs(event, { enabled: true, indiaOnly: true }).matches, false);
  assert.equal(doesEventMatchNotificationPrefs(event, { enabled: true, seedAndSeriesAOnly: true }).matches, false);
  assert.equal(doesEventMatchNotificationPrefs(event, { enabled: true, aiAndSaasOnly: true }).matches, false);
});

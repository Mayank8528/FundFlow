import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePriorityScore } from '../src/services/scoringEngine.js';

test('calculatePriorityScore assigns High Priority (80+) to recent India Seed AI startup with hiring signal', () => {
  const now = new Date('2026-06-01T12:00:00Z');
  const result = calculatePriorityScore(
    {
      fundingStage: 'Seed',
      fundingAmount: '$6M',
      industries: ['Artificial Intelligence', 'Backend Infrastructure'],
      hiringSignals: ['Expanding engineering team in Bengaluru'],
      location: 'Bengaluru, India',
      isIndia: true,
      announcementDate: '2026-06-01T08:00:00Z',
      founders: ['Rohan Mehta'],
      investors: ['Peak XV Partners'],
      companyWebsite: 'https://example.com',
      sources: [{ reliabilityScore: 92 }, { reliabilityScore: 88 }],
    },
    { now }
  );

  assert.ok(result.priorityScore >= 80, `Expected >= 80, got ${result.priorityScore}`);
  assert.equal(result.priorityBand, 'High Priority');
  assert.ok(result.scoreBreakdown.recency.score > 20);
});

test('calculatePriorityScore does not penalize unknown hiring status as zero', () => {
  const result = calculatePriorityScore({
    fundingStage: 'Series A',
    industries: ['SaaS'],
    hiringSignals: [],
    location: 'San Francisco, USA',
    announcementDate: new Date(),
    sources: [{ reliabilityScore: 85 }],
  });

  assert.ok(result.scoreBreakdown.hiringSignals.score > 0);
  assert.match(result.scoreBreakdown.hiringSignals.reason, /unknown/i);
});

test('calculatePriorityScore scores older late-stage round lower than fresh Seed', () => {
  const now = new Date('2026-06-01T12:00:00Z');
  const freshSeed = calculatePriorityScore(
    { fundingStage: 'Seed', industries: ['SaaS'], announcementDate: '2026-06-01T06:00:00Z', location: 'Noida' },
    { now }
  );
  const oldLate = calculatePriorityScore(
    { fundingStage: 'Series D+', industries: ['E-commerce Technology'], announcementDate: '2026-04-01T06:00:00Z', location: 'Berlin' },
    { now }
  );

  assert.ok(freshSeed.priorityScore > oldLate.priorityScore);
});

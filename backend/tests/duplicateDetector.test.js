import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEventKey,
  isDuplicateFundingEvent,
  buildMergedEventUpdates,
} from '../src/services/duplicateDetector.js';

test('buildEventKey generates deterministic keys and separates stages', () => {
  const seedKey1 = buildEventKey({
    startupName: 'Acme AI Labs Pvt. Ltd.',
    fundingStage: 'Seed',
    announcementDate: '2026-05-10T00:00:00Z',
  });
  const seedKey2 = buildEventKey({
    startupName: 'Acme AI',
    fundingStage: 'seed',
    announcementDate: '2026-05-12T00:00:00Z',
  });
  const seriesAKey = buildEventKey({
    startupName: 'Acme AI',
    fundingStage: 'Series A',
    announcementDate: '2026-05-12T00:00:00Z',
  });
  assert.equal(seedKey1, seedKey2);
  assert.notEqual(seedKey1, seriesAKey);
});

test('isDuplicateFundingEvent merges same round across different publishers', () => {
  const existing = {
    startupName: 'Kinetix Cloud',
    normalizedStartupName: 'kinetix cloud',
    fundingStage: 'Seed',
    fundingAmount: '$5M',
    fundingAmountUsd: 5_000_000,
    announcementDate: new Date('2026-05-01T10:00:00Z'),
    sources: [{ normalizedUrl: 'https://inc42.com/buzz/kinetix-seed' }],
  };

  const incoming = {
    startupName: 'Kinetix Cloud Technologies',
    fundingStage: 'Seed',
    fundingAmount: '$5.2M',
    fundingCurrency: 'USD',
    announcementDate: '2026-05-02T08:00:00Z',
    normalizedUrl: 'https://entrackr.com/2026/05/kinetix-raises-5m',
  };

  const res = isDuplicateFundingEvent(incoming, existing);
  assert.equal(res.duplicate, true);
});

test('isDuplicateFundingEvent treats future Series A as a separate event', () => {
  const existing = {
    startupName: 'Kinetix Cloud',
    normalizedStartupName: 'kinetix cloud',
    fundingStage: 'Seed',
    fundingAmountUsd: 5_000_000,
    announcementDate: new Date('2026-01-10T00:00:00Z'),
    sources: [],
  };

  const incoming = {
    startupName: 'Kinetix Cloud',
    fundingStage: 'Series A',
    fundingAmount: '$15M',
    fundingCurrency: 'USD',
    announcementDate: '2026-05-10T00:00:00Z',
    normalizedUrl: 'https://techcrunch.com/kinetix-series-a',
  };

  const res = isDuplicateFundingEvent(incoming, existing);
  assert.equal(res.duplicate, false);
});

test('buildMergedEventUpdates attaches new source and fills missing fields', () => {
  const existing = {
    fundingAmount: null,
    fundingStage: 'Undisclosed',
    companyWebsite: null,
    location: null,
    investors: ['Accel'],
    founders: [],
    industries: ['SaaS'],
    hiringSignals: [],
    confidenceScore: 55,
    sources: [{ normalizedUrl: 'https://inc42.com/a' }],
  };

  const updates = buildMergedEventUpdates(
    existing,
    {
      fundingAmount: '$4M',
      fundingCurrency: 'USD',
      fundingStage: 'Seed',
      companyWebsite: 'https://kinetix.io',
      location: 'Bengaluru',
      investors: ['Accel', 'Peak XV Partners'],
      founders: ['Asha Rao'],
      industry: ['SaaS', 'Artificial Intelligence'],
      hiringSignals: ['Hiring backend engineers'],
      confidenceScore: 88,
    },
    {
      _id: null,
      sourceName: 'TechCrunch',
      url: 'https://techcrunch.com/a',
      normalizedUrl: 'https://techcrunch.com/a',
      title: 'Kinetix raises $4M Seed',
      publishedAt: new Date(),
      sourceReliability: 92,
    }
  );

  assert.equal(updates.fundingAmount, '$4M');
  assert.equal(updates.fundingStage, 'Seed');
  assert.equal(updates.sources.length, 2);
  assert.equal(updates.hasVerifiedHiringSignal, true);
  assert.ok(updates.investors.includes('Peak XV Partners'));
});

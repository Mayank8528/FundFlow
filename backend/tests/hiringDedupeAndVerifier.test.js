import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNormalizedJobKey } from '../src/modules/hiring/hiring.service.js';
import {
  computeStartupHiringStatus,
  shouldMarkJobExpired,
} from '../src/modules/hiring/hiring.verifier.js';

test('buildNormalizedJobKey deduplicates tracking params and suffix variants', () => {
  const key1 = buildNormalizedJobKey({
    companyName: 'Acme Labs Pvt. Ltd.',
    jobTitle: 'Backend Developer',
    location: 'Bengaluru',
    applicationUrl: 'https://jobs.lever.co/acme/123?utm_source=fundflow',
  });
  const key2 = buildNormalizedJobKey({
    companyName: 'Acme',
    jobTitle: 'backend developer',
    location: 'bengaluru',
    applicationUrl: 'https://jobs.lever.co/acme/123/',
  });
  assert.equal(key1, key2);
});

test('computeStartupHiringStatus never downgrades failed scan to No Current Opening Found', () => {
  assert.equal(
    computeStartupHiringStatus({
      verifiedOpenCount: 0,
      unverifiedOpenCount: 0,
      hasHiringSignal: false,
      lastScanSucceeded: false,
      previousStatus: 'Hiring Status Unknown',
    }),
    'Hiring Status Unknown'
  );

  assert.equal(
    computeStartupHiringStatus({
      verifiedOpenCount: 0,
      unverifiedOpenCount: 0,
      hasHiringSignal: false,
      lastScanSucceeded: false,
      previousStatus: 'Actively Hiring',
    }),
    'Actively Hiring'
  );

  assert.equal(
    computeStartupHiringStatus({
      verifiedOpenCount: 0,
      unverifiedOpenCount: 0,
      hasHiringSignal: false,
      lastScanSucceeded: true,
    }),
    'No Current Opening Found'
  );

  assert.equal(
    computeStartupHiringStatus({ verifiedOpenCount: 2, lastScanSucceeded: true }),
    'Actively Hiring'
  );

  assert.equal(
    computeStartupHiringStatus({ verifiedOpenCount: 0, hasHiringSignal: true, lastScanSucceeded: true }),
    'Hiring Signal Found'
  );
});

test('shouldMarkJobExpired protects against single temporary failures', () => {
  assert.equal(shouldMarkJobExpired({ urlCheckOutcome: 'unknown', consecutiveMissingScans: 1 }), false);
  assert.equal(shouldMarkJobExpired({ urlCheckOutcome: 'verified', consecutiveMissingScans: 3 }), false);
  assert.equal(shouldMarkJobExpired({ urlCheckOutcome: 'expired', consecutiveMissingScans: 0 }), true);
  assert.equal(shouldMarkJobExpired({ urlCheckOutcome: 'unknown', consecutiveMissingScans: 2 }), true);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOutreachIntelligence } from '../src/services/outreachService.js';
import { buildFundingAlertEmail } from '../src/templates/emailTemplates.js';

test('generateOutreachIntelligence matches real candidate skills and stays under LinkedIn limit', () => {
  const out = generateOutreachIntelligence({
    startupName: 'DataPulse',
    fundingStage: 'Seed',
    fundingAmount: '$4.5M',
    location: 'Bengaluru',
    industries: ['Artificial Intelligence', 'Backend Infrastructure'],
    founders: ['Ananya Sharma'],
    hasVerifiedHiringSignal: true,
    hiringSignals: ['Hiring backend engineers'],
  });

  assert.ok(out.whyApproach.includes('DataPulse'));
  assert.ok(out.skillMatch.includes('Node.js'));
  assert.ok(out.linkedInConnectionDraft.length <= 300);
  assert.match(out.linkedInConnectionDraft, /Ananya/);
});

test('buildFundingAlertEmail formats required subject and escapes HTML', () => {
  const email = buildFundingAlertEmail({
    startupName: 'Cloud<Alpha>',
    fundingStage: 'Series A',
    fundingAmount: '$12M',
    location: 'Gurugram, India',
    industries: ['SaaS'],
    founders: ['Karan Verma'],
    investors: ['Accel'],
    priorityScore: 86,
    priorityBand: 'High Priority',
    primarySourceName: 'Entrackr',
    primarySourceUrl: 'https://entrackr.com/test',
    hasVerifiedHiringSignal: false,
    hiringSignals: [],
  });

  assert.equal(email.subject, '🚀 New Funding Alert: Cloud<Alpha> – Series A');
  assert.ok(email.html.includes('Cloud&lt;Alpha&gt;'));
  assert.ok(email.html.includes('FundFlow'));
  assert.ok(!email.html.includes('Cloud<Alpha>'));
});

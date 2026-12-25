import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateJobMatchScore,
  calculateOpportunityScore,
  parseMinRequiredYears,
} from '../src/modules/hiring/hiring.matcher.js';

test('calculateJobMatchScore gives strong score to matching Node.js Backend Intern role', () => {
  const res = calculateJobMatchScore({
    jobTitle: 'Backend Developer Intern',
    jobType: 'Internship',
    requiredSkills: ['Node.js', 'Express.js', 'MongoDB', 'REST APIs'],
    preferredSkills: ['SQL', 'Data Structures and Algorithms'],
    experienceRequired: '0-1 years / Final-year students',
    location: 'Bengaluru',
    workMode: 'Hybrid',
  });

  assert.ok(res.matchScore >= 85, `Expected >= 85, got ${res.matchScore}`);
  assert.equal(res.matchDetails.missingRequiredSkills.length, 0);
  assert.equal(res.matchDetails.eligibilityConcerns.length, 0);
  assert.equal(res.matchDetails.breakdown.requiredSkills.score, 40);
  assert.equal(res.matchDetails.breakdown.roleRelevance.score, 20);
});

test('calculateJobMatchScore flags eligibility concerns when role requires 4+ years', () => {
  const res = calculateJobMatchScore({
    jobTitle: 'Senior Backend Engineer',
    jobType: 'Full-time',
    requiredSkills: ['Node.js', 'Kubernetes', 'Kafka'],
    preferredSkills: ['Go'],
    experienceRequired: '4+ years of experience',
    location: 'Remote',
    workMode: 'Remote',
  });

  assert.ok(res.matchDetails.eligibilityConcerns.length > 0);
  assert.ok(res.matchDetails.missingRequiredSkills.includes('Kubernetes'));
  assert.ok(res.matchScore < 75);
});

test('parseMinRequiredYears distinguishes internship/fresher from strict senior roles', () => {
  assert.equal(parseMinRequiredYears('Fresher / Final-year B.Tech'), 0);
  assert.equal(parseMinRequiredYears('3-5 years experience'), 3);
  assert.equal(parseMinRequiredYears('5+ yrs'), 5);
  assert.equal(parseMinRequiredYears('Not specified'), null);
});

test('calculateOpportunityScore weights 50% match, 20% freshness, 15% funding, 15% reliability separately', () => {
  const now = new Date('2026-12-25T12:00:00Z');
  const opp = calculateOpportunityScore({
    matchScore: 80,
    publishedDate: '2026-12-25T06:00:00Z',
    fundingDate: '2026-12-22T06:00:00Z',
    sourceReliability: 96,
    now,
  });

  assert.equal(opp.opportunityBreakdown.jobMatch.score, 40);
  assert.equal(opp.opportunityBreakdown.jobFreshness.score, 20);
  assert.equal(opp.opportunityBreakdown.fundingRecency.score, 15);
  assert.equal(opp.opportunityBreakdown.sourceReliability.score, 14);
  assert.equal(opp.opportunityScore, 89);
});

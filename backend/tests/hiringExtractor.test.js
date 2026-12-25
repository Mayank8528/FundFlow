import test from 'node:test';
import assert from 'node:assert/strict';
import { heuristicExtractJob, validateExtractedJob } from '../src/modules/hiring/hiring.extractor.js';

test('heuristicExtractJob identifies real Backend Intern opening with skills', () => {
  const res = heuristicExtractJob({
    companyName: 'VektorAI',
    title: 'Software Engineering Intern - Backend (Node.js)',
    description: 'Join VektorAI in Bengaluru (Hybrid). Required: Node.js, MongoDB, SQL, REST APIs.',
    sourceUrl: 'https://boards.greenhouse.io/vektorai/jobs/123',
    applicationUrl: 'https://boards.greenhouse.io/vektorai/jobs/123',
    sourceType: 'greenhouse_ats',
    isOfficialVerified: true,
  });

  assert.equal(res.data.isActualVacancy, true);
  assert.equal(res.data.isSoftwareEngineeringRole, true);
  assert.equal(res.data.jobType, 'Internship');
  assert.equal(res.data.workMode, 'Hybrid');
  assert.equal(res.data.verificationStatus, 'Verified');
  assert.ok(res.data.requiredSkills.includes('Node.js'));
  assert.ok(res.data.requiredSkills.includes('MongoDB'));
});

test('validateExtractedJob never accepts fabricated non-http applicationUrl', () => {
  const clean = validateExtractedJob(
    {
      companyName: 'TestCo',
      jobTitle: 'Backend Developer',
      jobType: 'Full-time',
      workMode: 'Remote',
      applicationUrl: 'javascript:alert(1)',
      isActualVacancy: true,
      isSoftwareEngineeringRole: true,
      relevanceScore: 80,
    },
    { sourceUrl: 'https://example.com/jobs/1', isOfficialVerified: false }
  );

  assert.equal(clean.applicationUrl, null);
  assert.equal(clean.verificationStatus, 'Unverified');
});

test('heuristicExtractJob distinguishes general hiring plan news from actual vacancy', () => {
  const res = heuristicExtractJob({
    companyName: 'StartupX',
    title: 'StartupX raises $10M and plans to hire 50 engineers in 2027',
    description: 'The startup announced hiring plans after Series A funding.',
    sourceUrl: 'https://inc42.com/buzz/startupx',
    sourceType: 'public_hiring_news',
  });

  assert.equal(res.data.isActualVacancy, false);
  assert.equal(res.data.verificationStatus, 'Unverified');
});

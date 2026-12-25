import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateJobMatchScore,
  classifyJobRoleCategory,
  isJobRoleEligible,
} from '../src/modules/hiring/hiring.matcher.js';
import { buildJobAlertEmail, buildJobDigestEmail } from '../src/templates/emailTemplates.js';

test('classifyJobRoleCategory accurately separates engineering vs excluded roles', () => {
  const relevant = [
    ['Backend Developer', 'backend'],
    ['Senior Backend Engineer', 'backend'],
    ['Node.js Developer', 'nodejs_backend'],
    ['Java Developer', 'java_backend'],
    ['Full Stack Engineer', 'fullstack'],
    ['Software Development Engineer (SDE-1)', 'sde_swe'],
    ['Software Engineering Intern', 'internship_swe'],
    ['AI/ML Engineer', 'aiml'],
    ['Graduate Engineer Trainee', 'internship_swe'],
  ];
  for (const [title, expected] of relevant) {
    assert.equal(classifyJobRoleCategory(title), expected, `Expected ${title} -> ${expected}`);
    assert.equal(isJobRoleEligible(expected, { allowNonCoreRoles: false }), true);
  }

  const irrelevant = [
    ['Customer Support Engineer', 'support'],
    ['Technical Support Specialist', 'support'],
    ['Customer Success Manager', 'support'],
    ['Sales Engineer', 'sales_marketing'],
    ['Solutions Engineer', 'sales_marketing'],
    ['Account Executive', 'sales_marketing'],
    ['Marketing Manager', 'sales_marketing'],
    ['Business Development Representative', 'sales_marketing'],
    ['Operations Manager', 'operations'],
    ['Technical Recruiter', 'non_technical'],
    ['UI/UX Designer', 'non_technical'],
  ];
  for (const [title, expected] of irrelevant) {
    assert.equal(classifyJobRoleCategory(title), expected, `Expected ${title} -> ${expected}`);
    assert.equal(isJobRoleEligible(expected, { allowNonCoreRoles: false }), false);
    assert.equal(isJobRoleEligible(expected, { allowNonCoreRoles: true }), true);
  }
});

test('high numerical skill overlap does NOT override incompatible Customer Support Engineer category', () => {
  const res = calculateJobMatchScore({
    jobTitle: 'Customer Support Engineer',
    jobType: 'Full-time',
    requiredSkills: ['Node.js', 'SQL', 'MongoDB', 'REST APIs', 'JavaScript'],
    preferredSkills: ['Operating Systems', 'Computer Networks'],
    experienceRequired: '0-1 years',
    location: 'Bengaluru',
    workMode: 'Remote',
  });

  assert.equal(res.roleCategory, 'support');
  assert.equal(res.isRoleEligible, false);
  assert.ok(res.matchScore <= 25, `Expected capped score <= 25, got ${res.matchScore}`);
  assert.ok(res.matchDetails.eligibilityConcerns.some((c) => /excluded role category/i.test(c)));
});

test('buildJobAlertEmail clearly labels unverified hiring signals and builds digest', () => {
  const unverifiedEmail = buildJobAlertEmail(
    {
      companyName: 'TestAI',
      jobTitle: 'Backend Developer Intern',
      jobType: 'Internship',
      location: 'Bengaluru',
      workMode: 'Hybrid',
      verificationStatus: 'Unverified',
      matchScore: 84,
      opportunityScore: 80,
      matchDetails: { matchingSkills: ['Node.js', 'MongoDB'], missingRequiredSkills: [] },
      sourceUrl: 'https://example.com/source',
    },
    { notificationType: 'new_verified' }
  );
  assert.match(unverifiedEmail.html, /Unverified Hiring Signal/i);

  const digest = buildJobDigestEmail([
    {
      companyName: 'TestAI',
      jobTitle: 'Backend Developer Intern',
      jobType: 'Internship',
      verificationStatus: 'Verified',
      matchScore: 90,
      opportunityScore: 86,
      sourceUrl: 'https://example.com/source',
    },
  ]);
  assert.match(digest.subject, /Daily Jobs Digest/i);
  assert.match(digest.html, /Backend Developer Intern/);
});

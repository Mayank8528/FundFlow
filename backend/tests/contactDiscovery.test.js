import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNormalizedContactKey,
  classifyRoleTypeFromDesignation,
  heuristicExtractContacts,
  isValidLinkedInProfileUrl,
  isValidPersonName,
  isValidPublicEmail,
  validateExtractedContact,
} from '../src/modules/contacts/contact.discovery.js';

test('isValidPersonName rejects placeholders and accepts real multi-word names', () => {
  assert.equal(isValidPersonName('Aarav Mehta'), true);
  assert.equal(isValidPersonName('Dr. Priya Nair'), true);
  assert.equal(isValidPersonName('Unknown'), false);
  assert.equal(isValidPersonName('Founder'), false);
  assert.equal(isValidPersonName('User 123'), false);
  assert.equal(isValidPersonName('A'), false);
});

test('isValidLinkedInProfileUrl strictly checks linkedin.com/in/ profiles', () => {
  assert.equal(isValidLinkedInProfileUrl('https://www.linkedin.com/in/aarav-mehta/'), true);
  assert.equal(isValidLinkedInProfileUrl('https://linkedin.com/in/priya'), true);
  assert.equal(isValidLinkedInProfileUrl('https://linkedin.com/company/acme'), false);
  assert.equal(isValidLinkedInProfileUrl('https://notlinkedin.com/in/fake'), false);
  assert.equal(isValidLinkedInProfileUrl('javascript:alert(1)'), false);
});

test('isValidPublicEmail rejects fake/generic addresses and accepts professional ones', () => {
  assert.equal(isValidPublicEmail('founder@acme.io'), true);
  assert.equal(isValidPublicEmail('noreply@acme.io'), false);
  assert.equal(isValidPublicEmail('support@acme.io'), false);
  assert.equal(isValidPublicEmail('test@example.com'), false);
  assert.equal(isValidPublicEmail('not-an-email'), false);
});

test('classifyRoleTypeFromDesignation maps leadership and hiring titles correctly', () => {
  assert.equal(classifyRoleTypeFromDesignation('Co-Founder & CTO'), 'cto');
  assert.equal(classifyRoleTypeFromDesignation('Founder & CEO'), 'founder');
  assert.equal(classifyRoleTypeFromDesignation('VP Engineering'), 'engineering_head');
  assert.equal(classifyRoleTypeFromDesignation('Engineering Manager'), 'hiring_manager');
  assert.equal(classifyRoleTypeFromDesignation('Senior Technical Recruiter'), 'recruiter');
  assert.equal(classifyRoleTypeFromDesignation('Marketing Lead'), 'other');
});

test('validateExtractedContact strips unverified/invalid URLs and emails', () => {
  const clean = validateExtractedContact(
    {
      name: 'Rohan Kapoor',
      designation: 'Co-Founder & CEO',
      roleType: 'founder',
      linkedInUrl: 'https://evil-linkedin.com/in/rohan',
      publicEmail: 'noreply@startup.com',
      confidenceScore: 90,
    },
    { sourceUrl: 'https://inc42.com/buzz/test', sourceName: 'Inc42', isPrimaryArticle: true }
  );

  assert.equal(clean.name, 'Rohan Kapoor');
  assert.equal(clean.linkedInUrl, null);
  assert.equal(clean.publicEmail, null);
  assert.equal(clean.verificationStatus, 'Verified');
});

test('buildNormalizedContactKey deduplicates case and punctuation variants', () => {
  assert.equal(
    buildNormalizedContactKey('startup123', 'Aarav Mehta'),
    buildNormalizedContactKey('startup123', '  aarav   mehta! ')
  );
});

test('heuristicExtractContacts extracts named founders from funding snippets', () => {
  const out = heuristicExtractContacts(
    'The AI startup was founded by Ananya Sharma and Kabir Verma in Bengaluru.',
    'Acme AI',
    { sourceUrl: 'https://example.com', sourceName: 'Example' }
  );
  assert.equal(out.length, 2);
  assert.equal(out[0].name, 'Ananya Sharma');
  assert.equal(out[1].name, 'Kabir Verma');
});

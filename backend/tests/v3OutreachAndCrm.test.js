import test from 'node:test';
import assert from 'node:assert/strict';
import { APPLICATION_STAGES } from '../src/modules/crm/crm.model.js';
import { buildApplicationKey } from '../src/modules/crm/crm.service.js';
import { generateOutreachDraft } from '../src/modules/outreach/outreach.generator.js';

test('APPLICATION_STAGES includes all 10 required CRM pipeline stages', () => {
  const expected = [
    'Discovered',
    'Shortlisted',
    'Contact Found',
    'Outreach Drafted',
    'Contacted',
    'Replied',
    'Interview',
    'Offer',
    'Rejected',
    'No Response',
  ];
  assert.deepEqual(APPLICATION_STAGES, expected);
});

test('buildApplicationKey separates general vs job-specific applications', () => {
  assert.equal(buildApplicationKey('s1', null), 's1::general');
  assert.equal(buildApplicationKey('s1', 'j1'), 's1::j1');
  assert.notEqual(buildApplicationKey('s1', 'j1'), buildApplicationKey('s1', 'j2'));
});

test('generateOutreachDraft respects LinkedIn character limit', async () => {
  const draft = await generateOutreachDraft({
    startup: { name: 'ClickHouse', latestFundingStage: 'Series C', latestFundingAmount: '$500M' },
    contact: { name: 'Aaron Katz', designation: 'CEO', roleType: 'founder' },
    candidate: { name: 'Mayank Srivastava', education: 'Final-year B.Tech CS', skills: ['C++', 'Node.js', 'SQL'] },
    channel: 'linkedin_connection',
    messageType: 'initial',
  });
  assert.ok(draft.body.length > 20 && draft.body.length <= 300);
  assert.equal(draft.subject, '');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { heuristicExtractFunding, validateExtractionResult } from '../src/services/aiExtractor.js';

test('heuristicExtractFunding parses a valid AI Seed startup headline', () => {
  const article = {
    title: 'NovaGrid raises $8M Seed funding led by Accel to scale AI cloud infrastructure',
    snippet: 'Bengaluru-based SaaS startup NovaGrid is hiring backend engineers after closing its $8M seed round.',
    url: 'https://inc42.com/buzz/novagrid-seed',
    sourceName: 'Inc42',
    publishedAt: new Date('2026-05-15T06:00:00Z'),
  };

  const { data, method } = heuristicExtractFunding(article);
  assert.equal(method, 'heuristic');
  assert.equal(data.isFundingAnnouncement, true);
  assert.equal(data.isTechnologyStartup, true);
  assert.equal(data.startupName, 'NovaGrid');
  assert.equal(data.fundingStage, 'Seed');
  assert.equal(data.fundingAmount, '$8M');
  assert.ok(data.hiringSignals.length > 0);
  assert.ok(data.industry.includes('Artificial Intelligence'));
});

test('heuristicExtractFunding rejects rumors and acquisitions', () => {
  const rumor = heuristicExtractFunding({
    title: 'FooAI reportedly in talks to raise $20M Series A',
    snippet: 'Sources say the company is seeking funding.',
    url: 'https://example.com/rumor',
    sourceName: 'Example',
  });
  assert.equal(rumor.data.isFundingAnnouncement, false);

  const acquisition = heuristicExtractFunding({
    title: 'MegaCorp acquires SmallTech for $50M',
    snippet: 'Acquisition closed yesterday.',
    url: 'https://example.com/acq',
    sourceName: 'Example',
  });
  assert.equal(acquisition.data.isFundingAnnouncement, false);
});

test('validateExtractionResult rejects invalid LinkedIn and URLs', () => {
  const validated = validateExtractionResult(
    {
      startupName: 'TestCo',
      companyWebsite: 'javascript:alert(1)',
      companyLinkedIn: 'https://notlinkedin.com/company/test',
      isTechnologyStartup: true,
      isFundingAnnouncement: true,
      isRumorOnly: false,
      confidenceScore: 150,
    },
    { url: 'https://techcrunch.com/test', sourceName: 'TechCrunch' }
  );

  assert.equal(validated.companyWebsite, null);
  assert.equal(validated.companyLinkedIn, null);
  assert.equal(validated.confidenceScore, 100);
});

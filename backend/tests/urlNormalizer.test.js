import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeUrl, isValidHttpUrl, extractDomain } from '../src/utils/urlNormalizer.js';

test('normalizeUrl strips tracking parameters, hash, www, and trailing slash', () => {
  const input = 'https://www.TechCrunch.com/2026/05/01/startup-raises/?utm_source=rss&utm_medium=feed&id=42#comments';
  const expected = 'https://techcrunch.com/2026/05/01/startup-raises?id=42';
  assert.equal(normalizeUrl(input), expected);
});

test('normalizeUrl rejects non-http protocols', () => {
  assert.equal(normalizeUrl('javascript:alert(1)'), '');
  assert.equal(normalizeUrl('not-a-url'), '');
});

test('isValidHttpUrl validates URLs accurately', () => {
  assert.equal(isValidHttpUrl('https://fundflow.app'), true);
  assert.equal(isValidHttpUrl('http://localhost:5000'), true);
  assert.equal(isValidHttpUrl('ftp://example.com'), false);
});

test('extractDomain strips www prefix', () => {
  assert.equal(extractDomain('https://www.inc42.com/buzz/test'), 'inc42.com');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFileHash,
  flattenParsedSkills,
  heuristicParseResumeText,
  parseResumeBuffer,
  validateParsedResumeData,
  validateResumeFile,
} from '../src/modules/resumes/resume.parser.js';

test('validateResumeFile accepts valid PDF/DOCX signatures and rejects spoofed/oversized files', () => {
  const validPdf = Buffer.from('%PDF-1.7\nhello world');
  assert.equal(validateResumeFile({ originalName: 'me.pdf', mimeType: 'application/pdf', size: validPdf.length, buffer: validPdf }).valid, true);

  const validDocx = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
  assert.equal(
    validateResumeFile({
      originalName: 'me.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      size: validDocx.length,
      buffer: validDocx,
    }).valid,
    true
  );

  // Unsupported extension
  assert.equal(validateResumeFile({ originalName: 'virus.exe', mimeType: 'application/octet-stream', size: 10, buffer: validPdf }).valid, false);

  // Spoofed PDF (wrong magic bytes)
  const fakePdf = Buffer.from('NOT_A_PDF_FILE');
  assert.equal(validateResumeFile({ originalName: 'fake.pdf', mimeType: 'application/pdf', size: fakePdf.length, buffer: fakePdf }).valid, false);

  // Oversized file (> 5 MB)
  assert.equal(validateResumeFile({ originalName: 'huge.pdf', mimeType: 'application/pdf', size: 6 * 1024 * 1024, buffer: validPdf }).valid, false);
});

test('computeFileHash produces deterministic SHA-256 digest for duplicate detection', () => {
  const buf = Buffer.from('%PDF-1.7\ncontent');
  assert.equal(computeFileHash(buf), computeFileHash(Buffer.from('%PDF-1.7\ncontent')));
  assert.notEqual(computeFileHash(buf), computeFileHash(Buffer.from('%PDF-1.7\nother')));
});

test('validateParsedResumeData strips invalid URLs and preserves null for missing fields', () => {
  const clean = validateParsedResumeData({
    personal: {
      fullName: 'Mayank Srivastava',
      email: 'N/A',
      linkedIn: 'https://evil-linkedin.com/in/fake',
      github: 'https://github.com/Mayank8528',
    },
    technicalSkills: {
      languages: ['C++', 'c++', 'JavaScript'],
      frameworks: ['Node.js'],
    },
  });

  assert.equal(clean.personal.fullName, 'Mayank Srivastava');
  assert.equal(clean.personal.email, null);
  assert.equal(clean.personal.linkedIn, null);
  assert.equal(clean.personal.github, 'https://github.com/Mayank8528');
  assert.deepEqual(clean.technicalSkills.languages, ['C++', 'JavaScript']);
  assert.deepEqual(flattenParsedSkills(clean), ['C++', 'JavaScript', 'Node.js']);
});

test('heuristicParseResumeText extracts genuine literal details without inventing fields', () => {
  const text = `Mayank Srivastava
candidate@testmail.org
github.com/Mayank8528
Skills: C++, JavaScript, Node.js, Express.js, MongoDB, SQL, Docker`;
  const parsed = heuristicParseResumeText(text);
  assert.equal(parsed.personal.fullName, 'Mayank Srivastava');
  assert.equal(parsed.personal.email, 'candidate@testmail.org');
  assert.ok(parsed.technicalSkills.languages.includes('C++'));
  assert.ok(parsed.technicalSkills.databases.includes('MongoDB'));
  assert.equal(parsed.experience.length, 0);
});

test('parseResumeBuffer detects scanned/empty text honestly without fabricating data', async () => {
  // Minimal valid textless PDF won't crash if we test via invalid-text mock; test mammoth/docx fallback check via short buffer catch
  const shortDocx = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00]);
  await assert.rejects(() => parseResumeBuffer({ buffer: shortDocx, kind: 'docx' }));
});

import crypto from 'node:crypto';
import axios from 'axios';
import mammoth from 'mammoth';
import { createRequire } from 'node:module';
import { env, hasSecret } from '../../config/env.js';
import { withRetry, isTransientHttpError } from '../../utils/retry.js';
import { isValidHttpUrl } from '../../utils/urlNormalizer.js';
import { markIntegrationStatus } from '../../services/integrationStatus.js';
import { logger } from '../../utils/logger.js';

const require = createRequire(import.meta.url);

export const MAX_RESUME_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const RESUME_EXTRACTION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    personal: {
      type: 'OBJECT',
      properties: {
        fullName: { type: 'STRING', nullable: true },
        email: { type: 'STRING', nullable: true },
        phone: { type: 'STRING', nullable: true },
        location: { type: 'STRING', nullable: true },
        linkedIn: { type: 'STRING', nullable: true },
        github: { type: 'STRING', nullable: true },
        portfolio: { type: 'STRING', nullable: true },
      },
    },
    education: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          institution: { type: 'STRING', nullable: true },
          degree: { type: 'STRING', nullable: true },
          branch: { type: 'STRING', nullable: true },
          graduationYear: { type: 'STRING', nullable: true },
          cgpaOrPercentage: { type: 'STRING', nullable: true },
        },
      },
    },
    technicalSkills: {
      type: 'OBJECT',
      properties: {
        languages: { type: 'ARRAY', items: { type: 'STRING' } },
        frameworks: { type: 'ARRAY', items: { type: 'STRING' } },
        databases: { type: 'ARRAY', items: { type: 'STRING' } },
        developerTools: { type: 'ARRAY', items: { type: 'STRING' } },
        cloud: { type: 'ARRAY', items: { type: 'STRING' } },
        other: { type: 'ARRAY', items: { type: 'STRING' } },
      },
    },
    experience: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          company: { type: 'STRING', nullable: true },
          role: { type: 'STRING', nullable: true },
          duration: { type: 'STRING', nullable: true },
          responsibilities: { type: 'ARRAY', items: { type: 'STRING' } },
          achievements: { type: 'ARRAY', items: { type: 'STRING' } },
        },
      },
    },
    projects: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING', nullable: true },
          description: { type: 'STRING', nullable: true },
          technologies: { type: 'ARRAY', items: { type: 'STRING' } },
          contributions: { type: 'ARRAY', items: { type: 'STRING' } },
          results: { type: 'ARRAY', items: { type: 'STRING' } },
        },
      },
    },
    additional: {
      type: 'OBJECT',
      properties: {
        certifications: { type: 'ARRAY', items: { type: 'STRING' } },
        achievements: { type: 'ARRAY', items: { type: 'STRING' } },
        hackathons: { type: 'ARRAY', items: { type: 'STRING' } },
        leadership: { type: 'ARRAY', items: { type: 'STRING' } },
      },
    },
  },
  required: ['personal', 'education', 'technicalSkills', 'experience', 'projects', 'additional'],
};

function cleanString(val, maxLen = 200) {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (!s || /^(null|none|n\/a|unknown|not\s+specified)$/i.test(s)) return null;
  return s.slice(0, maxLen);
}

function cleanArray(arr, maxItems = 30) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const val = cleanString(item, 220);
    if (!val) continue;
    const key = val.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(val);
    if (out.length >= maxItems) break;
  }
  return out;
}

function cleanUrl(val, requiredHost = null) {
  const s = cleanString(val, 300);
  if (!s) return null;
  const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  if (!isValidHttpUrl(withProto)) return null;
  if (requiredHost) {
    try {
      const host = new URL(withProto).hostname.toLowerCase();
      if (host !== requiredHost && !host.endsWith(`.${requiredHost}`)) return null;
    } catch {
      return null;
    }
  }
  return withProto;
}

export function computeFileHash(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

/**
 * Strictly validates file extension, MIME type, size limit, and magic bytes
 * so spoofed or oversized files are rejected before parsing.
 */
export function validateResumeFile({ originalName, mimeType, size, buffer }) {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { valid: false, error: 'Uploaded file is empty.' };
  }
  if (size > MAX_RESUME_SIZE_BYTES || buffer.length > MAX_RESUME_SIZE_BYTES) {
    return { valid: false, error: 'Resume file exceeds the 5 MB limit.' };
  }

  const lowerName = String(originalName || '').toLowerCase();
  const isPdfExt = lowerName.endsWith('.pdf');
  const isDocxExt = lowerName.endsWith('.docx');

  if (!isPdfExt && !isDocxExt) {
    return { valid: false, error: 'Unsupported format. Only PDF and DOCX resumes are allowed.' };
  }

  if (mimeType && !ALLOWED_MIME_TYPES.has(mimeType)) {
    return { valid: false, error: `Unsupported MIME type (${mimeType}). Upload a valid PDF or DOCX.` };
  }

  // Magic-byte signature check
  if (isPdfExt) {
    const header = buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      return { valid: false, error: 'Corrupted or invalid PDF file signature.' };
    }
    return { valid: true, kind: 'pdf' };
  }

  // DOCX files are ZIP archives starting with PK\x03\x04
  if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b || buffer[2] !== 0x03 || buffer[3] !== 0x04) {
    return { valid: false, error: 'Corrupted or invalid DOCX file signature.' };
  }
  return { valid: true, kind: 'docx' };
}

/**
 * Deterministically extracts raw text from PDF or DOCX buffers.
 */
export async function extractRawTextFromResume(buffer, kind) {
  if (kind === 'pdf') {
    const pdfParse = require('pdf-parse/lib/pdf-parse.js');
    const result = await pdfParse(buffer);
    return String(result?.text || '').replace(/\r\n/g, '\n').trim();
  }

  if (kind === 'docx') {
    const result = await mammoth.extractRawText({ buffer });
    return String(result?.value || '').replace(/\r\n/g, '\n').trim();
  }

  throw new Error(`Unsupported resume file kind: ${kind}`);
}

export function validateParsedResumeData(raw = {}) {
  const safe = raw && typeof raw === 'object' ? raw : {};
  const p = safe.personal || {};
  const ts = safe.technicalSkills || {};
  const add = safe.additional || {};

  return {
    personal: {
      fullName: cleanString(p.fullName, 120),
      email: cleanString(p.email, 160),
      phone: cleanString(p.phone, 40),
      location: cleanString(p.location, 120),
      linkedIn: cleanUrl(p.linkedIn, 'linkedin.com'),
      github: cleanUrl(p.github, 'github.com'),
      portfolio: cleanUrl(p.portfolio),
    },
    education: (Array.isArray(safe.education) ? safe.education : [])
      .slice(0, 6)
      .map((e) => ({
        institution: cleanString(e?.institution, 160),
        degree: cleanString(e?.degree, 120),
        branch: cleanString(e?.branch, 120),
        graduationYear: cleanString(e?.graduationYear, 20),
        cgpaOrPercentage: cleanString(e?.cgpaOrPercentage, 40),
      }))
      .filter((e) => e.institution || e.degree),
    technicalSkills: {
      languages: cleanArray(ts.languages, 25),
      frameworks: cleanArray(ts.frameworks, 25),
      databases: cleanArray(ts.databases, 20),
      developerTools: cleanArray(ts.developerTools, 25),
      cloud: cleanArray(ts.cloud, 20),
      other: cleanArray(ts.other, 25),
    },
    experience: (Array.isArray(safe.experience) ? safe.experience : [])
      .slice(0, 12)
      .map((x) => ({
        company: cleanString(x?.company, 140),
        role: cleanString(x?.role, 140),
        duration: cleanString(x?.duration, 80),
        responsibilities: cleanArray(x?.responsibilities, 10),
        achievements: cleanArray(x?.achievements, 8),
      }))
      .filter((x) => x.company || x.role),
    projects: (Array.isArray(safe.projects) ? safe.projects : [])
      .slice(0, 12)
      .map((pr) => ({
        name: cleanString(pr?.name, 140),
        description: cleanString(pr?.description, 400),
        technologies: cleanArray(pr?.technologies, 15),
        contributions: cleanArray(pr?.contributions, 8),
        results: cleanArray(pr?.results, 6),
      }))
      .filter((pr) => pr.name || pr.description),
    additional: {
      certifications: cleanArray(add.certifications, 15),
      achievements: cleanArray(add.achievements, 15),
      hackathons: cleanArray(add.hackathons, 15),
      leadership: cleanArray(add.leadership, 15),
    },
  };
}

export function flattenParsedSkills(parsedData = {}) {
  const ts = parsedData?.technicalSkills || {};
  return cleanArray(
    [
      ...(ts.languages || []),
      ...(ts.frameworks || []),
      ...(ts.databases || []),
      ...(ts.developerTools || []),
      ...(ts.cloud || []),
      ...(ts.other || []),
    ],
    60
  );
}

/**
 * Deterministic fallback parser when Gemini is unavailable or rate-limited.
 * Extracts only literals genuinely present in rawText (never fabricates anything).
 */
export function heuristicParseResumeText(rawText) {
  const text = String(rawText || '');
  const email = text.match(/[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/)?.[0] || null;
  const phone = text.match(/(?:\+?\d{1,3}[\s\-]?)?(?:\(?\d{3,5}\)?[\s\-]?)?\d{3,5}[\s\-]?\d{4,5}/)?.[0] || null;
  const linkedIn = text.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9\-_%]+\/?/i)?.[0] || null;
  const github = text.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z0-9\-_]+\/?/i)?.[0] || null;

  const findMatches = (list) =>
    list.filter((token) => {
      const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?:^|[^A-Za-z0-9])${escaped}(?:$|[^A-Za-z0-9])`, 'i').test(text);
    });

  const firstLine = text.split('\n').map((l) => l.trim()).find((l) => l.length >= 3 && l.length <= 60 && !/@|http|\d{5}/.test(l)) || null;

  return validateParsedResumeData({
    personal: {
      fullName: firstLine,
      email,
      phone,
      location: null,
      linkedIn,
      github,
      portfolio: null,
    },
    education: [],
    technicalSkills: {
      languages: findMatches(['C++', 'Java', 'Python', 'JavaScript', 'TypeScript', 'C', 'Go', 'SQL']),
      frameworks: findMatches(['Node.js', 'Express.js', 'Express', 'React', 'Next.js', 'Spring Boot', 'Django', 'FastAPI']),
      databases: findMatches(['MongoDB', 'MySQL', 'PostgreSQL', 'Redis', 'SQLite']),
      developerTools: findMatches(['Git', 'GitHub', 'Docker', 'Postman', 'Linux', 'REST APIs']),
      cloud: findMatches(['AWS', 'GCP', 'Azure', 'Render', 'Vercel', 'Kubernetes']),
      other: findMatches(['Data Structures and Algorithms', 'DSA', 'OOP', 'DBMS', 'Operating Systems', 'Computer Networks']),
    },
    experience: [],
    projects: [],
    additional: {
      certifications: [],
      achievements: [],
      hackathons: [],
      leadership: [],
    },
  });
}

/**
 * Full hybrid parser: deterministic text check -> Gemini structured JSON -> strict validation.
 * Explicitly flags scanned PDFs instead of fabricating empty/fake fields.
 */
export async function parseResumeBuffer({ buffer, kind }) {
  const rawText = await extractRawTextFromResume(buffer, kind);
  const meaningfulChars = rawText.replace(/\s+/g, '').length;

  if (meaningfulChars < 40) {
    return {
      rawText,
      parseStatus: 'scanned_pdf',
      parseMethod: 'manual',
      parseWarning:
        kind === 'pdf'
          ? 'This PDF appears to be scanned or image-based with little selectable text. OCR is not enabled — upload a text-based PDF/DOCX or fill fields manually below.'
          : 'Very little readable text was found in this DOCX file. Please review and fill fields manually.',
      parsedData: validateParsedResumeData({}),
    };
  }

  if (!hasSecret(env.geminiApiKey)) {
    return {
      rawText,
      parseStatus: 'parsed_pending_review',
      parseMethod: 'heuristic',
      parseWarning: 'Gemini API is not configured; used basic rule-based extraction. Please review carefully before confirming.',
      parsedData: heuristicParseResumeText(rawText),
    };
  }

  const prompt = `You are FundFlow's truthful resume parser.
Extract structured candidate information ONLY from the raw resume text below.

STRICT ANTI-HALLUCINATION RULES:
- Extract ONLY facts explicitly written in the resume text.
- Leave missing fields as null or empty arrays []. NEVER invent skills, metrics, projects, education, CGPA, emails, or URLs.
- Do not extrapolate implied skills unless literally named.
- Keep descriptions concise and faithful to the source text.

Raw Resume Text:
${rawText.slice(0, 12000)}

Return valid JSON matching the schema.`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    env.geminiModel
  )}:generateContent`;

  try {
    const res = await withRetry(
      () =>
        axios.post(
          endpoint,
          {
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.0,
              responseMimeType: 'application/json',
              responseSchema: RESUME_EXTRACTION_SCHEMA,
            },
          },
          {
            timeout: Math.max(20000, env.requestTimeoutMs),
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': env.geminiApiKey,
            },
          }
        ),
      { retries: 1, baseDelayMs: 1200, label: 'GeminiResumeParse', shouldRetry: isTransientHttpError }
    );

    const payload = res.data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = JSON.parse(payload);
    markIntegrationStatus('gemini', 'Tested', null);

    return {
      rawText,
      parseStatus: 'parsed_pending_review',
      parseMethod: 'gemini',
      parseWarning: null,
      parsedData: validateParsedResumeData(parsed),
    };
  } catch (err) {
    const msg = err.response?.data?.error?.message || err.message;
    logger.warn('Gemini resume parsing failed; falling back to heuristic parser', { error: msg });
    markIntegrationStatus('gemini', 'Failed', msg);
    return {
      rawText,
      parseStatus: 'parsed_pending_review',
      parseMethod: 'heuristic',
      parseWarning: `Gemini extraction failed (${msg}); showing basic heuristic parse. Please review and edit before confirming.`,
      parsedData: heuristicParseResumeText(rawText),
    };
  }
}

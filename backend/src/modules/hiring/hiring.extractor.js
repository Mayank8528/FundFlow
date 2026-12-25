import axios from 'axios';
import { env, hasSecret } from '../../config/env.js';
import { isValidHttpUrl } from '../../utils/urlNormalizer.js';
import { stripHtml } from '../../utils/textUtils.js';
import { withRetry, isTransientHttpError } from '../../utils/retry.js';
import { markIntegrationStatus } from '../../services/integrationStatus.js';
import { logger } from '../../utils/logger.js';

const JOB_EXTRACTION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    companyName: { type: 'STRING' },
    jobTitle: { type: 'STRING' },
    jobDescription: { type: 'STRING' },
    jobType: { type: 'STRING', enum: ['Internship', 'Full-time', 'Contract', 'Unknown'] },
    experienceRequired: { type: 'STRING', nullable: true },
    requiredSkills: { type: 'ARRAY', items: { type: 'STRING' } },
    preferredSkills: { type: 'ARRAY', items: { type: 'STRING' } },
    location: { type: 'STRING', nullable: true },
    workMode: { type: 'STRING', enum: ['Remote', 'Hybrid', 'On-site', 'Unknown'] },
    applicationUrl: { type: 'STRING', nullable: true },
    publishedDate: { type: 'STRING', nullable: true },
    isActualVacancy: { type: 'BOOLEAN' },
    isSoftwareEngineeringRole: { type: 'BOOLEAN' },
    relevanceScore: { type: 'NUMBER' },
  },
  required: [
    'companyName',
    'jobTitle',
    'jobType',
    'workMode',
    'isActualVacancy',
    'isSoftwareEngineeringRole',
    'relevanceScore',
  ],
};

const KNOWN_SKILLS = [
  'C++', 'Java', 'Python', 'JavaScript', 'TypeScript', 'Go', 'Golang', 'Rust',
  'Node.js', 'Express.js', 'React', 'Next.js', 'Spring Boot', 'Django', 'FastAPI',
  'MongoDB', 'PostgreSQL', 'MySQL', 'SQL', 'Redis', 'Kafka', 'GraphQL', 'REST APIs',
  'Docker', 'Kubernetes', 'AWS', 'GCP', 'Azure', 'Git',
  'Data Structures and Algorithms', 'OOP', 'DBMS', 'Operating Systems', 'Computer Networks',
  'Machine Learning', 'AI', 'PyTorch', 'TensorFlow', 'LLM',
];

const TARGET_ROLE_REGEX =
  /\b(sde|swe|software\s+(?:development\s+)?engineer|software\s+developer|backend|back-end|full[\s-]?stack|node\.?js|java\s+developer|graduate\s+engineer\s+trainee|ai\/ml|ml\s+engineer|ai\s+engineer|machine\s+learning|intern|internship)\b/i;

function cleanList(arr) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const val = String(item || '').trim();
    if (!val) continue;
    const key = val.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(val);
    }
  }
  return out.slice(0, 20);
}

function parseDateSafe(val) {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function validateExtractedJob(raw, context = {}) {
  const safe = raw && typeof raw === 'object' ? raw : {};
  const sourceUrl = isValidHttpUrl(context.sourceUrl) ? context.sourceUrl.trim() : '';

  // Never invent application URLs; only accept valid http(s) URLs from source/extraction
  let applicationUrl = null;
  if (safe.applicationUrl && isValidHttpUrl(safe.applicationUrl)) {
    applicationUrl = safe.applicationUrl.trim();
  } else if (context.applicationUrl && isValidHttpUrl(context.applicationUrl)) {
    applicationUrl = context.applicationUrl.trim();
  }

  const allowedJobTypes = ['Internship', 'Full-time', 'Contract', 'Unknown'];
  const jobType = allowedJobTypes.includes(safe.jobType) ? safe.jobType : 'Unknown';

  const allowedWorkModes = ['Remote', 'Hybrid', 'On-site', 'Unknown'];
  const workMode = allowedWorkModes.includes(safe.workMode) ? safe.workMode : 'Unknown';

  const relRaw = Number(safe.relevanceScore);
  const relevanceScore = Number.isFinite(relRaw) ? Math.max(0, Math.min(100, Math.round(relRaw))) : 40;

  return {
    companyName: stripHtml(String(safe.companyName || context.companyName || '')).slice(0, 140),
    jobTitle: stripHtml(String(safe.jobTitle || context.title || '')).slice(0, 180),
    jobDescription: stripHtml(String(safe.jobDescription || context.snippet || context.content || '')).slice(0, 1500),
    jobType,
    experienceRequired:
      safe.experienceRequired && !/^(null|none|unknown|n\/a)$/i.test(String(safe.experienceRequired))
        ? String(safe.experienceRequired).trim().slice(0, 120)
        : null,
    requiredSkills: cleanList(safe.requiredSkills),
    preferredSkills: cleanList(safe.preferredSkills),
    location:
      safe.location && !/^(null|none|unknown|n\/a)$/i.test(String(safe.location))
        ? String(safe.location).trim().slice(0, 120)
        : null,
    workMode,
    applicationUrl,
    sourceUrl,
    publishedDate: parseDateSafe(safe.publishedDate || context.publishedAt),
    discoveredAt: new Date().toISOString(),
    isActualVacancy: Boolean(safe.isActualVacancy),
    isSoftwareEngineeringRole: Boolean(safe.isSoftwareEngineeringRole),
    relevanceScore,
    verificationStatus: context.isOfficialVerified ? 'Verified' : 'Unverified',
  };
}

/**
 * Deterministic fallback extractor when Gemini is unavailable or rate-limited.
 */
export function heuristicExtractJob(rawItem) {
  const title = stripHtml(rawItem.title || '').replace(/\s+-\s+[^-]+$/, '');
  const text = `${title}. ${stripHtml(rawItem.description || rawItem.snippet || rawItem.content || '')}`.slice(0, 4000);

  const isActualVacancy =
    !(/\b(expanding team|hiring plans|will hire|plans to hire|to hire \d+|massive hiring|looking to grow|raises?\s+\$)\b/i.test(title) &&
      !/\b(apply|opening|vacancy|job|intern|engineer|developer|role|position)\b/i.test(rawItem.sourceType || '')) &&
    /\b(sde|swe|software\s+engineer|software\s+developer|backend|full[\s-]?stack|developer|intern|engineer|trainee)\b/i.test(title);

  const isSoftwareEngineeringRole = TARGET_ROLE_REGEX.test(title) || TARGET_ROLE_REGEX.test(text);

  let jobType = 'Unknown';
  if (/\b(intern|internship|summer intern|winter intern)\b/i.test(text)) jobType = 'Internship';
  else if (/\b(contract|freelance|part[\s-]?time)\b/i.test(text)) jobType = 'Contract';
  else if (/\b(full[\s-]?time|permanent|fte)\b/i.test(text) || isActualVacancy) jobType = 'Full-time';

  let workMode = 'Unknown';
  if (/\b(remote|work from home|wfh)\b/i.test(text)) workMode = 'Remote';
  else if (/\bhybrid\b/i.test(text)) workMode = 'Hybrid';
  else if (/\b(on[\s-]?site|in[\s-]?office|work from office)\b/i.test(text)) workMode = 'On-site';

  const expMatch = text.match(/\b(\d+\s*(?:[-–to]+\s*\d+)?\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?experience|fresher|entry[\s-]?level|final[\s-]?year)\b/i);
  const experienceRequired = expMatch ? expMatch[1].trim() : null;

  const detectedSkills = KNOWN_SKILLS.filter((skill) => {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(text);
  });

  const locMatch =
    rawItem.location ||
    (text.match(/\b(Bengaluru|Bangalore|Noida|Gurugram|Gurgaon|Delhi NCR|Delhi|Hyderabad|Pune|Mumbai|Chennai|Remote|India|San Francisco|New York|London|Singapore)\b/i)?.[1] ?? null);

  return {
    data: validateExtractedJob(
      {
        companyName: rawItem.companyName || '',
        jobTitle: title,
        jobDescription: (rawItem.description || rawItem.snippet || title).slice(0, 1200),
        jobType,
        experienceRequired,
        requiredSkills: detectedSkills.slice(0, 10),
        preferredSkills: [],
        location: locMatch,
        workMode,
        applicationUrl: rawItem.applicationUrl || null,
        publishedDate: rawItem.publishedAt || null,
        isActualVacancy,
        isSoftwareEngineeringRole,
        relevanceScore: isSoftwareEngineeringRole ? (isActualVacancy ? 78 : 55) : 20,
      },
      rawItem
    ),
    method: 'heuristic',
    error: null,
  };
}

function buildJobExtractionPrompt(rawItem) {
  return `You are FundFlow V2's job intelligence analyst.
Analyze the following public job listing or hiring announcement for startup "${rawItem.companyName || 'Unknown'}".

Strict rules:
- Extract ONLY facts explicitly stated in the provided content. Never invent salary, experience, location, skills, or application links.
- Set applicationUrl to null unless an explicit valid application URL is present in the input metadata below.
- Distinguish actual vacancies (isActualVacancy = true, a specific open role) from general hiring announcements or news articles mentioning "plans to hire" (isActualVacancy = false).
- Set isSoftwareEngineeringRole = true only for software/engineering/backend/full-stack/SDE/GET/AI-ML/internship roles.
- Use "Unknown" for jobType or workMode if not stated. Use null for missing experienceRequired, location, or publishedDate.
- Separate requiredSkills vs preferredSkills based strictly on wording.

Input Metadata:
- Tracked Startup: ${rawItem.companyName || 'Unknown'}
- Source Type: ${rawItem.sourceType || 'public_feed'}
- Source URL: ${rawItem.sourceUrl || ''}
- Explicit Application URL: ${rawItem.applicationUrl || 'none'}
- Known Location: ${rawItem.location || 'unknown'}
- Published Date: ${rawItem.publishedAt ? new Date(rawItem.publishedAt).toISOString() : 'unknown'}
- Title: ${rawItem.title || ''}
- Text Content: ${stripHtml(rawItem.description || rawItem.content || rawItem.snippet || '').slice(0, 3500)}

Return valid JSON matching the schema.`;
}

/**
 * Extracts structured job fields using Gemini API with retry and heuristic fallback.
 */
export async function extractJobInfo(rawItem) {
  // Structured public ATS API items (Greenhouse / Lever / Ashby) already carry verified core fields
  if (rawItem.isOfficialAts && rawItem.title) {
    const fallback = heuristicExtractJob(rawItem);
    return {
      data: {
        ...fallback.data,
        isActualVacancy: true,
        verificationStatus: 'Verified',
        applicationUrl: isValidHttpUrl(rawItem.applicationUrl) ? rawItem.applicationUrl : rawItem.sourceUrl,
      },
      method: 'ats_api',
      error: null,
    };
  }

  if (!hasSecret(env.geminiApiKey)) {
    return heuristicExtractJob(rawItem);
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    env.geminiModel
  )}:generateContent`;

  try {
    const response = await withRetry(
      () =>
        axios.post(
          endpoint,
          {
            contents: [{ role: 'user', parts: [{ text: buildJobExtractionPrompt(rawItem) }] }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json',
              responseSchema: JOB_EXTRACTION_SCHEMA,
            },
          },
          {
            timeout: env.requestTimeoutMs,
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': env.geminiApiKey,
            },
          }
        ),
      {
        retries: 2,
        baseDelayMs: 1200,
        label: 'GeminiJobExtraction',
        shouldRetry: isTransientHttpError,
      }
    );

    const textPayload = response.data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!textPayload) throw new Error('Gemini returned empty job extraction payload');

    const parsed = JSON.parse(textPayload);
    markIntegrationStatus('gemini', 'Tested', null);

    return {
      data: validateExtractedJob(parsed, rawItem),
      method: 'gemini',
      error: null,
    };
  } catch (error) {
    const msg = error.response?.data?.error?.message || error.message;
    logger.warn('Gemini job extraction failed; falling back to heuristic', {
      company: rawItem.companyName,
      error: msg,
    });
    markIntegrationStatus('gemini', 'Failed', msg);
    const fallback = heuristicExtractJob(rawItem);
    return { ...fallback, error: msg };
  }
}

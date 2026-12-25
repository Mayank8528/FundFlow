import axios from 'axios';
import { env, hasSecret } from '../../config/env.js';
import { withRetry, isTransientHttpError } from '../../utils/retry.js';
import { markIntegrationStatus } from '../../services/integrationStatus.js';

const ANALYSIS_SCHEMA = {
  type: 'OBJECT',
  properties: {
    recommendedResumeName: { type: 'STRING' },
    matchScore: { type: 'NUMBER' },
    matchingSkills: { type: 'ARRAY', items: { type: 'STRING' } },
    missingSkills: { type: 'ARRAY', items: { type: 'STRING' } },
    improvementSuggestions: { type: 'ARRAY', items: { type: 'STRING' } },
    rationale: { type: 'STRING' },
  },
  required: ['recommendedResumeName', 'matchScore', 'matchingSkills', 'missingSkills', 'improvementSuggestions', 'rationale'],
};

function heuristicAnalyze(resumes, job) {
  const jdText = `${job.jobTitle || ''} ${job.jobDescription || ''} ${(job.requiredSkills || []).join(' ')} ${(job.preferredSkills || []).join(' ')}`.toLowerCase();
  const scored = resumes.map((r) => {
    const skills = r.skills || [];
    const matching = skills.filter((s) => jdText.includes(s.toLowerCase()));
    const score = skills.length > 0 ? Math.min(95, Math.round((matching.length / Math.max(1, (job.requiredSkills || []).length || skills.length)) * 100)) : 35;
    return { resume: r, matching, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  const missing = (job.requiredSkills || []).filter(
    (req) => !best.resume.skills.some((s) => s.toLowerCase() === req.toLowerCase())
  );
  return {
    recommendedResumeName: best.resume.name,
    recommendedResumeId: String(best.resume._id),
    matchScore: best.score,
    matchingSkills: best.matching,
    missingSkills: missing,
    improvementSuggestions: missing.length
      ? [`If you have genuine experience with ${missing.slice(0, 3).join(', ')}, highlight it clearly in your Skills or Projects section.`]
      : ['Your listed skills already cover the stated requirements; emphasize relevant backend project outcomes without inflating metrics.'],
    rationale: `${best.resume.name} (${best.resume.versionTag}) had the highest overlap with ${job.jobTitle}.`,
    method: 'heuristic',
  };
}

/**
 * Analyzes saved resume versions against a target Job Description.
 * STRICT RULE: Never fabricates candidate experience, metrics, or projects.
 */
export async function analyzeResumesForJob(resumes, job) {
  if (!resumes || resumes.length === 0) {
    throw Object.assign(new Error('Add at least one resume version first.'), { statusCode: 400 });
  }

  const fallback = heuristicAnalyze(resumes, job);
  if (!hasSecret(env.geminiApiKey)) return fallback;

  const resumeText = resumes
    .map(
      (r) =>
        `Resume: ${r.name} (${r.versionTag})\nTarget Roles: ${(r.targetRoles || []).join(', ')}\nSkills: ${(r.skills || []).join(', ')}\nProjects: ${(r.projects || []).join(' | ')}\nSummary: ${r.summary || r.rawText?.slice(0, 600) || ''}`
    )
    .join('\n---\n');

  const prompt = `You are a truthful career advisor comparing a candidate's existing resume versions to a job description.

STRICT TRUTHFULNESS RULES:
- Never invent experience, companies, metrics, GPA, or projects the candidate does not have.
- Recommend ONE of the provided resume versions by exact name.
- Suggestions must only recommend better phrasing, highlighting genuine existing skills, or learning missing skills.

Job:
- Title: ${job.jobTitle} (${job.companyName})
- Required Skills: ${(job.requiredSkills || []).join(', ')}
- Preferred Skills: ${(job.preferredSkills || []).join(', ')}
- Description: ${(job.jobDescription || '').slice(0, 1500)}

Candidate Resumes:
${resumeText}

Return JSON matching the schema.`;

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
              temperature: 0.2,
              responseMimeType: 'application/json',
              responseSchema: ANALYSIS_SCHEMA,
            },
          },
          {
            timeout: env.requestTimeoutMs,
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.geminiApiKey },
          }
        ),
      { retries: 1, baseDelayMs: 1000, label: 'GeminiResumeAnalysis', shouldRetry: isTransientHttpError }
    );

    const parsed = JSON.parse(res.data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
    markIntegrationStatus('gemini', 'Tested', null);
    const matchedDoc =
      resumes.find((r) => r.name.toLowerCase() === String(parsed.recommendedResumeName || '').toLowerCase()) ||
      resumes[0];

    return {
      ...parsed,
      recommendedResumeId: String(matchedDoc._id),
      recommendedResumeName: matchedDoc.name,
      method: 'gemini',
    };
  } catch {
    return fallback;
  }
}

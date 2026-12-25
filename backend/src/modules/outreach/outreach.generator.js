import axios from 'axios';
import { env, hasSecret } from '../../config/env.js';
import { withRetry, isTransientHttpError } from '../../utils/retry.js';
import { markIntegrationStatus } from '../../services/integrationStatus.js';
import { logger } from '../../utils/logger.js';

const DRAFT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    subject: { type: 'STRING' },
    body: { type: 'STRING' },
  },
  required: ['subject', 'body'],
};

function buildResumeContext(resume) {
  if (!resume) return 'Full-stack and backend-oriented projects';
  const parts = [];
  if (resume.summary) parts.push(resume.summary);
  const parsedProjects = Array.isArray(resume.parsedData?.projects)
    ? resume.parsedData.projects
        .filter((p) => p?.name)
        .slice(0, 3)
        .map((p) => `${p.name}${p.description ? `: ${p.description}` : ''}${p.technologies?.length ? ` [${p.technologies.slice(0, 4).join(', ')}]` : ''}`)
    : [];
  if (parsedProjects.length > 0) {
    parts.push(`Projects: ${parsedProjects.join(' | ')}`);
  } else if (Array.isArray(resume.projects) && resume.projects.length > 0) {
    parts.push(`Projects: ${resume.projects.slice(0, 3).join(' | ')}`);
  }
  const parsedExp = Array.isArray(resume.parsedData?.experience)
    ? resume.parsedData.experience
        .filter((e) => e?.company || e?.role)
        .slice(0, 2)
        .map((e) => `${e.role || 'Role'} at ${e.company || 'Company'}${e.duration ? ` (${e.duration})` : ''}`)
    : [];
  if (parsedExp.length > 0) {
    parts.push(`Experience: ${parsedExp.join(' | ')}`);
  }
  const achievements = [
    ...(resume.parsedData?.additional?.hackathons || []),
    ...(resume.parsedData?.additional?.achievements || []),
  ].slice(0, 2);
  if (achievements.length > 0) {
    parts.push(`Highlights: ${achievements.join(' | ')}`);
  }
  return parts.join('\n  ') || 'Full-stack and backend-oriented projects';
}

function buildFallbackDraft({ startup, contact, job, candidate, resume, channel, messageType }) {
  const firstName = (contact?.name || '').split(/\s+/)[0] || 'there';
  const company = startup?.name || 'your team';
  const stage = startup?.latestFundingStage && startup.latestFundingStage !== 'Undisclosed'
    ? ` ${startup.latestFundingStage}`
    : '';
  const amount = startup?.latestFundingAmount ? ` (${startup.latestFundingAmount})` : '';
  const roleRef = job?.jobTitle ? `the ${job.jobTitle} opening` : 'backend / software engineering opportunities';
  const skills = (resume?.skills?.length ? resume.skills : candidate?.skills || ['Node.js', 'Express.js', 'MongoDB', 'SQL']).slice(0, 4).join(', ');

  if (channel === 'linkedin_connection') {
    const body = `Hi ${firstName}, congrats on ${company}'s${stage} round${amount}! I'm a final-year B.Tech CS student focused on ${skills}. Would love to connect and follow your engineering team's work.`.slice(0, 295);
    return { subject: '', body, generatedBy: 'heuristic' };
  }

  if (channel === 'linkedin_followup' || messageType === 'followup_1') {
    return {
      subject: `Following up — ${roleRef} at ${company}`,
      body: `Hi ${firstName},\n\nJust following up briefly on my earlier note regarding ${roleRef} at ${company}. I'm building full-stack and backend projects using ${skills} and would appreciate a quick chat or pointer to the right hiring contact.\n\nBest,\n${candidate?.name || 'Mayank Srivastava'}`,
      generatedBy: 'heuristic',
    };
  }

  if (messageType === 'followup_2') {
    return {
      subject: `Final note — ${company} engineering`,
      body: `Hi ${firstName},\n\nI know things move fast after a${stage} round, so I'll keep this brief. If you're open to speaking with a final-year B.Tech CS candidate skilled in ${skills}, I'd be grateful to share my resume. Wishing you and the ${company} team a great quarter!\n\nBest,\n${candidate?.name || 'Mayank Srivastava'}`,
      generatedBy: 'heuristic',
    };
  }

  return {
    subject: `${job?.jobTitle || 'Backend / SDE Opportunity'} — ${candidate?.name || 'Mayank Srivastava'}`,
    body: `Hi ${firstName},\n\nCongratulations to you and the ${company} team on the recent${stage} milestone${amount}.\n\nI'm ${candidate?.name || 'Mayank Srivastava'}, a ${candidate?.education || 'final-year B.Tech Computer Science student'} focused on backend and software engineering (${skills}). I noticed ${company}'s work${job?.jobTitle ? ` and the ${job.jobTitle} role` : ''} and would love to be considered for software engineering or internship opportunities.\n\nWould you be open to a brief 10-minute chat or pointing me toward the right person on your engineering team?\n\nBest regards,\n${candidate?.name || 'Mayank Srivastava'}`,
    generatedBy: 'heuristic',
  };
}

/**
 * Generates an editable outreach draft via Gemini API (never sends automatically).
 * Strictly forbids inventing candidate achievements, fake projects, or false metrics.
 */
export async function generateOutreachDraft({
  startup,
  fundingEvent,
  contact,
  job,
  candidate,
  resume,
  channel = 'email',
  messageType = 'initial',
  approachTag = 'funding_first_mover',
}) {
  const fallback = buildFallbackDraft({ startup, contact, job, candidate, resume, channel, messageType });

  if (!hasSecret(env.geminiApiKey)) {
    return fallback;
  }

  const charConstraint =
    channel === 'linkedin_connection'
      ? 'STRICT LIMIT: body MUST be under 290 characters. subject should be empty string "".'
      : 'Keep concise, respectful, human, and under 160 words. No buzzword fluff.';

  const prompt = `You are drafting a personalized outreach message for a human candidate to REVIEW, EDIT, and manually approve before sending.

STRICT TRUTHFULNESS RULES:
- Never fabricate candidate work experience, companies, GPA, metrics, or projects.
- Use ONLY the facts provided below.
- ${charConstraint}
- Do NOT claim the candidate already applied unless stated.
- Tone: concise, respectful, engineer-to-engineer.

Context:
- Channel: ${channel} (${messageType})
- Approach: ${approachTag}
- Startup: ${startup?.name || 'Unknown'}
- Product Summary: ${startup?.description || fundingEvent?.description || 'Not provided'}
- Funding: ${fundingEvent?.fundingStage || startup?.latestFundingStage || 'Undisclosed'} ${fundingEvent?.fundingAmount || startup?.latestFundingAmount || ''}
- Recipient: ${contact?.name || 'Team'} (${contact?.designation || contact?.roleType || 'Leadership'})
- Target Job: ${job ? `${job.jobTitle} (${job.jobType}, ${job.location || 'location unspecified'})` : 'General Software Engineer / Backend / Internship outreach'}
- Job Key Skills: ${job?.requiredSkills?.join(', ') || 'not specified'}
- Candidate Name: ${candidate?.name || 'Mayank Srivastava'}
- Candidate Education: ${candidate?.education || 'Final-year B.Tech Computer Science student'}
- Candidate Skills: ${(resume?.skills?.length ? resume.skills : candidate?.skills || []).join(', ')}
- Candidate Projects/Resume Context: ${buildResumeContext(resume)}

Return JSON with "subject" and "body".`;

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
              temperature: 0.35,
              responseMimeType: 'application/json',
              responseSchema: DRAFT_SCHEMA,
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
      { retries: 1, baseDelayMs: 1000, label: 'GeminiOutreachDraft', shouldRetry: isTransientHttpError }
    );

    const parsed = JSON.parse(res.data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
    if (!parsed.body) throw new Error('Empty body from Gemini');

    markIntegrationStatus('gemini', 'Tested', null);
    const body =
      channel === 'linkedin_connection' ? String(parsed.body).trim().slice(0, 295) : String(parsed.body).trim();
    return {
      subject: channel === 'linkedin_connection' ? '' : String(parsed.subject || fallback.subject).trim(),
      body,
      generatedBy: 'gemini',
    };
  } catch (error) {
    logger.warn('Gemini outreach generation failed; using heuristic fallback', { error: error.message });
    return fallback;
  }
}

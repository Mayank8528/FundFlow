import { DEFAULT_CANDIDATE_PROFILE } from '../config/constants.js';

/**
 * Generates lightweight V1 first-mover outreach intelligence and a short LinkedIn
 * connection request preview grounded strictly in verified startup fields and
 * the configurable candidate profile (never inventing candidate achievements).
 */
export function generateOutreachIntelligence(event, candidateProfile = DEFAULT_CANDIDATE_PROFILE) {
  const profile = {
    ...DEFAULT_CANDIDATE_PROFILE,
    ...(candidateProfile || {}),
  };

  const startupName = event.startupName || 'this startup';
  const stage = event.fundingStage && event.fundingStage !== 'Undisclosed' ? event.fundingStage : 'recent';
  const amountPart = event.fundingAmount ? ` (${event.fundingAmount})` : '';
  const industries = Array.isArray(event.industries) ? event.industries : [];
  const primaryIndustry = industries[0] || 'technology';

  const whyApproach = `${startupName} recently announced a ${stage} funding round${amountPart} in ${primaryIndustry}${
    event.location ? ` (${event.location})` : ''
  }. Reaching out early puts you on the founders' and engineering team's radar as they plan product and engineering priorities.`;

  const productSummary = event.description
    ? event.description
    : `${startupName} operates in ${industries.length ? industries.join(', ') : 'the technology sector'}. Verify full product details on the company website or source article before messaging.`;

  const expansionSignal = event.hasVerifiedHiringSignal && event.hiringSignals?.length
    ? `Verified article signal: ${event.hiringSignals[0]}. Fresh capital commonly supports engineering execution and infrastructure work.`
    : `No explicit hiring statement was verified in the news article. Treat engineering hiring as unconfirmed and keep outreach exploratory.`;

  const founderName = event.founders?.[0];
  const founderApproachTip = founderName
    ? `Reference ${startupName}'s ${stage} milestone concisely to ${founderName} or the CTO/engineering lead, highlight a relevant backend or full-stack project, and ask whether they are open to Software Engineer, Backend, or Internship conversations.`
    : `Look up the founder, CTO, or engineering manager on LinkedIn, congratulate them briefly on the ${stage} announcement, and mention your practical backend/full-stack skills without sending a generic pitch.`;

  // Match real candidate skills to the startup's sectors (no invented skills)
  const candidateSkills = Array.isArray(profile.skills) ? profile.skills : DEFAULT_CANDIDATE_PROFILE.skills;
  const industryText = `${industries.join(' ')} ${event.description || ''}`.toLowerCase();
  const matched = [];
  const pickIf = (skillName) => {
    const found = candidateSkills.find((s) => s.toLowerCase() === skillName.toLowerCase());
    if (found && !matched.includes(found)) matched.push(found);
  };

  if (/api|backend|saas|platform|cloud|enterprise|fintech|infra|data|ai|developer/.test(industryText)) {
    pickIf('Node.js');
    pickIf('Express.js');
    pickIf('REST APIs');
    pickIf('MongoDB');
    pickIf('SQL');
  }
  if (/web|full|product|edtech|health|commerce/.test(industryText)) {
    pickIf('JavaScript');
    pickIf('Node.js');
    pickIf('MongoDB');
  }
  if (/performance|robotics|deeptech|system|engine|ml|ai/.test(industryText)) {
    pickIf('C++');
    pickIf('Backend Development');
  }
  if (matched.length === 0) {
    matched.push(...candidateSkills.slice(0, 4));
  }

  const greeting = founderName ? `Hi ${founderName.split(' ')[0]},` : 'Hi there,';
  const draftRaw = `${greeting} congrats on ${startupName}'s ${stage} round${amountPart}! I'm a final-year B.Tech CS student focused on backend & full-stack dev (${matched
    .slice(0, 3)
    .join(', ')}). Would love to connect and follow your engineering journey.`;
  const linkedInConnectionDraft = draftRaw.slice(0, 295);

  return {
    whyApproach,
    productSummary,
    expansionSignal,
    founderApproachTip,
    skillMatch: matched.slice(0, 6),
    linkedInConnectionDraft,
  };
}

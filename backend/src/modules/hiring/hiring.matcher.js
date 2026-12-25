import { INITIAL_CANDIDATE_PROFILE } from '../candidate/candidate.model.js';

const SKILL_ALIASES = {
  javascript: ['js', 'javascript', 'ecmascript', 'es6'],
  'node.js': ['node', 'nodejs', 'node.js'],
  'express.js': ['express', 'expressjs', 'express.js'],
  'c++': ['c++', 'cpp'],
  mongodb: ['mongo', 'mongodb', 'mongoose'],
  sql: ['sql', 'mysql', 'postgresql', 'postgres', 'sqlite', 'rdbms'],
  'rest apis': ['rest', 'rest api', 'rest apis', 'restful', 'restful apis', 'http api'],
  'data structures and algorithms': ['dsa', 'data structures', 'algorithms', 'data structures and algorithms'],
  oop: ['oop', 'object oriented', 'object-oriented programming'],
  dbms: ['dbms', 'database management', 'databases', 'database design'],
  'operating systems': ['os', 'operating systems', 'linux', 'concurrency'],
  'computer networks': ['computer networks', 'networking', 'tcp/ip', 'http'],
  java: ['java', 'spring', 'spring boot'],
  'backend systems': ['backend', 'back-end', 'distributed systems', 'microservices', 'apis', 'server-side'],
  'ai/ml-related software projects': ['ai', 'ml', 'machine learning', 'llm', 'genai', 'ai/ml', 'python ai'],
};

function normalizeToken(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function expandSkillSet(skills = []) {
  const expanded = new Set();
  for (const raw of skills) {
    const clean = normalizeToken(raw);
    if (!clean) continue;
    expanded.add(clean);
    for (const [canonical, aliases] of Object.entries(SKILL_ALIASES)) {
      if (clean === canonical || aliases.includes(clean)) {
        expanded.add(canonical);
        aliases.forEach((a) => expanded.add(a));
      }
    }
  }
  return expanded;
}

function skillMatchesCandidate(jobSkill, candidateExpanded) {
  const clean = normalizeToken(jobSkill);
  if (!clean) return false;
  if (candidateExpanded.has(clean)) return true;

  for (const [canonical, aliases] of Object.entries(SKILL_ALIASES)) {
    if (clean === canonical || aliases.includes(clean)) {
      if (candidateExpanded.has(canonical) || aliases.some((a) => candidateExpanded.has(a))) {
        return true;
      }
    }
  }

  // Handle compound strings like "Node.js / Express"
  return [...candidateExpanded].some(
    (cs) => cs.length >= 3 && (clean.includes(cs) || (clean.length >= 3 && cs.includes(clean)))
  );
}

/**
 * Extracts minimum required years of experience if explicitly stated (e.g. "3-5 years", "2+ years").
 */
export function parseMinRequiredYears(experienceText, descriptionText = '') {
  const combined = `${experienceText || ''} ${String(descriptionText || '').slice(0, 600)}`;
  if (/\b(intern|internship|fresher|freshers|new grad|graduate|entry[\s-]?level|0[\s\-–]+(?:1|2)\s*years?|final[\s-]?year)\b/i.test(combined)) {
    // Only return 0 if there isn't a higher explicit requirement like "3+ years"
    const strictHigher = combined.match(/\b([3-9]|1[0-5])\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?experience\b/i);
    if (!strictHigher) return 0;
  }

  const rangeMatch = combined.match(/\b(\d+)\s*[-–to]+\s*(\d+)\s*(?:years?|yrs?)\b/i);
  if (rangeMatch) return Number.parseInt(rangeMatch[1], 10);

  const plusMatch = combined.match(/\b(\d+)\s*\+\s*(?:years?|yrs?)\b/i);
  if (plusMatch) return Number.parseInt(plusMatch[1], 10);

  const exactMatch = combined.match(/\b(\d+)\s*(?:years?|yrs?)\s+(?:of\s+)?(?:relevant\s+|software\s+|industry\s+)?experience\b/i);
  if (exactMatch) return Number.parseInt(exactMatch[1], 10);

  return null;
}

export const CORE_ROLE_CATEGORIES = [
  'backend',
  'fullstack',
  'sde_swe',
  'java_backend',
  'nodejs_backend',
  'aiml',
  'internship_swe',
];

export const EXCLUDED_ROLE_CATEGORIES = [
  'support',
  'sales_marketing',
  'operations',
  'non_technical',
];

/**
 * Classifies a job title into an explicit roleCategory.
 * Support, sales, solutions/TAM, marketing, BD, operations, and non-technical
 * roles are checked FIRST so words like "Engineer" in "Customer Support Engineer"
 * or "Sales Engineer" can NEVER sneak past relevance filtering.
 */
export function classifyJobRoleCategory(jobTitle = '', _jobDescription = '') {
  const title = normalizeToken(jobTitle);

  // 1. Strict non-core / excluded checks FIRST
  if (
    /\b(customer\s+support|tech(?:nical)?\s+support|support\s+engineer|customer\s+success|help\s*desk|desktop\s+support|it\s+support|application\s+support|field\s+service|tam\b|technical\s+account\s+manager|customer\s+engineer|implementation\s+specialist|onboarding\s+specialist)\b/i.test(
      title
    )
  ) {
    return 'support';
  }

  if (
    /\b(sales\s+engineer|pre[\s-]?sales|solutions?\s+engineer|solutions?\s+architect|account\s+executive|business\s+development|\bbdr\b|\bsdr\b|sales\s+rep|growth\s+marketer|marketing|seo\b|social\s+media|content\s+writer|copywriter|partnerships|revops|revenue\s+operations|commercial)\b/i.test(
      title
    )
  ) {
    return 'sales_marketing';
  }

  if (
    /\b(operations?\s+manager|ops\s+associate|business\s+operations|bizops|supply\s+chain|logistics|procurement|workplace|office\s+manager|executive\s+assistant|project\s+coordinator|scrum\s+master|support\s+ops)\b/i.test(
      title
    )
  ) {
    return 'operations';
  }

  if (
    /\b(recruiter|talent\s+acquisition|\bhr\b|human\s+resources|people\s+ops|finance|accountant|legal|counsel|compliance|designer|ui\/ux|ux\s+researcher|graphic\s+design|product\s+manager|program\s+manager|analyst\s+intern|sales\s+intern|marketing\s+intern|hr\s+intern)\b/i.test(
      title
    )
  ) {
    return 'non_technical';
  }

  // 2. Relevant software engineering categories
  if (
    /\b(intern|internship|trainee|graduate\s+engineer|\bget\b)\b/i.test(title) &&
    /\b(software|sde|swe|backend|back-end|full[\s-]?stack|node|java|ai|ml|machine\s+learning|developer|engineer|engineering)\b/i.test(
      title
    )
  ) {
    return 'internship_swe';
  }

  if (/\b(node\.?js|nodejs|express\.?js)\b/i.test(title)) return 'nodejs_backend';
  if (/\b(java\s+(?:developer|engineer|backend)|spring\s*boot)\b/i.test(title)) return 'java_backend';
  if (/\b(backend|back-end|server[\s-]?side|api\s+engineer)\b/i.test(title)) return 'backend';
  if (/\b(full[\s-]?stack)\b/i.test(title)) return 'fullstack';
  if (/\b(ai\/ml|ml\s+engineer|ai\s+engineer|machine\s+learning|deep\s+learning|llm\s+engineer|genai\s+engineer)\b/i.test(title)) {
    return 'aiml';
  }
  if (/\b(sde|swe|software\s+(?:development\s+)?engineer|software\s+developer|founding\s+engineer|platform\s+engineer|systems?\s+engineer)\b/i.test(title)) {
    return 'sde_swe';
  }

  if (/\b(engineer|developer|programmer)\b/i.test(title)) {
    return 'other_engineering';
  }

  return 'non_technical';
}

export function isJobRoleEligible(roleCategory, candidate = {}) {
  if (EXCLUDED_ROLE_CATEGORIES.includes(roleCategory)) {
    return Boolean(candidate.allowNonCoreRoles);
  }
  if (CORE_ROLE_CATEGORIES.includes(roleCategory)) return true;
  // other_engineering: eligible only if user allows non-core OR kept separate (no auto-alert)
  return Boolean(candidate.allowNonCoreRoles);
}

/**
 * Evaluates a Job against the CandidateProfile using the exact V2 100-point rubric:
 * - Required skill match: 40 pts
 * - Preferred skill match: 15 pts
 * - Role relevance: 20 pts
 * - Experience/eligibility compatibility: 15 pts
 * - Location and work-mode preference: 10 pts
 *
 * A high numerical match score NEVER overrides an incompatible roleCategory.
 */
export function calculateJobMatchScore(job, candidateInput = INITIAL_CANDIDATE_PROFILE) {
  const candidate = {
    ...INITIAL_CANDIDATE_PROFILE,
    ...(candidateInput || {}),
  };

  const roleCategory = job.roleCategory || classifyJobRoleCategory(job.jobTitle, job.jobDescription);
  const isRoleEligible = isJobRoleEligible(roleCategory, candidate);

  const candidateCoreSkills = expandSkillSet([
    ...(candidate.skills || []),
    ...(candidate.preferredTechnologies || []),
  ]);

  const requiredSkills = Array.isArray(job.requiredSkills) ? job.requiredSkills.filter(Boolean) : [];
  const preferredSkills = Array.isArray(job.preferredSkills) ? job.preferredSkills.filter(Boolean) : [];

  const matchingSkills = [];
  const missingRequiredSkills = [];
  const missingPreferredSkills = [];

  // 1. Required Skill Match (40 pts)
  let reqMatchedCount = 0;
  for (const skill of requiredSkills) {
    if (skillMatchesCandidate(skill, candidateCoreSkills)) {
      reqMatchedCount += 1;
      if (!matchingSkills.includes(skill)) matchingSkills.push(skill);
    } else {
      missingRequiredSkills.push(skill);
    }
  }

  let requiredScore;
  if (requiredSkills.length > 0) {
    requiredScore = Math.round((reqMatchedCount / requiredSkills.length) * 40);
  } else {
    // Infer from title/description without inventing skills
    const text = `${job.jobTitle || ''} ${job.jobDescription || ''}`.toLowerCase();
    const detectedMatches = (candidate.skills || []).filter((s) =>
      text.includes(normalizeToken(s)) ||
      (SKILL_ALIASES[normalizeToken(s)] || []).some((al) => text.includes(al))
    );
    detectedMatches.forEach((m) => {
      if (!matchingSkills.includes(m)) matchingSkills.push(m);
    });
    requiredScore = detectedMatches.length > 0 ? Math.min(34, 16 + detectedMatches.length * 5) : 18;
  }

  // 2. Preferred Skill Match (15 pts)
  let prefMatchedCount = 0;
  for (const skill of preferredSkills) {
    if (skillMatchesCandidate(skill, candidateCoreSkills)) {
      prefMatchedCount += 1;
      if (!matchingSkills.includes(skill)) matchingSkills.push(skill);
    } else {
      missingPreferredSkills.push(skill);
    }
  }
  const preferredScore =
    preferredSkills.length > 0 ? Math.round((prefMatchedCount / preferredSkills.length) * 15) : 9;

  // 3. Role Relevance (20 pts)
  const titleLower = normalizeToken(job.jobTitle);
  const targetRolePatterns = [
    /\b(backend|back-end)\b/,
    /\b(software\s+(?:development\s+)?engineer|software\s+developer|\bsde\b|\bswe\b)\b/,
    /\b(full[\s-]?stack)\b/,
    /\b(node\.?js|nodejs|express)\b/,
    /\b(java\s+developer|java\s+engineer)\b/,
    /\b(graduate\s+engineer\s+trainee|\bget\b)\b/,
    /\b(ai\/ml|ml\s+engineer|machine\s+learning|ai\s+engineer)\b/,
    /\b(intern|internship)\b/,
  ];
  const preferredRolesLower = (candidate.preferredRoles || []).map(normalizeToken);
  const exactPreferredRole = preferredRolesLower.some(
    (r) => r && (titleLower.includes(r) || r.includes(titleLower))
  );
  const genericEngMatch = targetRolePatterns.some((re) => re.test(titleLower));

  const nonTargetPenalty = EXCLUDED_ROLE_CATEGORIES.includes(roleCategory);

  let roleScore = 6;
  if (nonTargetPenalty) {
    roleScore = 0;
  } else if (CORE_ROLE_CATEGORIES.includes(roleCategory)) {
    roleScore = exactPreferredRole ? 20 : 18;
  } else if (roleCategory === 'other_engineering') {
    roleScore = 8;
  }

  // 4. Experience & Eligibility Compatibility (15 pts)
  const candidateYoe = Number(candidate.yearsOfExperience) || 0;
  const minRequiredYears = parseMinRequiredYears(job.experienceRequired, job.jobDescription);
  const eligibilityConcerns = [];
  let experienceScore = 10; // neutral when experience is unspecified

  if (/\b(staff|principal|director|vp|head\s+of|architect|lead\s+engineer)\b/i.test(titleLower)) {
    experienceScore = 2;
    eligibilityConcerns.push('Senior/leadership title exceeds current experience level');
  } else if (minRequiredYears !== null) {
    if (minRequiredYears <= candidateYoe) {
      experienceScore = 15;
    } else if (minRequiredYears - candidateYoe <= 1) {
      experienceScore = 10;
      eligibilityConcerns.push(`Requires ~${minRequiredYears} yr(s) experience (candidate: ${candidateYoe} yr)`);
    } else {
      experienceScore = Math.max(2, 6 - (minRequiredYears - candidateYoe));
      eligibilityConcerns.push(
        `Explicitly requires ${minRequiredYears}+ years of experience (exceeds candidate profile: ${candidateYoe} yr)`
      );
    }
  } else if (job.jobType === 'Internship' || /\bintern\b/i.test(titleLower)) {
    experienceScore = 15;
  } else if (/\bsenior|\bsr\.?\b/i.test(titleLower) && candidateYoe < 3) {
    experienceScore = 3;
    eligibilityConcerns.push('Senior-level role likely requires more industry experience');
  }

  // Check job type preference
  const prefJobTypes = (candidate.preferredJobTypes || []).map(normalizeToken);
  if (
    job.jobType &&
    job.jobType !== 'Unknown' &&
    prefJobTypes.length > 0 &&
    !prefJobTypes.includes(normalizeToken(job.jobType))
  ) {
    eligibilityConcerns.push(`Job type (${job.jobType}) is outside preferred types (${candidate.preferredJobTypes.join(', ')})`);
    experienceScore = Math.max(0, experienceScore - 3);
  }

  // 5. Location & Work-Mode Preference (10 pts)
  const prefLocs = (candidate.preferredLocations || []).map(normalizeToken);
  const prefModes = (candidate.preferredWorkModes || []).map(normalizeToken);
  const jobLoc = normalizeToken(job.location);
  const jobMode = normalizeToken(job.workMode);

  let locationScore = 5; // unknown
  const modeMatches = jobMode && jobMode !== 'unknown' && prefModes.includes(jobMode);
  const locMatches = jobLoc && prefLocs.some((loc) => jobLoc.includes(loc) || loc.includes(jobLoc));
  const isRemote = jobMode === 'remote' || /\bremote\b/i.test(jobLoc);

  if (isRemote && prefModes.includes('remote')) {
    locationScore = 10;
  } else if (locMatches && modeMatches) {
    locationScore = 10;
  } else if (locMatches) {
    locationScore = 8;
  } else if (modeMatches) {
    locationScore = 7;
  } else if (jobLoc && !locMatches) {
    locationScore = 4;
  }

  if (nonTargetPenalty && !candidate.allowNonCoreRoles) {
    eligibilityConcerns.unshift(
      `Excluded role category (${roleCategory}) — not aligned with target software engineering roles`
    );
  }

  let totalMatchScore = Math.max(
    0,
    Math.min(100, requiredScore + preferredScore + roleScore + experienceScore + locationScore)
  );

  // Hard cap incompatible role categories so they never masquerade as high-match opportunities
  if (nonTargetPenalty && !candidate.allowNonCoreRoles) {
    totalMatchScore = Math.min(25, totalMatchScore);
  }

  const reasons = [];
  if (nonTargetPenalty && !candidate.allowNonCoreRoles) {
    reasons.push(`Excluded category: ${roleCategory}`);
  } else {
    if (matchingSkills.length > 0) reasons.push(`Matches ${matchingSkills.slice(0, 4).join(', ')}`);
    if (exactPreferredRole) reasons.push('strong title alignment');
    else if (CORE_ROLE_CATEGORIES.includes(roleCategory)) reasons.push(`core target role (${roleCategory})`);
    if (missingRequiredSkills.length > 0) reasons.push(`missing required: ${missingRequiredSkills.slice(0, 3).join(', ')}`);
  }
  if (eligibilityConcerns.length > 0) reasons.push('review eligibility concerns');

  return {
    roleCategory,
    isRoleEligible,
    matchScore: totalMatchScore,
    matchDetails: {
      matchingSkills,
      missingRequiredSkills,
      missingPreferredSkills,
      eligibilityConcerns,
      explanation: reasons.length ? reasons.join(' • ') : 'Partial match based on available listing metadata.',
      breakdown: {
        requiredSkills: { score: requiredScore, max: 40 },
        preferredSkills: { score: preferredScore, max: 15 },
        roleRelevance: { score: roleScore, max: 20 },
        experienceCompatibility: { score: experienceScore, max: 15 },
        locationWorkMode: { score: locationScore, max: 10 },
      },
    },
  };
}

/**
 * Calculates the separate V2 Opportunity Score (0–100):
 * - Job match score: 50%
 * - Job freshness: 20%
 * - Funding recency: 15%
 * - Source reliability: 15%
 *
 * NOTE: Ranks discovery/outreach priority only — NOT a prediction of interview selection or hiring probability.
 */
export function calculateOpportunityScore({
  matchScore = 0,
  publishedDate = null,
  discoveredAt = null,
  fundingDate = null,
  sourceReliability = 70,
  now = new Date(),
}) {
  const nowMs = new Date(now).getTime();

  // Job freshness (0..100)
  const jobRef = publishedDate || discoveredAt;
  let freshnessRaw = 60;
  if (jobRef) {
    const ageDays = Math.max(0, (nowMs - new Date(jobRef).getTime()) / (1000 * 60 * 60 * 24));
    if (ageDays <= 1) freshnessRaw = 100;
    else if (ageDays <= 3) freshnessRaw = 90;
    else if (ageDays <= 7) freshnessRaw = 78;
    else if (ageDays <= 14) freshnessRaw = 60;
    else if (ageDays <= 30) freshnessRaw = 40;
    else freshnessRaw = 20;
  }

  // Funding recency (0..100)
  let fundingRaw = 50;
  if (fundingDate) {
    const ageDays = Math.max(0, (nowMs - new Date(fundingDate).getTime()) / (1000 * 60 * 60 * 24));
    if (ageDays <= 7) fundingRaw = 100;
    else if (ageDays <= 30) fundingRaw = 88;
    else if (ageDays <= 90) fundingRaw = 72;
    else if (ageDays <= 180) fundingRaw = 55;
    else fundingRaw = 35;
  }

  const reliabilityRaw = Math.max(0, Math.min(100, Number(sourceReliability) || 70));

  const jobMatchPart = Math.round(Math.max(0, Math.min(100, matchScore)) * 0.5);
  const freshnessPart = Math.round(freshnessRaw * 0.2);
  const fundingPart = Math.round(fundingRaw * 0.15);
  const reliabilityPart = Math.round(reliabilityRaw * 0.15);

  const opportunityScore = Math.max(
    0,
    Math.min(100, jobMatchPart + freshnessPart + fundingPart + reliabilityPart)
  );

  return {
    opportunityScore,
    opportunityBreakdown: {
      jobMatch: { score: jobMatchPart, weight: 50 },
      jobFreshness: { score: freshnessPart, weight: 20 },
      fundingRecency: { score: fundingPart, weight: 15 },
      sourceReliability: { score: reliabilityPart, weight: 15 },
    },
  };
}

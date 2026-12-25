import { CandidateProfile, INITIAL_CANDIDATE_PROFILE } from './candidate.model.js';
import { UserSettings } from '../../models/UserSettings.js';
import { Job } from '../hiring/hiring.model.js';
import { calculateJobMatchScore, calculateOpportunityScore } from '../hiring/hiring.matcher.js';
import { logger } from '../../utils/logger.js';

function cleanArray(input) {
  if (!Array.isArray(input)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of input) {
    const val = String(raw || '').trim();
    if (!val) continue;
    const key = val.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(val);
    }
  }
  return out;
}

export async function getOrCreateCandidateProfile() {
  let profile = await CandidateProfile.findOne({ key: 'default' });
  if (!profile) {
    profile = await CandidateProfile.create(INITIAL_CANDIDATE_PROFILE);
    logger.info('Seeded initial CandidateProfile for FundFlow V2');
  }
  return profile;
}

/**
 * Recalculates matchScore and opportunityScore across all stored jobs
 * whenever the candidate profile is updated.
 */
export async function recalculateAllJobMatches(profile) {
  const jobs = await Job.find({ status: { $ne: 'Expired' } });
  let updated = 0;

  for (const job of jobs) {
    const match = calculateJobMatchScore(job, profile);
    const opp = calculateOpportunityScore({
      matchScore: match.matchScore,
      publishedDate: job.publishedDate,
      discoveredAt: job.discoveredAt,
      fundingDate: job.fundingDateSnapshot,
      sourceReliability: job.sourceReliability,
    });

    job.roleCategory = match.roleCategory;
    job.isRoleEligible = match.isRoleEligible;
    job.matchScore = match.matchScore;
    job.matchDetails = match.matchDetails;
    job.opportunityScore = opp.opportunityScore;
    job.opportunityBreakdown = opp.opportunityBreakdown;
    await job.save();
    updated += 1;
  }

  return updated;
}

export async function updateCandidateProfile(payload = {}) {
  const profile = await getOrCreateCandidateProfile();

  if (typeof payload.name === 'string' && payload.name.trim()) {
    profile.name = payload.name.trim().slice(0, 120);
  }
  if (typeof payload.education === 'string') {
    profile.education = payload.education.trim().slice(0, 240);
  }
  if (payload.yearsOfExperience !== undefined) {
    const yoe = Number(payload.yearsOfExperience);
    if (Number.isFinite(yoe) && yoe >= 0 && yoe <= 50) profile.yearsOfExperience = yoe;
  }
  if (Array.isArray(payload.skills)) profile.skills = cleanArray(payload.skills);
  if (Array.isArray(payload.preferredTechnologies)) {
    profile.preferredTechnologies = cleanArray(payload.preferredTechnologies);
  }
  if (Array.isArray(payload.preferredRoles)) profile.preferredRoles = cleanArray(payload.preferredRoles);
  if (Array.isArray(payload.preferredLocations)) {
    profile.preferredLocations = cleanArray(payload.preferredLocations);
  }
  if (Array.isArray(payload.preferredWorkModes)) {
    profile.preferredWorkModes = cleanArray(payload.preferredWorkModes);
  }
  if (Array.isArray(payload.preferredJobTypes)) {
    profile.preferredJobTypes = cleanArray(payload.preferredJobTypes);
  }

  await profile.save();

  // Keep V1 UserSettings.candidateProfile summary in sync so outreach drafts stay consistent
  await UserSettings.updateOne(
    { key: 'default' },
    {
      $set: {
        'candidateProfile.headline': profile.education || INITIAL_CANDIDATE_PROFILE.education,
        'candidateProfile.skills': profile.skills,
        'candidateProfile.targetRoles': profile.preferredRoles,
      },
    }
  ).catch(() => {});

  const jobsRecalculated = await recalculateAllJobMatches(profile);
  return { profile, jobsRecalculated };
}

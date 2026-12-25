import { getOrCreateCandidateProfile, updateCandidateProfile } from './candidate.service.js';

export async function getProfile(req, res, next) {
  try {
    const profile = await getOrCreateCandidateProfile();
    res.json({ ok: true, profile });
  } catch (error) {
    next(error);
  }
}

export async function saveProfile(req, res, next) {
  try {
    const { profile, jobsRecalculated } = await updateCandidateProfile(req.body || {});
    res.json({ ok: true, profile, jobsRecalculated });
  } catch (error) {
    next(error);
  }
}

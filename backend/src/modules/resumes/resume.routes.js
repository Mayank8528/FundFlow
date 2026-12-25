import { Router } from 'express';
import { Resume } from './resume.model.js';
import { Job } from '../hiring/hiring.model.js';
import { analyzeResumesForJob } from './resume.analyzer.js';
import { optionalApiAuth } from '../../middleware/authGuard.js';
import { requireDb, validateObjectId } from '../../middleware/validate.js';

const router = Router();

router.get('/', optionalApiAuth, requireDb, async (_req, res, next) => {
  try {
    const items = await Resume.find({}).sort({ isDefault: -1, updatedAt: -1 });
    res.json({ ok: true, items });
  } catch (err) {
    next(err);
  }
});

router.post('/', optionalApiAuth, requireDb, async (req, res, next) => {
  try {
    const { name, versionTag = 'v1', targetRoles = [], summary = '', skills = [], projects = [], experienceText = '', rawText = '', isDefault = false } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ ok: false, error: 'Resume name is required.' });
    }
    if (isDefault) await Resume.updateMany({}, { $set: { isDefault: false } });
    const resume = await Resume.create({
      name: String(name).trim(),
      versionTag: String(versionTag).trim(),
      targetRoles: Array.isArray(targetRoles) ? targetRoles : [],
      summary,
      skills: Array.isArray(skills) ? skills : [],
      projects: Array.isArray(projects) ? projects : [],
      experienceText,
      rawText,
      isDefault: Boolean(isDefault),
    });
    res.status(201).json({ ok: true, resume });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', optionalApiAuth, requireDb, validateObjectId('id'), async (req, res, next) => {
  try {
    if (req.body?.isDefault) await Resume.updateMany({}, { $set: { isDefault: false } });
    const resume = await Resume.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
    if (!resume) return res.status(404).json({ ok: false, error: 'Resume not found' });
    res.json({ ok: true, resume });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', optionalApiAuth, requireDb, validateObjectId('id'), async (req, res, next) => {
  try {
    const deleted = await Resume.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ ok: false, error: 'Resume not found' });
    res.json({ ok: true, deletedId: req.params.id });
  } catch (err) {
    next(err);
  }
});

router.post('/analyze/:jobId', optionalApiAuth, requireDb, validateObjectId('jobId'), async (req, res, next) => {
  try {
    const [resumes, job] = await Promise.all([Resume.find({}), Job.findById(req.params.jobId)]);
    if (!job) return res.status(404).json({ ok: false, error: 'Job not found' });
    const analysis = await analyzeResumesForJob(resumes, job);
    await Resume.updateOne({ _id: analysis.recommendedResumeId }, { $set: { lastAnalyzedAt: new Date() } });
    res.json({ ok: true, analysis });
  } catch (err) {
    next(err);
  }
});

export default router;

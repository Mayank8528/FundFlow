import { Router } from 'express';
import multer from 'multer';
import { Resume } from './resume.model.js';
import { Job } from '../hiring/hiring.model.js';
import { Application } from '../crm/crm.model.js';
import { CandidateProfile } from '../candidate/candidate.model.js';
import { analyzeResumesForJob } from './resume.analyzer.js';
import {
  MAX_RESUME_SIZE_BYTES,
  computeFileHash,
  flattenParsedSkills,
  parseResumeBuffer,
  validateParsedResumeData,
  validateResumeFile,
} from './resume.parser.js';
import { optionalApiAuth } from '../../middleware/authGuard.js';
import { requireDb, validateObjectId } from '../../middleware/validate.js';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_RESUME_SIZE_BYTES, files: 1 },
});

function handleSingleUpload(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      return res.status(400).json({
        ok: false,
        error: err.code === 'LIMIT_FILE_SIZE' ? 'Resume file exceeds the 5 MB limit.' : err.message,
      });
    }
    if (err) {
      return res.status(400).json({ ok: false, error: err.message });
    }
    next();
  });
}

router.get('/', optionalApiAuth, requireDb, async (_req, res, next) => {
  try {
    const items = await Resume.find({}).sort({ isDefault: -1, updatedAt: -1 });
    res.json({ ok: true, items });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', optionalApiAuth, requireDb, validateObjectId('id'), async (req, res, next) => {
  try {
    const resume = await Resume.findById(req.params.id);
    if (!resume) return res.status(404).json({ ok: false, error: 'Resume not found' });
    res.json({ ok: true, resume });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/download', optionalApiAuth, requireDb, validateObjectId('id'), async (req, res, next) => {
  try {
    const resume = await Resume.findById(req.params.id).select('+fileData fileMeta name');
    if (!resume) return res.status(404).json({ ok: false, error: 'Resume not found' });
    if (!resume.fileData || resume.fileData.length === 0) {
      return res.status(404).json({ ok: false, error: 'No original file attached to this resume version.' });
    }

    const safeName = String(resume.fileMeta?.originalName || `${resume.name}.pdf`).replace(/[^A-Za-z0-9._\- ]/g, '_');
    res.setHeader('Content-Type', resume.fileMeta?.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(resume.fileData);
  } catch (err) {
    next(err);
  }
});

/**
 * Uploads a PDF or DOCX resume, detects duplicates via SHA-256, runs hybrid deterministic+Gemini
 * parsing, saves privately in MongoDB as `parsed_pending_review` (NEVER treated as verified
 * candidate info until explicitly reviewed & confirmed by the user!).
 */
router.post('/upload', optionalApiAuth, requireDb, handleSingleUpload, async (req, res, next) => {
  try {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ ok: false, error: 'Please select a PDF or DOCX file.' });
    }

    const check = validateResumeFile({
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      buffer: file.buffer,
    });
    if (!check.valid) {
      return res.status(400).json({ ok: false, error: check.error });
    }

    const fileHash = computeFileHash(file.buffer);
    const duplicate = await Resume.findOne({ 'fileMeta.fileHash': fileHash }).select('name versionTag uploadedAt');
    if (duplicate && String(req.body?.allowDuplicate || 'false') !== 'true') {
      return res.status(409).json({
        ok: false,
        code: 'DUPLICATE_RESUME',
        error: `This exact file was already uploaded as "${duplicate.name}" (${duplicate.versionTag}).`,
        existingId: duplicate._id,
      });
    }

    let parsed;
    try {
      parsed = await parseResumeBuffer({ buffer: file.buffer, kind: check.kind });
    } catch (parseErr) {
      return res.status(422).json({
        ok: false,
        error: `Could not read this ${check.kind.toUpperCase()} file (it may be corrupted or password-protected): ${parseErr.message}`,
      });
    }

    const titleFromInput = String(req.body?.name || '').trim();
    const fallbackName = file.originalname.replace(/\.(pdf|docx)$/i, '').replace(/[_-]+/g, ' ').trim();
    const name = (titleFromInput || fallbackName || 'Uploaded Resume').slice(0, 120);
    const versionTag = String(req.body?.versionTag || 'v1').trim().slice(0, 40);
    const targetRoles = String(req.body?.targetRoles || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const flatSkills = flattenParsedSkills(parsed.parsedData);
    const projSummaries = (parsed.parsedData.projects || [])
      .map((p) => (p.name ? `${p.name}: ${p.description || ''}`.trim() : p.description))
      .filter(Boolean);
    const expText = (parsed.parsedData.experience || [])
      .map((e) => `${e.role || ''} at ${e.company || ''} (${e.duration || ''})`.trim())
      .join('\n');

    const resume = await Resume.create({
      name,
      versionTag,
      targetRoles,
      summary: parsed.parsedData.personal?.fullName
        ? `Parsed resume for ${parsed.parsedData.personal.fullName} — awaiting review`
        : 'Uploaded resume — awaiting review',
      skills: flatSkills,
      projects: projSummaries,
      experienceText: expText,
      rawText: parsed.rawText,
      fileMeta: {
        originalName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        fileHash,
      },
      fileData: file.buffer,
      parseStatus: parsed.parseStatus,
      parseMethod: parsed.parseMethod,
      parseWarning: parsed.parseWarning,
      parsedData: parsed.parsedData,
      uploadedAt: new Date(),
      reviewedAt: null,
      isDefault: false,
    });

    // Exclude fileData from response
    const safeResume = await Resume.findById(resume._id);
    res.status(201).json({
      ok: true,
      resume: safeResume,
      requiresReview: true,
      warning: parsed.parseWarning,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Confirms user-reviewed parsed resume fields, marks `parseStatus: 'verified'`,
 * and optionally syncs genuine verified skills to CandidateProfile.
 */
router.post('/:id/confirm', optionalApiAuth, requireDb, validateObjectId('id'), async (req, res, next) => {
  try {
    const resume = await Resume.findById(req.params.id);
    if (!resume) return res.status(404).json({ ok: false, error: 'Resume not found' });

    const { name, versionTag, targetRoles, summary, parsedData, isDefault, syncToProfile = false } = req.body || {};

    if (typeof name === 'string' && name.trim()) resume.name = name.trim().slice(0, 120);
    if (typeof versionTag === 'string' && versionTag.trim()) resume.versionTag = versionTag.trim().slice(0, 40);
    if (Array.isArray(targetRoles)) {
      resume.targetRoles = targetRoles.map((r) => String(r).trim()).filter(Boolean);
    }
    if (typeof summary === 'string') resume.summary = summary.trim().slice(0, 1000);

    if (parsedData && typeof parsedData === 'object') {
      resume.parsedData = validateParsedResumeData(parsedData);
      resume.skills = flattenParsedSkills(resume.parsedData);
      resume.projects = (resume.parsedData.projects || [])
        .map((p) => (p.name ? `${p.name}${p.description ? `: ${p.description}` : ''}` : p.description))
        .filter(Boolean);
      resume.experienceText = (resume.parsedData.experience || [])
        .map((e) => `${e.role || ''} at ${e.company || ''} (${e.duration || ''})`.trim())
        .join('\n');
    }

    resume.parseStatus = 'verified';
    resume.parseWarning = null;
    resume.reviewedAt = new Date();

    if (isDefault) {
      await Resume.updateMany({ _id: { $ne: resume._id } }, { $set: { isDefault: false } });
      resume.isDefault = true;
    }

    await resume.save();

    // Optional explicit sync of reviewed skills into CandidateProfile (never overwrites non-empty fields blindly)
    let profileUpdated = false;
    if (syncToProfile && resume.skills.length > 0) {
      const profile = await CandidateProfile.findOne({ key: 'default' });
      if (profile) {
        const merged = new Map();
        for (const s of [...(profile.skills || []), ...resume.skills]) {
          const clean = String(s || '').trim();
          if (clean && !merged.has(clean.toLowerCase())) merged.set(clean.toLowerCase(), clean);
        }
        profile.skills = [...merged.values()];
        await profile.save();
        profileUpdated = true;
      }
    }

    res.json({ ok: true, resume, profileUpdated });
  } catch (err) {
    next(err);
  }
});

/**
 * Compares 2 resume versions side by side (shared vs unique skills, projects, target roles).
 */
router.post('/compare', optionalApiAuth, requireDb, async (req, res, next) => {
  try {
    const ids = Array.isArray(req.body?.resumeIds) ? req.body.resumeIds : [];
    if (ids.length !== 2) {
      return res.status(400).json({ ok: false, error: 'Select exactly two resume versions to compare.' });
    }
    const [a, b] = await Promise.all([Resume.findById(ids[0]), Resume.findById(ids[1])]);
    if (!a || !b) {
      return res.status(404).json({ ok: false, error: 'One or both resume versions were not found.' });
    }

    const setA = new Set((a.skills || []).map((s) => s.toLowerCase()));
    const setB = new Set((b.skills || []).map((s) => s.toLowerCase()));
    const sharedSkills = (a.skills || []).filter((s) => setB.has(s.toLowerCase()));
    const uniqueToA = (a.skills || []).filter((s) => !setB.has(s.toLowerCase()));
    const uniqueToB = (b.skills || []).filter((s) => !setA.has(s.toLowerCase()));

    res.json({
      ok: true,
      comparison: {
        left: { id: a._id, name: a.name, versionTag: a.versionTag, targetRoles: a.targetRoles, projectCount: (a.projects || []).length, parseStatus: a.parseStatus },
        right: { id: b._id, name: b.name, versionTag: b.versionTag, targetRoles: b.targetRoles, projectCount: (b.projects || []).length, parseStatus: b.parseStatus },
        sharedSkills,
        uniqueToA,
        uniqueToB,
      },
    });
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
      parseStatus: 'manual',
      isDefault: Boolean(isDefault),
    });
    res.status(201).json({ ok: true, resume });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', optionalApiAuth, requireDb, validateObjectId('id'), async (req, res, next) => {
  try {
    const allowed = ['name', 'versionTag', 'targetRoles', 'summary', 'skills', 'projects', 'experienceText', 'isDefault'];
    const updates = {};
    for (const key of allowed) {
      if (req.body?.[key] !== undefined) updates[key] = req.body[key];
    }
    if (updates.isDefault) {
      await Resume.updateMany({ _id: { $ne: req.params.id } }, { $set: { isDefault: false } });
    }
    const resume = await Resume.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true });
    if (!resume) return res.status(404).json({ ok: false, error: 'Resume not found' });
    res.json({ ok: true, resume });
  } catch (err) {
    next(err);
  }
});

/**
 * Deletes a resume version safely — unlinks any CRM Application references
 * WITHOUT deleting applications or outreach history.
 */
router.delete('/:id', optionalApiAuth, requireDb, validateObjectId('id'), async (req, res, next) => {
  try {
    const deleted = await Resume.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ ok: false, error: 'Resume not found' });

    await Application.updateMany({ resumeId: deleted._id }, { $set: { resumeId: null } });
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

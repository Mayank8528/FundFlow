import mongoose from 'mongoose';

const parsedPersonalSchema = new mongoose.Schema(
  {
    fullName: { type: String, default: null },
    email: { type: String, default: null },
    phone: { type: String, default: null },
    location: { type: String, default: null },
    linkedIn: { type: String, default: null },
    github: { type: String, default: null },
    portfolio: { type: String, default: null },
  },
  { _id: false }
);

const parsedEducationSchema = new mongoose.Schema(
  {
    institution: { type: String, default: null },
    degree: { type: String, default: null },
    branch: { type: String, default: null },
    graduationYear: { type: String, default: null },
    cgpaOrPercentage: { type: String, default: null },
  },
  { _id: false }
);

const parsedTechnicalSkillsSchema = new mongoose.Schema(
  {
    languages: { type: [String], default: [] },
    frameworks: { type: [String], default: [] },
    databases: { type: [String], default: [] },
    developerTools: { type: [String], default: [] },
    cloud: { type: [String], default: [] },
    other: { type: [String], default: [] },
  },
  { _id: false }
);

const parsedExperienceSchema = new mongoose.Schema(
  {
    company: { type: String, default: null },
    role: { type: String, default: null },
    duration: { type: String, default: null },
    responsibilities: { type: [String], default: [] },
    achievements: { type: [String], default: [] },
  },
  { _id: false }
);

const parsedProjectSchema = new mongoose.Schema(
  {
    name: { type: String, default: null },
    description: { type: String, default: null },
    technologies: { type: [String], default: [] },
    contributions: { type: [String], default: [] },
    results: { type: [String], default: [] },
  },
  { _id: false }
);

const parsedAdditionalSchema = new mongoose.Schema(
  {
    certifications: { type: [String], default: [] },
    achievements: { type: [String], default: [] },
    hackathons: { type: [String], default: [] },
    leadership: { type: [String], default: [] },
  },
  { _id: false }
);

const parsedDataSchema = new mongoose.Schema(
  {
    personal: { type: parsedPersonalSchema, default: () => ({}) },
    education: { type: [parsedEducationSchema], default: [] },
    technicalSkills: { type: parsedTechnicalSkillsSchema, default: () => ({}) },
    experience: { type: [parsedExperienceSchema], default: [] },
    projects: { type: [parsedProjectSchema], default: [] },
    additional: { type: parsedAdditionalSchema, default: () => ({}) },
  },
  { _id: false }
);

const fileMetaSchema = new mongoose.Schema(
  {
    originalName: { type: String, default: null },
    mimeType: { type: String, default: null },
    sizeBytes: { type: Number, default: 0 },
    fileHash: { type: String, default: null, index: true },
  },
  { _id: false }
);

const resumeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    versionTag: {
      type: String,
      default: 'v1',
      trim: true,
    },
    targetRoles: {
      type: [String],
      default: [],
    },
    summary: {
      type: String,
      default: '',
      trim: true,
    },
    skills: {
      type: [String],
      default: [],
    },
    projects: {
      type: [String],
      default: [],
    },
    experienceText: {
      type: String,
      default: '',
    },
    rawText: {
      type: String,
      default: '',
    },
    // Private uploaded binary stored in MongoDB (never exposed in public folders or list JSON)
    fileMeta: {
      type: fileMetaSchema,
      default: () => ({}),
    },
    fileData: {
      type: Buffer,
      default: null,
      select: false,
    },
    parseStatus: {
      type: String,
      enum: ['manual', 'parsed_pending_review', 'verified', 'scanned_pdf', 'failed'],
      default: 'manual',
      index: true,
    },
    parseMethod: {
      type: String,
      enum: ['gemini', 'heuristic', 'manual'],
      default: 'manual',
    },
    parseWarning: {
      type: String,
      default: null,
    },
    parsedData: {
      type: parsedDataSchema,
      default: () => ({}),
    },
    uploadedAt: {
      type: Date,
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    lastAnalyzedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const Resume = mongoose.model('Resume', resumeSchema);

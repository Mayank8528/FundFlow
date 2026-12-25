import mongoose from 'mongoose';

const matchBreakdownSchema = new mongoose.Schema(
  {
    requiredSkills: { score: { type: Number, default: 0 }, max: { type: Number, default: 40 } },
    preferredSkills: { score: { type: Number, default: 0 }, max: { type: Number, default: 15 } },
    roleRelevance: { score: { type: Number, default: 0 }, max: { type: Number, default: 20 } },
    experienceCompatibility: { score: { type: Number, default: 0 }, max: { type: Number, default: 15 } },
    locationWorkMode: { score: { type: Number, default: 0 }, max: { type: Number, default: 10 } },
  },
  { _id: false }
);

const matchDetailsSchema = new mongoose.Schema(
  {
    matchingSkills: { type: [String], default: [] },
    missingRequiredSkills: { type: [String], default: [] },
    missingPreferredSkills: { type: [String], default: [] },
    eligibilityConcerns: { type: [String], default: [] },
    explanation: { type: String, default: '' },
    breakdown: { type: matchBreakdownSchema, default: () => ({}) },
  },
  { _id: false }
);

const opportunityBreakdownSchema = new mongoose.Schema(
  {
    jobMatch: { score: { type: Number, default: 0 }, weight: { type: Number, default: 50 } },
    jobFreshness: { score: { type: Number, default: 0 }, weight: { type: Number, default: 20 } },
    fundingRecency: { score: { type: Number, default: 0 }, weight: { type: Number, default: 15 } },
    sourceReliability: { score: { type: Number, default: 0 }, weight: { type: Number, default: 15 } },
  },
  { _id: false }
);

const jobSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Startup',
      required: true,
      index: true,
    },
    companyName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    normalizedJobKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    jobTitle: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    jobDescription: {
      type: String,
      default: '',
      trim: true,
    },
    jobType: {
      type: String,
      enum: ['Internship', 'Full-time', 'Contract', 'Unknown'],
      default: 'Unknown',
      index: true,
    },
    roleCategory: {
      type: String,
      enum: [
        'backend',
        'fullstack',
        'sde_swe',
        'java_backend',
        'nodejs_backend',
        'aiml',
        'internship_swe',
        'other_engineering',
        'support',
        'sales_marketing',
        'operations',
        'non_technical',
      ],
      default: 'other_engineering',
      index: true,
    },
    isRoleEligible: {
      type: Boolean,
      default: true,
      index: true,
    },
    isActualVacancy: {
      type: Boolean,
      default: true,
    },
    experienceRequired: {
      type: String,
      default: null,
      trim: true,
    },
    requiredSkills: {
      type: [String],
      default: [],
    },
    preferredSkills: {
      type: [String],
      default: [],
    },
    location: {
      type: String,
      default: null,
      trim: true,
      index: true,
    },
    workMode: {
      type: String,
      enum: ['Remote', 'Hybrid', 'On-site', 'Unknown'],
      default: 'Unknown',
      index: true,
    },
    applicationUrl: {
      type: String,
      default: null,
      trim: true,
    },
    sourceUrl: {
      type: String,
      required: true,
      trim: true,
    },
    sourceType: {
      type: String,
      default: 'public_feed',
    },
    sourceReliability: {
      type: Number,
      default: 70,
      min: 0,
      max: 100,
    },
    publishedDate: {
      type: Date,
      default: null,
    },
    discoveredAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: ['Verified', 'Unverified', 'Expired'],
      default: 'Unverified',
      index: true,
    },
    status: {
      type: String,
      enum: ['Open', 'Applied', 'Saved', 'Ignored', 'Expired'],
      default: 'Open',
      index: true,
    },
    relevanceScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    matchScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
      index: true,
    },
    matchDetails: {
      type: matchDetailsSchema,
      default: () => ({}),
    },
    opportunityScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
      index: true,
    },
    opportunityBreakdown: {
      type: opportunityBreakdownSchema,
      default: () => ({}),
    },
    fundingStageSnapshot: {
      type: String,
      default: 'Undisclosed',
    },
    fundingAmountSnapshot: {
      type: String,
      default: null,
    },
    fundingDateSnapshot: {
      type: Date,
      default: null,
    },
    extractionMethod: {
      type: String,
      enum: ['gemini', 'heuristic', 'ats_api'],
      default: 'heuristic',
    },
    lastVerifiedAt: {
      type: Date,
      default: null,
    },
    consecutiveMissingScans: {
      type: Number,
      default: 0,
    },
    isDemo: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

jobSchema.index({ companyId: 1, status: 1, verificationStatus: 1 });
jobSchema.index({ matchScore: -1, opportunityScore: -1, discoveredAt: -1 });
jobSchema.index({ companyName: 'text', jobTitle: 'text', jobDescription: 'text', requiredSkills: 'text' });

const hiringScanSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Startup',
      default: null,
      index: true,
    },
    companyName: {
      type: String,
      default: null,
    },
    trigger: {
      type: String,
      enum: ['scheduled', 'manual', 'startup'],
      default: 'scheduled',
    },
    source: {
      type: String,
      default: 'all',
    },
    scanStartedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    scanCompletedAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['running', 'completed', 'completed_empty', 'partial', 'failed'],
      default: 'running',
      index: true,
    },
    companiesScanned: {
      type: Number,
      default: 0,
    },
    companiesSkipped: {
      type: Number,
      default: 0,
    },
    companiesWithVerifiedCareers: {
      type: Number,
      default: 0,
    },
    sourcesAttempted: {
      type: Number,
      default: 0,
    },
    sourcesFailed: {
      type: Number,
      default: 0,
    },
    jobsDiscovered: {
      type: Number,
      default: 0,
    },
    relevantJobs: {
      type: Number,
      default: 0,
    },
    irrelevantJobsExcluded: {
      type: Number,
      default: 0,
    },
    duplicatesIgnored: {
      type: Number,
      default: 0,
    },
    jobsVerified: {
      type: Number,
      default: 0,
    },
    jobsExpired: {
      type: Number,
      default: 0,
    },
    geminiFailures: {
      type: Number,
      default: 0,
    },
    errorCount: {
      type: Number,
      default: 0,
    },
    errorMessage: {
      type: String,
      default: null,
    },
    errorLogs: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

const jobNotificationSchema = new mongoose.Schema(
  {
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      default: null,
      index: true,
    },
    recipient: {
      type: String,
      required: true,
      trim: true,
    },
    notificationType: {
      type: String,
      enum: ['new_verified', 'high_match', 'became_verified', 'saved_startup_job', 'expired', 'digest'],
      required: true,
      index: true,
    },
    dedupeKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    subject: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'sent', 'failed'],
      default: 'pending',
      index: true,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    lastError: {
      type: String,
      default: null,
    },
    sentAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const Job = mongoose.model('Job', jobSchema);
export const HiringScan = mongoose.model('HiringScan', hiringScanSchema);
export const JobNotification = mongoose.model('JobNotification', jobNotificationSchema);

import mongoose from 'mongoose';

const startupSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    normalizedName: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    website: {
      type: String,
      default: null,
      trim: true,
    },
    linkedIn: {
      type: String,
      default: null,
      trim: true,
    },
    logoUrl: {
      type: String,
      default: null,
      trim: true,
    },
    founders: {
      type: [String],
      default: [],
    },
    location: {
      type: String,
      default: null,
      trim: true,
      index: true,
    },
    country: {
      type: String,
      default: null,
      trim: true,
      index: true,
    },
    isIndia: {
      type: Boolean,
      default: false,
      index: true,
    },
    industries: {
      type: [String],
      default: [],
      index: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    isTechnologyStartup: {
      type: Boolean,
      default: true,
      index: true,
    },
    saved: {
      type: Boolean,
      default: false,
      index: true,
    },
    savedAt: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      default: '',
    },
    firstDiscoveredAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    latestDiscoveredAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    totalRounds: {
      type: Number,
      default: 0,
    },
    latestFundingStage: {
      type: String,
      default: 'Undisclosed',
    },
    latestFundingAmount: {
      type: String,
      default: null,
    },
    latestPriorityScore: {
      type: Number,
      default: 0,
      index: true,
    },
    isDemo: {
      type: Boolean,
      default: false,
      index: true,
    },
    // --- V2 Hiring Intelligence (additive, backward-compatible) ---
    careersUrl: {
      type: String,
      default: null,
      trim: true,
    },
    websiteSource: {
      type: String,
      enum: ['manual', 'article', 'discovered', 'unknown'],
      default: 'unknown',
    },
    careersUrlSource: {
      type: String,
      enum: ['manual', 'ats_probe', 'article', 'discovered', 'unknown'],
      default: 'unknown',
    },
    careersVerificationStatus: {
      type: String,
      enum: ['verified', 'unverified', 'needs_review', 'failed', 'manual'],
      default: 'needs_review',
    },
    careersAtsProvider: {
      type: String,
      enum: ['greenhouse', 'lever', 'ashby', 'custom', 'none'],
      default: 'none',
    },
    careersDiscoveryNote: {
      type: String,
      default: null,
    },
    lastCareersDiscoveryAt: {
      type: Date,
      default: null,
    },
    hiringStatus: {
      type: String,
      enum: [
        'Actively Hiring',
        'Hiring Signal Found',
        'No Current Opening Found',
        'Hiring Status Unknown',
      ],
      default: 'Hiring Status Unknown',
      index: true,
    },
    lastHiringScanAt: {
      type: Date,
      default: null,
      index: true,
    },
    lastSuccessfulHiringScanAt: {
      type: Date,
      default: null,
    },
    lastHiringScanStatus: {
      type: String,
      enum: ['success', 'partial', 'failed', 'never'],
      default: 'never',
    },
    lastHiringActivityAt: {
      type: Date,
      default: null,
    },
    openingsCount: {
      type: Number,
      default: 0,
    },
    hiringTimeline: {
      type: [
        {
          eventType: {
            type: String,
            enum: ['job_discovered', 'job_verified', 'job_updated', 'job_expired', 'signal_found', 'scan_completed'],
            required: true,
          },
          summary: { type: String, required: true },
          jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', default: null },
          sourceUrl: { type: String, default: null },
          occurredAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

startupSchema.index({ name: 'text', description: 'text', industries: 'text' });

export const Startup = mongoose.model('Startup', startupSchema);

import mongoose from 'mongoose';
import { FUNDING_STAGES, PRIORITY_BANDS } from '../config/constants.js';

const attachedSourceSchema = new mongoose.Schema(
  {
    articleId: { type: mongoose.Schema.Types.ObjectId, ref: 'NewsArticle', default: null },
    sourceName: { type: String, required: true },
    sourceUrl: { type: String, required: true },
    normalizedUrl: { type: String, required: true },
    articleTitle: { type: String, default: '' },
    articlePublicationDate: { type: Date, default: null },
    detectedAt: { type: Date, default: Date.now },
    reliabilityScore: { type: Number, default: 60 },
  },
  { _id: false }
);

const scoreBreakdownSchema = new mongoose.Schema(
  {
    recency: { score: { type: Number, default: 0 }, max: { type: Number, default: 25 }, reason: { type: String, default: '' } },
    stage: { score: { type: Number, default: 0 }, max: { type: Number, default: 20 }, reason: { type: String, default: '' } },
    techRelevance: { score: { type: Number, default: 0 }, max: { type: Number, default: 20 }, reason: { type: String, default: '' } },
    hiringSignals: { score: { type: Number, default: 0 }, max: { type: Number, default: 15 }, reason: { type: String, default: '' } },
    geography: { score: { type: Number, default: 0 }, max: { type: Number, default: 10 }, reason: { type: String, default: '' } },
    sourceReliability: { score: { type: Number, default: 0 }, max: { type: Number, default: 10 }, reason: { type: String, default: '' } },
  },
  { _id: false }
);

const outreachSummarySchema = new mongoose.Schema(
  {
    whyApproach: { type: String, default: '' },
    productSummary: { type: String, default: '' },
    expansionSignal: { type: String, default: '' },
    founderApproachTip: { type: String, default: '' },
    skillMatch: { type: [String], default: [] },
    linkedInConnectionDraft: { type: String, default: '' },
  },
  { _id: false }
);

const fundingEventSchema = new mongoose.Schema(
  {
    startup: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Startup',
      required: true,
      index: true,
    },
    startupName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    normalizedStartupName: {
      type: String,
      required: true,
      index: true,
    },
    eventKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    fundingAmount: {
      type: String,
      default: null,
      trim: true,
    },
    fundingCurrency: {
      type: String,
      default: null,
      trim: true,
    },
    fundingAmountUsd: {
      type: Number,
      default: null,
      index: true,
    },
    fundingStage: {
      type: String,
      enum: FUNDING_STAGES,
      default: 'Undisclosed',
      index: true,
    },
    investors: {
      type: [String],
      default: [],
    },
    location: {
      type: String,
      default: null,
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
    },
    companyWebsite: {
      type: String,
      default: null,
    },
    companyLinkedIn: {
      type: String,
      default: null,
    },
    founders: {
      type: [String],
      default: [],
    },
    announcementDate: {
      type: Date,
      default: null,
      index: true,
    },
    articlePublicationDate: {
      type: Date,
      default: null,
      index: true,
    },
    detectedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    hiringSignals: {
      type: [String],
      default: [],
    },
    hasVerifiedHiringSignal: {
      type: Boolean,
      default: false,
      index: true,
    },
    primarySourceUrl: {
      type: String,
      required: true,
    },
    primarySourceName: {
      type: String,
      required: true,
      index: true,
    },
    sources: {
      type: [attachedSourceSchema],
      default: [],
    },
    confidenceScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 50,
    },
    extractionMethod: {
      type: String,
      enum: ['gemini', 'heuristic', 'demo'],
      default: 'gemini',
    },
    priorityScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
      index: true,
    },
    priorityBand: {
      type: String,
      enum: Object.values(PRIORITY_BANDS),
      default: PRIORITY_BANDS.LOW,
      index: true,
    },
    scoreBreakdown: {
      type: scoreBreakdownSchema,
      default: () => ({}),
    },
    opportunitySummary: {
      type: String,
      default: '',
    },
    outreach: {
      type: outreachSummarySchema,
      default: () => ({}),
    },
    notificationSent: {
      type: Boolean,
      default: false,
      index: true,
    },
    notificationSentAt: {
      type: Date,
      default: null,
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

fundingEventSchema.index({ normalizedStartupName: 1, fundingStage: 1, announcementDate: -1 });
fundingEventSchema.index({ isDemo: 1, detectedAt: -1 });
fundingEventSchema.index({ isDemo: 1, priorityScore: -1 });

export const FundingEvent = mongoose.model('FundingEvent', fundingEventSchema);

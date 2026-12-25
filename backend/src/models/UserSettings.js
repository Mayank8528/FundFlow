import mongoose from 'mongoose';
import {
  DEFAULT_CANDIDATE_PROFILE,
  DEFAULT_SCORING_WEIGHTS,
  FUNDING_STAGES,
  TECH_INDUSTRIES,
} from '../config/constants.js';

const userSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      unique: true,
      default: 'default',
    },
    notifications: {
      enabled: { type: Boolean, default: true },
      immediateAlerts: { type: Boolean, default: true },
      dailyDigest: { type: Boolean, default: false },
      indiaOnly: { type: Boolean, default: false },
      includeGlobal: { type: Boolean, default: true },
      aiAndSaasOnly: { type: Boolean, default: false },
      seedAndSeriesAOnly: { type: Boolean, default: false },
      minPriorityScore: { type: Number, default: 60, min: 0, max: 100 },
      minFundingAmountUsd: { type: Number, default: 0, min: 0 },
      recipientEmail: { type: String, default: '' },
    },
    filters: {
      enabledIndustries: { type: [String], default: TECH_INDUSTRIES },
      enabledStages: { type: [String], default: FUNDING_STAGES },
      preferIndia: { type: Boolean, default: true },
      includeGlobal: { type: Boolean, default: true },
    },
    scoringWeights: {
      recency: { type: Number, default: DEFAULT_SCORING_WEIGHTS.recency, min: 0, max: 100 },
      stage: { type: Number, default: DEFAULT_SCORING_WEIGHTS.stage, min: 0, max: 100 },
      techRelevance: { type: Number, default: DEFAULT_SCORING_WEIGHTS.techRelevance, min: 0, max: 100 },
      hiringSignals: { type: Number, default: DEFAULT_SCORING_WEIGHTS.hiringSignals, min: 0, max: 100 },
      geography: { type: Number, default: DEFAULT_SCORING_WEIGHTS.geography, min: 0, max: 100 },
      sourceReliability: { type: Number, default: DEFAULT_SCORING_WEIGHTS.sourceReliability, min: 0, max: 100 },
    },
    candidateProfile: {
      headline: { type: String, default: DEFAULT_CANDIDATE_PROFILE.headline },
      focusAreas: { type: [String], default: DEFAULT_CANDIDATE_PROFILE.focusAreas },
      skills: { type: [String], default: DEFAULT_CANDIDATE_PROFILE.skills },
      experienceSummary: { type: String, default: DEFAULT_CANDIDATE_PROFILE.experienceSummary },
      targetRoles: { type: [String], default: DEFAULT_CANDIDATE_PROFILE.targetRoles },
    },
    scheduler: {
      enabled: { type: Boolean, default: true },
      intervalMinutes: { type: Number, default: 5, min: 1, max: 1440 },
    },
    lastDailyDigestSentAt: {
      type: Date,
      default: null,
    },
    // --- V2 Hiring Intelligence Preferences (additive) ---
    hiringNotifications: {
      enabled: { type: Boolean, default: true },
      immediateAlerts: { type: Boolean, default: true },
      dailyDigest: { type: Boolean, default: false },
      minMatchScore: { type: Number, default: 65, min: 0, max: 100 },
      preferredRoles: {
        type: [String],
        default: [
          'Software Development Engineer',
          'Backend Developer',
          'Full Stack Developer',
          'Software Engineer',
          'Node.js Developer',
          'Java Developer',
          'Graduate Engineer Trainee',
          'Software Engineering Intern',
          'Backend Intern',
          'Full Stack Intern',
          'AI/ML Engineer',
          'AI/ML Intern',
        ],
      },
      jobTypes: { type: [String], default: ['Internship', 'Full-time'] },
      locationPreference: { type: String, default: '' },
      alertOnVerified: { type: Boolean, default: true },
      alertOnSavedStartup: { type: Boolean, default: true },
      alertOnExpired: { type: Boolean, default: true },
      includeUnverifiedSignals: { type: Boolean, default: false },
    },
    hiringScheduler: {
      enabled: { type: Boolean, default: true },
      intervalMinutes: { type: Number, default: 30, min: 5, max: 1440 },
    },
    lastHiringDigestSentAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const UserSettings = mongoose.model('UserSettings', userSettingsSchema);

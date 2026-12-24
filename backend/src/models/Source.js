import mongoose from 'mongoose';

const sourceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      unique: true,
    },
    url: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: ['India', 'Global', 'Google News', 'VC', 'API'],
      default: 'Global',
      index: true,
    },
    provider: {
      type: String,
      enum: ['rss', 'google_news', 'gdelt', 'newsapi'],
      default: 'rss',
    },
    sourceType: {
      type: String,
      enum: ['RSS', 'API'],
      default: 'RSS',
    },
    query: {
      type: String,
      default: null,
    },
    region: {
      type: String,
      enum: ['India', 'Global'],
      default: 'Global',
    },
    active: {
      type: Boolean,
      default: true,
      index: true,
    },
    requiresAuth: {
      type: Boolean,
      default: false,
    },
    authEnvVar: {
      type: String,
      default: null,
    },
    scanFrequencyMinutes: {
      type: Number,
      default: 5,
      min: 1,
    },
    reliabilityScore: {
      type: Number,
      default: 75,
      min: 0,
      max: 100,
    },
    lastSuccessfulScan: {
      type: Date,
      default: null,
    },
    lastAttemptedScan: {
      type: Date,
      default: null,
    },
    lastError: {
      type: String,
      default: null,
    },
    consecutiveFailures: {
      type: Number,
      default: 0,
    },
    totalArticlesFetched: {
      type: Number,
      default: 0,
    },
    notes: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

export const Source = mongoose.model('Source', sourceSchema);

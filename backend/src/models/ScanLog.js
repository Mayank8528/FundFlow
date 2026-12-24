import mongoose from 'mongoose';

const sourceSummarySchema = new mongoose.Schema(
  {
    sourceName: { type: String, required: true },
    provider: { type: String, default: 'rss' },
    status: { type: String, enum: ['ok', 'failed', 'skipped'], default: 'ok' },
    articlesFetched: { type: Number, default: 0 },
    durationMs: { type: Number, default: 0 },
    error: { type: String, default: null },
  },
  { _id: false }
);

const scanLogSchema = new mongoose.Schema(
  {
    trigger: {
      type: String,
      enum: ['scheduled', 'manual', 'startup'],
      default: 'scheduled',
      index: true,
    },
    status: {
      type: String,
      enum: ['running', 'completed', 'partial', 'failed'],
      default: 'running',
      index: true,
    },
    startedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    finishedAt: {
      type: Date,
      default: null,
    },
    durationMs: {
      type: Number,
      default: 0,
    },
    activeSources: {
      type: Number,
      default: 0,
    },
    succeededSources: {
      type: Number,
      default: 0,
    },
    failedSources: {
      type: Number,
      default: 0,
    },
    articlesFetched: {
      type: Number,
      default: 0,
    },
    articlesNew: {
      type: Number,
      default: 0,
    },
    articlesRelevant: {
      type: Number,
      default: 0,
    },
    articlesProcessedByAi: {
      type: Number,
      default: 0,
    },
    articlesProcessedByFallback: {
      type: Number,
      default: 0,
    },
    eventsCreated: {
      type: Number,
      default: 0,
    },
    eventsMergedDuplicate: {
      type: Number,
      default: 0,
    },
    notificationsQueued: {
      type: Number,
      default: 0,
    },
    notificationsSent: {
      type: Number,
      default: 0,
    },
    notificationsFailed: {
      type: Number,
      default: 0,
    },
    errorMessages: {
      type: [String],
      default: [],
    },
    sourceSummaries: {
      type: [sourceSummarySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

export const ScanLog = mongoose.model('ScanLog', scanLogSchema);

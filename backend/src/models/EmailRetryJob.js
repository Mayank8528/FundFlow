import mongoose from 'mongoose';

const itemResultSchema = new mongoose.Schema(
  {
    notificationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Notification', required: true },
    subject: { type: String, default: '' },
    outcome: { type: String, enum: ['sent', 'failed', 'skipped'], required: true },
    error: { type: String, default: null },
  },
  { _id: false }
);

const emailRetryJobSchema = new mongoose.Schema(
  {
    jobId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    mode: {
      type: String,
      enum: ['due_only', 'include_exhausted'],
      default: 'due_only',
    },
    status: {
      type: String,
      enum: ['queued', 'running', 'completed', 'failed', 'interrupted'],
      default: 'queued',
      index: true,
    },
    batchSize: {
      type: Number,
      default: 10,
      min: 1,
      max: 25,
    },
    totalCount: {
      type: Number,
      default: 0,
    },
    processedCount: {
      type: Number,
      default: 0,
    },
    sentCount: {
      type: Number,
      default: 0,
    },
    failedCount: {
      type: Number,
      default: 0,
    },
    skippedCount: {
      type: Number,
      default: 0,
    },
    targetNotificationIds: {
      type: [mongoose.Schema.Types.ObjectId],
      default: [],
    },
    itemResults: {
      type: [itemResultSchema],
      default: [],
    },
    errorMessage: {
      type: String,
      default: null,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    lastHeartbeatAt: {
      type: Date,
      default: Date.now,
    },
    createdBy: {
      type: String,
      enum: ['session', 'api_token', 'manual'],
      default: 'manual',
    },
  },
  {
    timestamps: true,
  }
);

emailRetryJobSchema.index({ status: 1, createdAt: -1 });

export const EmailRetryJob = mongoose.model('EmailRetryJob', emailRetryJobSchema);

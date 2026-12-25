import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    fundingEvent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FundingEvent',
      default: null,
      index: true,
    },
    notificationType: {
      type: String,
      enum: ['immediate', 'digest', 'test'],
      default: 'immediate',
      index: true,
    },
    dedupeKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    recipient: {
      type: String,
      required: true,
      trim: true,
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
    maxAttempts: {
      type: Number,
      default: 3,
    },
    lastError: {
      type: String,
      default: null,
    },
    providerMessageId: {
      type: String,
      default: null,
    },
    sentAt: {
      type: Date,
      default: null,
    },
    nextRetryAt: {
      type: Date,
      default: null,
      index: true,
    },
    includedEventIds: {
      type: [mongoose.Schema.Types.ObjectId],
      default: [],
    },
    processingLock: {
      type: Boolean,
      default: false,
      index: true,
    },
    lockedAt: {
      type: Date,
      default: null,
    },
    manualRetryCount: {
      type: Number,
      default: 0,
    },
    lastManualRetryAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ status: 1, nextRetryAt: 1 });

export const Notification = mongoose.model('Notification', notificationSchema);

import mongoose from 'mongoose';

export const APPLICATION_STAGES = [
  'Discovered',
  'Shortlisted',
  'Contact Found',
  'Outreach Drafted',
  'Contacted',
  'Replied',
  'Interview',
  'Offer',
  'Rejected',
  'No Response',
];

const applicationSchema = new mongoose.Schema(
  {
    startupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Startup',
      required: true,
      index: true,
    },
    companyName: {
      type: String,
      required: true,
      trim: true,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      default: null,
      index: true,
    },
    jobTitle: {
      type: String,
      default: null,
      trim: true,
    },
    contactId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Contact',
      default: null,
    },
    resumeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resume',
      default: null,
    },
    uniqueApplicationKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    stage: {
      type: String,
      enum: APPLICATION_STAGES,
      default: 'Discovered',
      index: true,
    },
    appliedAt: {
      type: Date,
      default: null,
    },
    nextActionDate: {
      type: Date,
      default: null,
      index: true,
    },
    notes: {
      type: String,
      default: '',
    },
    stageHistory: {
      type: [
        {
          stage: { type: String, required: true },
          note: { type: String, default: '' },
          changedAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

const activityLogSchema = new mongoose.Schema(
  {
    startupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Startup',
      default: null,
      index: true,
    },
    entityType: {
      type: String,
      enum: ['contact', 'outreach', 'application', 'followup', 'resume'],
      required: true,
      index: true,
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    action: {
      type: String,
      required: true,
    },
    summary: {
      type: String,
      required: true,
    },
    occurredAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const Application = mongoose.model('Application', applicationSchema);
export const ActivityLog = mongoose.model('ActivityLog', activityLogSchema);

import mongoose from 'mongoose';

const outreachMessageSchema = new mongoose.Schema(
  {
    startupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Startup',
      required: true,
      index: true,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      default: null,
      index: true,
    },
    contactId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Contact',
      required: true,
      index: true,
    },
    resumeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resume',
      default: null,
    },
    channel: {
      type: String,
      enum: ['linkedin_connection', 'linkedin_followup', 'email', 'email_followup'],
      required: true,
      index: true,
    },
    messageType: {
      type: String,
      enum: ['initial', 'followup_1', 'followup_2'],
      default: 'initial',
    },
    subject: {
      type: String,
      default: '',
      trim: true,
    },
    body: {
      type: String,
      required: true,
      trim: true,
    },
    approachTag: {
      type: String,
      default: 'funding_first_mover',
      trim: true,
      index: true,
    },
    approvalStatus: {
      type: String,
      enum: ['draft', 'approved', 'rejected', 'sent'],
      default: 'draft',
      index: true,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    sentAt: {
      type: Date,
      default: null,
    },
    gmailMessageId: {
      type: String,
      default: null,
      index: true,
    },
    gmailThreadId: {
      type: String,
      default: null,
      index: true,
    },
    deliveryProvider: {
      type: String,
      enum: ['gmail_api', 'smtp_brevo', 'manual', null],
      default: null,
    },
    sendAttempts: {
      type: Number,
      default: 0,
    },
    repliedAt: {
      type: Date,
      default: null,
      index: true,
    },
    replyNotes: {
      type: String,
      default: '',
    },
    generatedBy: {
      type: String,
      enum: ['gemini', 'heuristic', 'manual'],
      default: 'gemini',
    },
    lastError: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

const followUpSchema = new mongoose.Schema(
  {
    startupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Startup',
      required: true,
      index: true,
    },
    contactId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Contact',
      required: true,
      index: true,
    },
    resumeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resume',
      default: null,
    },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      default: null,
      index: true,
    },
    outreachMessageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OutreachMessage',
      default: null,
    },
    sequenceStep: {
      type: Number,
      enum: [1, 2],
      required: true,
    },
    dueAt: {
      type: Date,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['scheduled', 'reminded', 'approved', 'sent', 'cancelled_replied', 'dismissed'],
      default: 'scheduled',
      index: true,
    },
    draftSubject: {
      type: String,
      default: '',
    },
    draftBody: {
      type: String,
      default: '',
    },
    remindedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const OutreachMessage = mongoose.model('OutreachMessage', outreachMessageSchema);
export const FollowUp = mongoose.model('FollowUp', followUpSchema);

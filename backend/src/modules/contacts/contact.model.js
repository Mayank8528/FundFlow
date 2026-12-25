import mongoose from 'mongoose';

export const CONTACT_ROLE_TYPES = [
  'founder',
  'cto',
  'engineering_head',
  'hiring_manager',
  'recruiter',
  'other',
];

export const CONTACT_VERIFICATION_STATUSES = [
  'Verified',
  'Unverified',
  'Needs Review',
];

const contactSchema = new mongoose.Schema(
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
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    normalizedContactKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    designation: {
      type: String,
      default: null,
      trim: true,
    },
    roleType: {
      type: String,
      enum: CONTACT_ROLE_TYPES,
      default: 'other',
      index: true,
    },
    linkedInUrl: {
      type: String,
      default: null,
      trim: true,
    },
    publicEmail: {
      type: String,
      default: null,
      trim: true,
      lowercase: true,
    },
    sourceUrl: {
      type: String,
      default: null,
      trim: true,
    },
    sourceName: {
      type: String,
      default: 'Manual Entry',
      trim: true,
    },
    sourceType: {
      type: String,
      enum: ['funding_article', 'public_news_rss', 'startup_record', 'manual'],
      default: 'public_news_rss',
    },
    verificationStatus: {
      type: String,
      enum: CONTACT_VERIFICATION_STATUSES,
      default: 'Unverified',
      index: true,
    },
    confidenceScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 50,
    },
    status: {
      type: String,
      enum: ['Active', 'Contacted', 'Replied', 'Do Not Contact'],
      default: 'Active',
      index: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

contactSchema.index({ startupId: 1, roleType: 1 });
contactSchema.index({ name: 'text', companyName: 'text', designation: 'text' });

export const Contact = mongoose.model('Contact', contactSchema);

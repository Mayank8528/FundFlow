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
  },
  {
    timestamps: true,
  }
);

startupSchema.index({ name: 'text', description: 'text', industries: 'text' });

export const Startup = mongoose.model('Startup', startupSchema);

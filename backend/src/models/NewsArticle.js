import mongoose from 'mongoose';

const newsArticleSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: true,
      trim: true,
    },
    normalizedUrl: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    normalizedTitle: {
      type: String,
      default: '',
      index: true,
    },
    snippet: {
      type: String,
      default: '',
    },
    content: {
      type: String,
      default: '',
    },
    sourceName: {
      type: String,
      required: true,
      index: true,
    },
    sourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Source',
      default: null,
    },
    sourceType: {
      type: String,
      enum: ['RSS', 'API'],
      default: 'RSS',
    },
    sourceReliability: {
      type: Number,
      default: 65,
    },
    publishedAt: {
      type: Date,
      default: null,
      index: true,
    },
    fetchedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    status: {
      type: String,
      enum: ['pending', 'relevant', 'ignored', 'processed', 'duplicate', 'failed'],
      default: 'pending',
      index: true,
    },
    rejectionReason: {
      type: String,
      default: null,
    },
    extractionMethod: {
      type: String,
      enum: ['gemini', 'heuristic', 'none'],
      default: 'none',
    },
    confidenceScore: {
      type: Number,
      default: null,
    },
    processingError: {
      type: String,
      default: null,
    },
    fundingEventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FundingEvent',
      default: null,
    },
    processedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

newsArticleSchema.index({ status: 1, fetchedAt: -1 });

export const NewsArticle = mongoose.model('NewsArticle', newsArticleSchema);

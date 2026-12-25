import mongoose from 'mongoose';

const gmailConnectionSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      unique: true,
      default: 'default',
    },
    connectedEmail: {
      type: String,
      default: null,
      trim: true,
      lowercase: true,
    },
    // AES-256-GCM encrypted at rest; excluded from default projections
    encryptedAccessToken: {
      type: String,
      default: null,
      select: false,
    },
    encryptedRefreshToken: {
      type: String,
      default: null,
      select: false,
    },
    tokenExpiry: {
      type: Date,
      default: null,
    },
    scopes: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ['connected', 'disconnected', 'revoked', 'error'],
      default: 'disconnected',
    },
    lastError: {
      type: String,
      default: null,
    },
    connectedAt: {
      type: Date,
      default: null,
    },
    lastReplySyncAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const GmailConnection = mongoose.model('GmailConnection', gmailConnectionSchema);

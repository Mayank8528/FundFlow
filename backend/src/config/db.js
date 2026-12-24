import mongoose from 'mongoose';
import { env, hasSecret } from './env.js';
import { logger } from '../utils/logger.js';

let connectionState = {
  status: hasSecret(env.mongodbUri) ? 'Configured' : 'Not Configured',
  connected: false,
  lastConnectedAt: null,
  lastError: null,
  databaseName: null,
};

export function getDbStatus() {
  return {
    ...connectionState,
    readyState: mongoose.connection.readyState,
  };
}

export function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

export async function connectDB() {
  if (!hasSecret(env.mongodbUri)) {
    connectionState = {
      status: 'Not Configured',
      connected: false,
      lastConnectedAt: null,
      lastError: 'MONGODB_URI is not set in backend/.env',
      databaseName: null,
    };
    logger.warn('MongoDB URI not configured. Server will run in degraded mode until configured.');
    return false;
  }

  try {
    mongoose.set('strictQuery', true);

    await mongoose.connect(env.mongodbUri, {
      serverSelectionTimeoutMS: 8000,
      socketTimeoutMS: 45000,
      maxPoolSize: 10,
    });

    connectionState = {
      status: 'Tested',
      connected: true,
      lastConnectedAt: new Date().toISOString(),
      lastError: null,
      databaseName: mongoose.connection.name || null,
    };

    logger.info('MongoDB connected successfully', { database: connectionState.databaseName });

    mongoose.connection.on('disconnected', () => {
      connectionState.connected = false;
      connectionState.status = 'Failed';
      connectionState.lastError = 'MongoDB disconnected';
      logger.warn('MongoDB disconnected');
    });

    mongoose.connection.on('reconnected', () => {
      connectionState.connected = true;
      connectionState.status = 'Tested';
      connectionState.lastError = null;
      connectionState.lastConnectedAt = new Date().toISOString();
      logger.info('MongoDB reconnected');
    });

    return true;
  } catch (error) {
    connectionState = {
      status: 'Failed',
      connected: false,
      lastConnectedAt: null,
      lastError: error.message,
      databaseName: null,
    };
    logger.error('MongoDB connection failed', { error: error.message });
    return false;
  }
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

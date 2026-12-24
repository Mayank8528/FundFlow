import { connectDB, disconnectDB } from '../config/db.js';
import { seedDefaults } from '../services/sourceSeeder.js';
import { logger } from '../utils/logger.js';

const connected = await connectDB();
if (!connected) {
  logger.error('Cannot seed sources without a working MONGODB_URI.');
  process.exit(1);
}

const result = await seedDefaults();
logger.info('Seed completed', { createdSources: result.createdSources });
await disconnectDB();

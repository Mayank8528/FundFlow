import { connectDB, disconnectDB } from '../config/db.js';
import { seedDefaults } from '../services/sourceSeeder.js';
import { runMonitoringPipeline } from '../services/monitoringPipeline.js';
import { logger } from '../utils/logger.js';

const connected = await connectDB();
if (!connected) {
  logger.error('Cannot run scan without a working MONGODB_URI.');
  process.exit(1);
}

await seedDefaults();
const result = await runMonitoringPipeline({ trigger: 'manual' });
logger.info('Manual CLI scan finished', {
  status: result.scanLog?.status,
  eventsCreated: result.scanLog?.eventsCreated,
});
await disconnectDB();

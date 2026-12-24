import { ScanLog } from '../models/index.js';
import { runMonitoringPipeline, getPipelineRuntimeState } from '../services/monitoringPipeline.js';
import { getSchedulerStatus } from '../jobs/scheduler.js';

export async function triggerManualScan(req, res, next) {
  try {
    const runtime = getPipelineRuntimeState();
    if (runtime.isScanRunning) {
      return res.status(409).json({
        ok: false,
        error: 'A scan is already running. Please wait for it to finish.',
        runtime,
      });
    }

    // Run synchronously when `?sync=true`, else respond immediately and process in background
    if (String(req.query.sync || 'false') === 'true') {
      const result = await runMonitoringPipeline({ trigger: 'manual' });
      return res.json({ ok: true, ...result });
    }

    runMonitoringPipeline({ trigger: 'manual' }).catch(() => {});
    res.status(202).json({
      ok: true,
      message: 'Manual funding scan started in the background.',
      startedAt: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

export async function getScanLogs(req, res, next) {
  try {
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit || '20', 10) || 20));
    const logs = await ScanLog.find({}).sort({ startedAt: -1 }).limit(limit);
    res.json({
      ok: true,
      items: logs,
      scheduler: getSchedulerStatus(),
    });
  } catch (error) {
    next(error);
  }
}

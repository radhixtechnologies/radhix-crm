// Lightweight in-memory tracker for scheduled background cron jobs.
// Exposed safely to Super Admin Ops Health Console.
const cronStatus = new Map();

const registerCronJob = (name, scheduleLabel) => {
  if (!cronStatus.has(name)) {
    cronStatus.set(name, {
      name,
      schedule: scheduleLabel,
      lastRunAt: null,
      lastStatus: 'pending',
      lastDurationMs: 0,
      lastError: '',
      runCount: 0,
    });
  }
};

const wrapCronJob = (name, scheduleLabel, fn) => {
  registerCronJob(name, scheduleLabel);
  return async () => {
    const start = Date.now();
    const entry = cronStatus.get(name);
    try {
      await fn();
      entry.lastRunAt = new Date().toISOString();
      entry.lastStatus = 'ok';
      entry.lastDurationMs = Date.now() - start;
      entry.lastError = '';
      entry.runCount += 1;
    } catch (error) {
      entry.lastRunAt = new Date().toISOString();
      entry.lastStatus = 'error';
      entry.lastDurationMs = Date.now() - start;
      entry.lastError = String(error?.message || 'Cron execution failed').slice(0, 300);
      entry.runCount += 1;
      console.error(`[Cron:${name}]`, entry.lastError);
    }
  };
};

const getCronSnapshot = () => Array.from(cronStatus.values());

module.exports = {
  registerCronJob,
  wrapCronJob,
  getCronSnapshot,
};

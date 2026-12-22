import { setTimeout as delay } from "node:timers/promises";
import { scheduleReports, processReportJob } from "./report-worker.mjs";

// Run in a separately hosted process. Model usage must be enabled by the operator.
export async function runReportWorker({
  clients, signal, intervalMs = 60000, maxJobsPerCycle = 1, catchUpDays = 0,
  allowModelUsage = false, onEvent = () => {}, schedule = scheduleReports, work = processReportJob,
  sleep = (ms, abortSignal) => delay(ms, undefined, { signal: abortSignal }), once = false
}) {
  if (!clients?.db || !clients?.ai || !allowModelUsage) throw new Error("Database, AI and explicit model usage are required");
  if (!Number.isSafeInteger(intervalMs) || intervalMs < 1000 ||
      !Number.isSafeInteger(maxJobsPerCycle) || maxJobsPerCycle < 1 || maxJobsPerCycle > 20 ||
      !Number.isSafeInteger(catchUpDays) || catchUpDays < 0 || catchUpDays > 31)
    throw new Error("Invalid worker settings");
  do {
    if (signal?.aborted) break;
    try {
      const now = new Date();
      for (let day = catchUpDays; day >= 0 && !signal?.aborted; day--) {
        const settings = { ...clients.reportSettings, now: new Date(now.getTime() - day * 86400000), ignoreTime: day > 0 };
        await schedule({ db: clients.db, settings });
      }
      for (let count = 0; count < maxJobsPerCycle && !signal?.aborted; count++) {
        const result = await work({ db: clients.db, ai: clients.ai, model: clients.model, allowModelUsage: true });
        if (!result) break;
        onEvent({ type: "job", ...result });
      }
    } catch (error) {
      onEvent({ type: "cycle_error", message: String(error.message || error) });
    }
    if (once || signal?.aborted) break;
    try { await sleep(intervalMs, signal); }
    catch (error) { if (!signal?.aborted) throw error; }
  } while (!signal?.aborted);
}

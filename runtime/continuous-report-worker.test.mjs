import test from "node:test";
import assert from "node:assert/strict";
import { runReportWorker } from "./continuous-report-worker.mjs";

test("worker schedules requested history and processes a bounded number of jobs", async () => {
  const scheduled = [], events = [];
  let count = 0;
  await runReportWorker({
    clients: { db: {}, ai: {}, reportSettings: { timeZone: "Asia/Kolkata" } },
    allowModelUsage: true, once: true, catchUpDays: 2, maxJobsPerCycle: 2,
    schedule: async ({ settings }) => scheduled.push(settings),
    work: async () => ({ id: ++count, status: "delivered" }),
    onEvent: event => events.push(event)
  });
  assert.equal(scheduled.length, 3);
  assert.equal(scheduled[0].timeZone, "Asia/Kolkata");
  assert.equal(count, 2);
  assert.equal(events.length, 2);
});
test("worker reports a failed cycle without claiming completion", async () => {
  const events = [];
  await runReportWorker({ clients: { db: {}, ai: {} }, allowModelUsage: true, once: true,
    schedule: async () => { throw new Error("database unavailable"); },
    work: async () => { throw new Error("unexpected"); }, onEvent: event => events.push(event) });
  assert.equal(events[0].type, "cycle_error");
});

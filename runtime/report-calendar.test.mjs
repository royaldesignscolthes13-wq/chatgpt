import test from "node:test";
import assert from "node:assert/strict";
import { dueReports, enqueueDueReports } from "./report-calendar.mjs";
test("Indian morning schedules previous day", () => {
  const jobs = dueReports({ now: new Date("2026-12-21T04:00:00Z") });
  assert.deepEqual(jobs.map(j => j.kind), ["daily", "weekly"]);
  assert.equal(jobs[0].start, "2026-12-20");
  assert.equal(jobs[1].start, "2026-12-14");
});
test("month and year boundary", () => {
  const jobs = dueReports({ now: new Date("2027-01-01T04:00:00Z") });
  assert.equal(jobs[1].start, "2026-12-01");
  assert.equal(jobs[1].end, "2027-01-01");
});
test("before scheduled time", () => assert.deepEqual(dueReports({ now: new Date("2026-12-21T02:00:00Z") }), []));
test("persistent enqueue receives stable keys", async () => {
  const seen = [];
  await enqueueDueReports({ now: new Date("2026-12-21T04:00:00Z") }, async j => seen.push(j.deduplicationKey));
  assert.deepEqual(seen, ["report:daily:2026-12-20", "report:weekly:2026-12-14"]);
});

test("historical catch-up includes a missed weekly schedule", () => {
  const now = new Date("2026-12-21T02:00:00Z");
  assert.deepEqual(dueReports({ now }), []);
  assert.deepEqual(dueReports({ now, ignoreTime: true }).map(job => job.kind), ["daily", "weekly"]);
});

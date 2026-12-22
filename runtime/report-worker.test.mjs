import test from "node:test";
import assert from "node:assert/strict";
import { processReportJob } from "./report-worker.mjs";
test("report worker requires explicit model usage", async () => {
  await assert.rejects(processReportJob({}), /authorization/);
});

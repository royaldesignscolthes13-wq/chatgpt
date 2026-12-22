import test from "node:test";
import assert from "node:assert/strict";
import { departmentWork, listDepartmentWork, runDepartmentBatch } from "./department-work.mjs";

test("all 21 specialist templates are present", () => {
  assert.equal(listDepartmentWork().length, 21);
  assert.ok(!Object.hasOwn(departmentWork, "rd-head"));
});
test("no model calls without opt-in", async () => {
  let called = false;
  await assert.rejects(runDepartmentBatch({ slugs: ["rd-sales"], execute: async () => { called = true; } }));
  assert.equal(called, false);
});
test("selected departments execute and failures are reported", async () => {
  const result = await runDepartmentBatch({ slugs: ["rd-sales", "rd-finance"], allowModelUsage: true,
    execute: async ({ employeeSlug }) => {
      if (employeeSlug === "rd-finance") throw new Error("Unavailable");
      return { answer: "Draft", refs: [] };
    } });
  assert.deepEqual(result.map(x => x.status), ["responded", "failed"]);
});
test("unknown and duplicate selections are rejected", async () => {
  await assert.rejects(runDepartmentBatch({ slugs: ["unknown"], allowModelUsage: true }));
  await assert.rejects(runDepartmentBatch({ slugs: ["rd-sales", "rd-sales"], allowModelUsage: true }));
});

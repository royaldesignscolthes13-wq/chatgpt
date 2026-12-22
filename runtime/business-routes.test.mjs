import test from "node:test";
import assert from "node:assert/strict";
import { businessRoute } from "./business-routes.mjs";
test("reports use selected period", async () => {
  const result = await businessRoute({ reports: async kind => [{ kind }] }, "GET", "/api/business/reports?kind=weekly");
  assert.deepEqual(result, { status: 200, body: { records: [{ kind: "weekly" }] } });
});
test("unknown route and failed reads are reported", async () => {
  assert.equal((await businessRoute({}, "GET", "/missing")).status, 404);
  assert.equal((await businessRoute({ tasks: async () => { throw Error(); } }, "GET", "/api/business/tasks")).status, 500);
});

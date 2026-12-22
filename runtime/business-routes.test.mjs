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

test("studio routes select the requested collection", async () => {
  const result = await businessRoute({ studio: async kind => [{ kind }] }, "GET", "/api/business/studio?kind=video");
  assert.deepEqual(result.body.records, [{ kind: "video" }]);
});

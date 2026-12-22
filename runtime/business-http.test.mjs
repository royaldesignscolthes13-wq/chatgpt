import test from "node:test";
import assert from "node:assert/strict";
import { businessHttpAdapter } from "./business-http.mjs";
test("HTTP adapter returns business records", async () => {
  let status, body;
  const response = { writeHead(s) { status = s; }, end(value) { body = JSON.parse(value); } };
  const handled = await businessHttpAdapter({ tasks: async () => [{ id: "example" }] })(
    { method: "GET", url: "/api/business/tasks" }, response);
  assert.equal(handled, true);
  assert.equal(status, 200);
  assert.equal(body.records.length, 1);
});
test("unrelated paths are left to the host", async () => {
  assert.equal(await businessHttpAdapter({})({ method: "GET", url: "/" }, {}), false);
});

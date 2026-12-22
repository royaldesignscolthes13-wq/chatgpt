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

test("conversation requests require host opt-in", async () => {
  let called = false, status;
  const response = { writeHead(s) { status = s; }, end() {} };
  await businessHttpAdapter({ request() { called = true; } })(
    { method: "POST", url: "/api/business/request" }, response);
  assert.equal(status, 503);
  assert.equal(called, false);
});
test("conversation route passes the selected employee to the backend", async () => {
  let status, received, body;
  const request = { method: "POST", url: "/api/business/request",
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify({ message: "Report", employeeSlug: "rd-sales" })); } };
  await businessHttpAdapter({ async request(input) { received = input; return { answer: "Draft" }; } }, { allowModelUsage: true })(
    request, { writeHead(s) { status = s; }, end(value) { body = JSON.parse(value); } });
  assert.equal(status, 200);
  assert.equal(received.employeeSlug, "rd-sales");
  assert.equal(body.answer, "Draft");
});

import test from "node:test";
import assert from "node:assert/strict";
import { studioReviewAsset } from "./studio-review.mjs";
import { businessHttpAdapter } from "./business-http.mjs";

test("studio review preview reads the referenced media", async () => {
  const asset = { mime_type: "image/png", key: "fixture" };
  const db = { from() { return { select() { return this; }, eq() { return this; },
    async single() { return { data: { details: { kind: "studio_review", review_kind: "product", assets: [asset] } } }; } }; } };
  const store = { async read(value) { assert.deepEqual(value, asset); return Buffer.from("image fixture"); } };
  const result = await studioReviewAsset({ db, store, requestId: "fixture", index: 0 });
  assert.equal(result.mimeType, "image/png");
  assert.equal(result.bytes.toString(), "image fixture");
});
test("review preview returns media bytes to the workspace", async () => {
  const handler = businessHttpAdapter({ studioAsset: async () => ({ bytes: Buffer.from("video fixture"), mimeType: "video/mp4" }) });
  let status, headers, body;
  const response = { writeHead(code, h) { status = code; headers = h; }, end(value) { body = value; } };
  assert.equal(await handler({ method: "GET", url: "/api/business/studio-asset?requestId=fixture&index=0" }, response), true);
  assert.equal(status, 200);
  assert.equal(headers["Content-Type"], "video/mp4");
  assert.equal(body.toString(), "video fixture");
});

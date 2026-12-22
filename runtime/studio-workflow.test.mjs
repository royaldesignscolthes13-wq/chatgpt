import test from "node:test";
import assert from "node:assert/strict";
import { createVideoProjectFromScript, videoDeliveryPackage, localAssetStore } from "./studio-workflow.mjs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

function fixture() {
  const rows = [
    { id: "truth", category: "approved_product", content: { product_id: "p", approved_assets: [{ key: "reference" }], state: "approved", review_id: "review", product_snapshot: { id: "p", name: "Tee" } } },
    { id: "script", category: "video_script", content: { truth_id: "truth", state: "approved", review_id: "review", objective: "Launch", audience: "Adults", platform: "Reels",
      script: { caption: "A new tee", hashtags: ["#RDCloth"], scenes: [{ visual_direction: "Front view", duration_seconds: 3, onscreen_text: "New tee" }] } } }
  ];
  const db = { from(table) {
    const filters = []; let inserted;
    return {
      select() { return this; }, eq(key, value) { filters.push(row => row[key] === value); return this; },
      insert(value) { inserted = value; return this; },
      async single() {
        if (inserted) { const row = { id: crypto.randomUUID(), ...inserted }; rows.push(row); return { data: row }; }
        return { data: table === "products" ? { id: "p", name: "Tee" } : rows.find(row => filters.every(filter => filter(row))) || null };
      }
    };
  } };
  return { db, rows };
}
test("a stored script creates a linked storyboard project", async () => {
  const { db, rows } = fixture();
  const project = await createVideoProjectFromScript({ db, scriptId: "script" });
  assert.equal(project.content.script_id, "script");
  assert.equal(project.content.product_id, "p");
  assert.equal(project.content.state, "storyboard");
  assert.equal(rows.at(-1).source_refs.length, 2);
});
test("delivery includes stored script and reads the actual output bytes", async () => {
  const { db, rows } = fixture();
  const dir = await mkdtemp(join(tmpdir(), "rd-studio-test-"));
  try {
    const store = localAssetStore(dir);
    const asset = await store.put(Buffer.from("fixture bytes"), "video/mp4");
    rows.push({ id: "project", category: "video_project", content: { project_id: "v", version: 1,
      state: "ready_for_upload", truth_id: "truth", product_id: "p", final_asset: asset, final_review: { review_id: "review" }, script_id: "script" } });
    const delivery = await videoDeliveryPackage({ db, store, projectRecordId: "project" });
    assert.equal(delivery.caption, "A new tee");
    assert.deepEqual(delivery.hashtags, ["#RDCloth"]);
    assert.equal(delivery.final_asset.sha256, asset.sha256);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

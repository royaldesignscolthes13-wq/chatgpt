import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { saveProductTruthDraft, createVideoProjectFromScript, produceVideo, videoDeliveryPackage, exportVideoDelivery, localAssetStore } from "./studio-workflow.mjs";
import { prepareVideoScript } from "./video-script.mjs";
import { requestStudioReview, recordStudioDecision, applyStudioReview, reviseStudioProject, exportStudioReview } from "./studio-review.mjs";

// In-memory business records and fixture bytes. No provider or real video rendering is used.
function fixture() {
  const tables = { products: [{ id: "product", name: "Tee", description: "Black tee", category: "T-shirt", design_name: "Black", status: "active" }],
    company_memory: [], approval_requests: [] };
  class Query {
    constructor(table) { this.table = table; this.filters = []; }
    select() { return this; }
    eq(k,v) { this.filters.push(row => row[k] === v); return this; }
    insert(value) { this.inserted = value; return this; }
    update(value) { this.updated = value; return this; }
    single() { this.one = true; return this; }
    maybeSingle() { this.one = true; return this; }
    then(resolve, reject) {
      try {
        const table = tables[this.table];
        let rows;
        if (this.inserted) {
          const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...this.inserted };
          if (table.some(item => item.id === row.id)) { resolve({ error: { message: "Duplicate" } }); return; }
          table.push(row); rows = [row];
        } else {
          rows = table.filter(row => this.filters.every(fn => fn(row)));
          if (this.updated) rows.forEach(row => Object.assign(row, this.updated));
        }
        resolve({ data: this.one ? rows[0] || null : rows });
      } catch (error) { reject(error); }
    }
  }
  return { db: { from: table => new Query(table) }, tables };
}
async function decide(db, store, request, decision = "approved") {
  await recordStudioDecision({ db, requestId: request.id, expectedHash: request.details.snapshot_hash,
    decision, reviewerId: "fixture-owner", notes: "Fixture review" });
  return applyStudioReview({ db, store, requestId: request.id });
}
test("product, script, clip and final review move a video through the recorded workflow", async () => {
  const { db } = fixture();
  const dir = await mkdtemp(join(tmpdir(), "rd-pipeline-test-"));
  try {
    const store = localAssetStore(join(dir, "assets"));
    const image = await store.put(Buffer.from("fixture image"), "image/png");
    const draft = await saveProductTruthDraft({ db, productId: "product", facts: { colour: "black" }, sourceRefs: [{ source: "fixture" }] });
    const productRequest = await requestStudioReview({ db, store, kind: "product", recordId: draft.id, assets: [image] });
    const reviewExport = await exportStudioReview({ db, store, requestId: productRequest.id, directory: dir });
    assert.equal(reviewExport.files.length, 1);
    assert.equal((await readFile(join(reviewExport.directory, reviewExport.files[0]))).toString(), "fixture image");
    const truth = await decide(db, store, productRequest);
    assert.equal(truth.category, "approved_product");
    assert.equal((await applyStudioReview({ db, store, requestId: productRequest.id })).id, truth.id);
    const script = await prepareVideoScript({ db, truthId: truth.id, objective: "Launch", audience: "Adults", platform: "Reels",
      authorizeUsage: async () => true, provider: { async generate() { return { text: JSON.stringify({ concept: "Tee",
        caption: "New tee", hashtags: ["#RDCloth"], scenes: [{ visual_direction: "Front view", voiceover: "Tee",
          onscreen_text: "New tee", transition: "cut", duration_seconds: 3 }] }) }; } } });
    const scriptRequest = await requestStudioReview({ db, store, kind: "script", recordId: script.id });
    const approvedScript = await decide(db, store, scriptRequest);
    const project = await createVideoProjectFromScript({ db, scriptId: approvedScript.id });
    let generated = 0;
    const provider = { async generate() { generated++; return { bytes: Buffer.from("fixture clip"), mimeType: "video/mp4", provider: "fixture" }; } };
    const args = { db, store, provider, authorizeUsage: async () => true, workDirectory: dir,
      render: async path => { const manifest = JSON.parse(await readFile(path, "utf8"));
        await writeFile(manifest.output, Buffer.from("fixture final"));
        return { output: manifest.output, durationWithinTolerance: true }; } };
    const clip = await produceVideo({ ...args, projectRecordId: project.id });
    assert.equal(clip.content.state, "generation_quality_check_pending");
    assert.equal(generated, 1);
    const clipRequest = await requestStudioReview({ db, store, kind: "clip", recordId: clip.id, scene: 0 });
    const reviewedClip = await decide(db, store, clipRequest);
    const final = await produceVideo({ ...args, projectRecordId: reviewedClip.id });
    assert.equal(final.content.state, "final_quality_check_pending");
    assert.equal(generated, 1);
    const finalRequest = await requestStudioReview({ db, store, kind: "final", recordId: final.id });
    const ready = await decide(db, store, finalRequest);
    const delivery = await videoDeliveryPackage({ db, store, projectRecordId: ready.id });
    assert.equal(delivery.state, "ready_for_upload");
    assert.equal(delivery.caption, "New tee");
    const exported = await exportVideoDelivery({ db, store, projectRecordId: ready.id, directory: dir });
    assert.equal((await readFile(exported.video)).toString(), "fixture final");
  } finally { await rm(dir, { recursive: true, force: true }); }
});
test("a rejected clip can be revised without losing the prior version", async () => {
  const { db, tables } = fixture();
  const dir = await mkdtemp(join(tmpdir(), "rd-revision-test-"));
  try {
    const store = localAssetStore(dir);
    const clipAsset = await store.put(Buffer.from("clip"), "video/mp4");
    const id = crypto.randomUUID();
    tables.company_memory.push({ id: "truth", category: "approved_product", content: { state: "approved", review_id: "review", product_id: "product", product_snapshot: tables.products[0] } });
    tables.company_memory.push({ id, category: "video_project", content: { project_id: "p", product_id: "product", truth_id: "truth", version: 1,
      state: "generation_quality_check_pending", scenes: [{ visual_direction: "Old", duration_seconds: 3 }],
      clips: [{ scene: 0, asset: clipAsset }] } });
    const request = await requestStudioReview({ db, store, kind: "clip", recordId: id, scene: 0 });
    const rejected = await decide(db, store, request, "rejected");
    const revised = await reviseStudioProject({ db, projectRecordId: rejected.id, scene: 0, visualDirection: "New angle" });
    assert.equal(revised.content.state, "storyboard");
    assert.equal(revised.content.scenes[0].visual_direction, "New angle");
    assert.equal(revised.content.clips.length, 0);
    assert.ok(tables.company_memory.some(row => row.id === id));
  } finally { await rm(dir, { recursive: true, force: true }); }
});

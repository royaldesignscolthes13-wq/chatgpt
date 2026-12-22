import { createHash } from "node:crypto";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const CATEGORIES = { product: "product_truth_draft", script: "video_script", clip: "video_project", final: "video_project" };
function checked(result) {
  if (result.error) throw new Error(result.error.message || "Studio review data unavailable");
  return result.data;
}
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}
function digest(value) {
  return createHash("sha256").update(JSON.stringify(canonical(value))).digest("hex");
}
async function read(db, id, category) {
  const row = checked(await db.from("company_memory").select("id,category,title,content,source_refs")
    .eq("id", id).eq("category", category).single());
  if (!row) throw new Error("Studio record not found");
  return row;
}
export async function currentApprovedTruth(db, truthId) {
  const truth = await read(db, truthId, "approved_product");
  if (truth.content?.state !== "approved" || !truth.content.review_id || !truth.content.product_id || !truth.content.product_snapshot)
    throw new Error("A recorded product approval is required");
  const product = checked(await db.from("products").select("id,name,description,category,design_name,status")
    .eq("id", truth.content.product_id).single());
  if (!product || digest(product) !== digest(truth.content.product_snapshot))
    throw new Error("Product changed. Request a new truth approval.");
  return truth;
}
async function imageAssets(store, assets) {
  if (!store || !Array.isArray(assets) || !assets.length) throw new Error("Product reference images are required");
  for (const asset of assets) {
    if (!["image/png", "image/jpeg"].includes(asset?.mime_type)) throw new Error("Product references must be images");
    await store.read(asset);
  }
}
async function subject({ db, store, kind, recordId, scene, assets }) {
  if (!CATEGORIES[kind]) throw new Error("Unknown review kind");
  const row = await read(db, recordId, CATEGORIES[kind]);
  const content = row.content;
  if (kind === "clip" || kind === "final") {
    const truth = await currentApprovedTruth(db, content.truth_id);
    if (truth.content.product_id !== content.product_id) throw new Error("Project product does not match approved truth");
  }
  let evidence;
  if (kind === "product") {
    if (!content.product_id || !content.facts || typeof content.facts !== "object" || Array.isArray(content.facts) ||
        !Array.isArray(row.source_refs) || !row.source_refs.length) throw new Error("Product facts and sources are required");
    const product = checked(await db.from("products").select("id,name,description,category,design_name,status")
      .eq("id", content.product_id).single());
    if (!product || digest(product) !== digest(content.product_snapshot)) throw new Error("Product changed. Create a new truth draft.");
    await imageAssets(store, assets);
    evidence = { assets };
  } else if (kind === "script") {
    if (content.state !== "review_required" || !content.script?.scenes?.length) throw new Error("A draft script is required");
    const truth = await currentApprovedTruth(db, content.truth_id);
    if (truth.content.product_id !== content.product_id) throw new Error("Script product does not match");
    evidence = { truth_id: truth.id };
  } else if (kind === "clip") {
    if (content.state !== "generation_quality_check_pending" || !Number.isInteger(scene))
      throw new Error("A clip awaiting review is required");
    const clip = content.clips?.find(item => item.scene === scene);
    if (!clip?.asset || !store) throw new Error("Clip asset is required");
    await store.read(clip.asset);
    evidence = { scene, asset: clip.asset };
  } else {
    if (content.state !== "final_quality_check_pending" || !content.final_asset ||
        content.render_report?.durationWithinTolerance !== true || !store)
      throw new Error("A valid rendered video awaiting review is required");
    await store.read(content.final_asset);
    evidence = { asset: content.final_asset };
  }
  const snapshot = { kind, record_id: row.id, category: row.category, content, source_refs: row.source_refs || [], evidence };
  return { row, snapshot, hash: digest(snapshot) };
}
export async function requestStudioReview({ db, store, kind, recordId, scene, assets, employeeId = null }) {
  const item = await subject({ db, store, kind, recordId, scene, assets });
  const details = { kind: "studio_review", review_kind: kind, record_id: recordId, scene: scene ?? null,
    assets: assets || [], snapshot: item.snapshot, snapshot_hash: item.hash };
  return checked(await db.from("approval_requests").insert({
    action_type: "other", requested_by_employee_id: employeeId,
    summary: "Studio " + kind + " review for " + recordId, details, status: "pending"
  }).select("id,status,summary,details,created_at").single());
}
// The application host supplies reviewerId from its existing authenticated owner workflow.
// This service does not authenticate users and must not be exposed directly to a browser.
export async function recordStudioDecision({ db, requestId, expectedHash, decision, reviewerId, notes = "" }) {
  if (!reviewerId || !["approved", "rejected"].includes(decision) || !expectedHash)
    throw new Error("A recorded owner decision and reviewed snapshot are required");
  const request = checked(await db.from("approval_requests").select("id,status,details")
    .eq("id", requestId).single());
  if (!request || request.details?.kind !== "studio_review" || request.details.snapshot_hash !== expectedHash)
    throw new Error("Review snapshot does not match");
  const updated = checked(await db.from("approval_requests").update({
    status: decision, reviewed_by: reviewerId, reviewed_at: new Date().toISOString(),
    details: { ...request.details, decision_notes: String(notes).slice(0, 2000) }
  }).eq("id", requestId).eq("status", "pending").select("id,status,details,reviewed_by,reviewed_at").maybeSingle());
  if (!updated) throw new Error("Review is no longer pending");
  return updated;
}
export async function applyStudioReview({ db, store, requestId }) {
  const request = checked(await db.from("approval_requests")
    .select("id,action_type,status,details,reviewed_by,reviewed_at").eq("id", requestId).single());
  if (!request || request.action_type !== "other" || request.details?.kind !== "studio_review" ||
      !["approved", "rejected"].includes(request.status) || !request.reviewed_by || !request.reviewed_at)
    throw new Error("A recorded owner decision is required");
  const prior = checked(await db.from("company_memory").select("id,content").eq("id", request.id).maybeSingle());
  if (prior) {
    if (prior.content?.review_id !== request.id) throw new Error("Review result ID is already in use");
    return prior;
  }
  const d = request.details;
  const item = await subject({ db, store, kind: d.review_kind, recordId: d.record_id,
    scene: d.scene, assets: d.assets });
  if (item.hash !== d.snapshot_hash) throw new Error("Reviewed content changed. Request a new review.");
  const approved = request.status === "approved";
  const base = item.row.content;
  let category, content;
  if (d.review_kind === "product" && approved) {
    category = "approved_product";
    content = { product_id: base.product_id, version: base.version, facts: base.facts,
      approved_assets: d.assets, product_snapshot: base.product_snapshot, draft_id: item.row.id, state: "approved" };
  } else if (d.review_kind === "product") {
    category = "studio_review_result"; content = { state: "revision_required", draft_id: item.row.id };
  } else if (d.review_kind === "script") {
    category = "video_script"; content = { ...base, previous_id: item.row.id, state: approved ? "approved" : "revision_required" };
  } else {
    category = "video_project";
    const clips = (base.clips || []).map(clip => d.review_kind === "clip" && clip.scene === d.scene
      ? { ...clip, review: { approved, notes: d.decision_notes || "", review_id: request.id } } : clip);
    content = { ...base, clips, previous_id: item.row.id, version: base.version + 1,
      state: d.review_kind === "clip" ? (approved ? "generation_quality_check" : "scene_revision_required")
        : (approved ? "ready_for_upload" : "final_revision_required") };
    if (d.review_kind === "final") content.final_review = { approved, notes: d.decision_notes || "", review_id: request.id };
  }
  content.review_id = request.id;
  content.reviewed_by = request.reviewed_by;
  content.reviewed_at = request.reviewed_at;
  content.review_notes = d.decision_notes || "";
  const result = await db.from("company_memory").insert({ id: request.id, category,
    title: "Studio review " + d.review_kind, content,
    source_refs: [{ table: "company_memory", id: item.row.id }, { table: "approval_requests", id: request.id }]
  }).select("id,category,content").single();
  if (result.error) {
    const existing = checked(await db.from("company_memory").select("id,category,content").eq("id", request.id).maybeSingle());
    if (existing?.content?.review_id === request.id) return existing;
    throw new Error(result.error.message || "Could not save studio review");
  }
  return result.data;
}
export async function reviseStudioProject({ db, projectRecordId, scene, visualDirection, notes = "" }) {
  const row = await read(db, projectRecordId, "video_project");
  const base = row.content;
  if (!["scene_revision_required", "final_revision_required"].includes(base.state))
    throw new Error("Project does not require revision");
  const next = { ...base, previous_id: row.id, version: base.version + 1, state: "editor_handoff", revision_notes: String(notes) };
  delete next.final_asset; delete next.render_report; delete next.final_review; delete next.review_id;
  if (base.state === "scene_revision_required") {
    if (!Number.isInteger(scene) || !base.scenes?.[scene] || !String(visualDirection || "").trim())
      throw new Error("Scene and revised direction are required");
    const rejected = (base.clips || []).find(clip => clip.scene === scene && clip.review?.approved === false && clip.review?.review_id);
    if (!rejected) throw new Error("Select the reviewed scene requiring revision");
    next.revision_review_id = rejected.review.review_id;
    next.scenes = base.scenes.map((item, i) => i === scene ? { ...item, visual_direction: visualDirection.trim() } : item);
    next.clips = (base.clips || []).filter(clip => clip.scene !== scene);
    next.state = "storyboard";
  }
  return checked(await db.from("company_memory").insert({ category: "video_project", title: "Revised video project",
    content: next, source_refs: [{ table: "company_memory", id: row.id }] }).select("id,category,content").single());
}

export async function exportStudioReview({ db, store, requestId, directory }) {
  const request = checked(await db.from("approval_requests").select("id,status,summary,details")
    .eq("id", requestId).single());
  if (!request || request.details?.kind !== "studio_review" || !directory) throw new Error("Studio review and export directory are required");
  const details = request.details;
  const assets = details.review_kind === "product" ? details.assets || [] :
    details.snapshot?.evidence?.asset ? [details.snapshot.evidence.asset] : [];
  await mkdir(resolve(directory), { recursive: true });
  const folder = await mkdtemp(join(resolve(directory), "rd-review-"));
  const files = [];
  for (const [index, asset] of assets.entries()) {
    const ext = { "image/png": "png", "image/jpeg": "jpg", "video/mp4": "mp4" }[asset.mime_type];
    if (!ext) throw new Error("Unsupported review asset");
    const name = "asset-" + (index + 1) + "." + ext;
    await writeFile(join(folder, name), await store.read(asset), { flag: "wx" });
    files.push(name);
  }
  await writeFile(join(folder, "review.json"), JSON.stringify({ request, files }, null, 2), { flag: "wx" });
  return { directory: folder, files, snapshot_hash: details.snapshot_hash };
}

export async function studioReviewAsset({ db, store, requestId, index = 0 }) {
  if (!store || !Number.isSafeInteger(index) || index < 0) throw new Error("Review asset is unavailable");
  const request = checked(await db.from("approval_requests").select("id,details").eq("id", requestId).single());
  if (request?.details?.kind !== "studio_review") throw new Error("Studio review not found");
  const details = request.details;
  const assets = details.review_kind === "product" ? details.assets || [] :
    details.snapshot?.evidence?.asset ? [details.snapshot.evidence.asset] : [];
  const asset = assets[index];
  if (!asset || !["image/png", "image/jpeg", "video/mp4"].includes(asset.mime_type))
    throw new Error("Review asset not found");
  return { bytes: await store.read(asset), mimeType: asset.mime_type };
}

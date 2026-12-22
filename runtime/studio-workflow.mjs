import { currentApprovedTruth } from "./studio-review.mjs";
import { sceneSubtitles } from "./studio-captions.mjs";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile, mkdtemp } from "node:fs/promises";
import { join, resolve } from "node:path";
import { renderVideo } from "./render-video.mjs";

const TYPES = { "image/png": "png", "image/jpeg": "jpg", "video/mp4": "mp4" };
function checked(result) {
  if (result.error) throw new Error(result.error.message || "Studio data request failed");
  return result.data;
}
function sameScenes(a, b) {
  const fields = ["visual_direction", "voiceover", "onscreen_text", "transition", "duration_seconds"];
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length &&
    a.every((scene, i) => fields.every(field => (scene[field] ?? null) === (b[i]?.[field] ?? null)));
}
function requireText(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new Error(label + " is required");
  return value.trim();
}
export function localAssetStore(directory) {
  const root = resolve(directory);
  return {
    async put(bytes, mimeType) {
      const data = Buffer.from(bytes);
      if (!data.length || !TYPES[mimeType]) throw new Error("Unsupported or empty asset");
      const sha256 = createHash("sha256").update(data).digest("hex");
      const key = sha256 + "." + TYPES[mimeType];
      await mkdir(root, { recursive: true });
      try { await writeFile(join(root, key), data, { flag: "wx" }); }
      catch (error) {
        if (error.code !== "EEXIST") throw error;
        const existing = await readFile(join(root, key));
        if (!existing.equals(data)) throw new Error("Existing asset differs");
      }
      return { key, mime_type: mimeType, sha256, byte_length: data.length };
    },
    async read(asset) {
      if (!asset || !/^[a-f0-9]{64}\.(png|jpg|mp4)$/.test(asset.key)) throw new Error("Invalid asset reference");
      const data = await readFile(join(root, asset.key));
      if (createHash("sha256").update(data).digest("hex") !== asset.sha256) throw new Error("Asset checksum mismatch");
      return data;
    },
    path(asset) {
      if (!asset || !/^[a-f0-9]{64}\.(png|jpg|mp4)$/.test(asset.key)) throw new Error("Invalid asset reference");
      return join(root, asset.key);
    }
  };
}
async function record(db, category, title, content, refs = []) {
  return checked(await db.from("company_memory").insert({ category, title, content, source_refs: refs }).select("id,content,created_at").single());
}
async function readRecord(db, id, category) {
  const row = checked(await db.from("company_memory").select("id,category,title,content,source_refs,created_at").eq("id", id).eq("category", category).single());
  if (!row) throw new Error("Record not found");
  return row;
}
export async function saveProductTruthDraft({ db, productId, facts, sourceRefs, previousId }) {
  const product = checked(await db.from("products").select("id,name,description,category,design_name,status").eq("id", productId).single());
  if (!product || !Array.isArray(sourceRefs) || !sourceRefs.length) throw new Error("Product and source references are required");
  let version = 1;
  if (previousId) {
    const previous = await readRecord(db, previousId, "product_truth_draft");
    if (previous.content.product_id !== productId) throw new Error("Previous version belongs to another product");
    version = previous.content.version + 1;
  }
  return record(db, "product_truth_draft", product.name + " truth draft", {
    product_id: productId, version, previous_id: previousId || null, product_snapshot: product,
    facts, state: "draft"
  }, sourceRefs);
}
export function openAIImageProvider(client, model, toFile) {
  return {
    async generate({ prompt, references = [], options = {} }) {
      let response;
      if (references.length) {
        if (!toFile) throw new Error("The image edit adapter needs the SDK toFile function");
        const images = await Promise.all(references.map((ref) => toFile(ref.bytes, ref.name, { type: ref.mime_type })));
        response = await client.images.edit({ model, image: images.length === 1 ? images[0] : images, prompt, ...options, output_format: "png" });
      } else {
        response = await client.images.generate({ model, prompt, ...options, output_format: "png" });
      }
      const encoded = response.data?.[0]?.b64_json;
      if (!encoded) throw new Error("Image provider returned no image bytes");
      return { bytes: Buffer.from(encoded, "base64"), mimeType: "image/png", usage: response.usage || null, provider: "openai", model };
    }
  };
}
export function geminiVideoProvider(client, model) {
  return {
    async generate({ prompt, references, aspectRatio = "9:16" }) {
      if (!references?.length || references.length > 6) throw new Error("One to six approved reference images are required");
      const input = references.map((ref) => ({ type: "image", data: Buffer.from(ref.bytes).toString("base64"), mime_type: ref.mime_type }));
      input.push({ type: "text", text: prompt });
      const response = await client.interactions.create({
        model, input, response_format: { type: "video", aspect_ratio: aspectRatio },
        generation_config: { video_config: { task: "image_to_video" } }
      });
      const encoded = response.output_video?.data;
      if (!encoded) throw new Error("Video provider returned no video bytes");
      return { bytes: Buffer.from(encoded, "base64"), mimeType: "video/mp4", provider: "gemini", model, interactionId: response.id || null, usage: response.usage || null };
    }
  };
}
async function permitUsage(authorizeUsage, request) {
  if (typeof authorizeUsage !== "function" || await authorizeUsage(request) !== true)
    throw new Error("Generation requires an available configured budget and explicit authorization");
}
async function usageRecord(db, projectId, kind, result) {
  return record(db, "usage_record", kind + " usage", {
    project_id: projectId, kind, provider: result.provider, model: result.model,
    provider_reference: result.interactionId || null, usage: result.usage || null,
    cost: null, cost_note: "Provider cost not supplied"
  });
}
export async function createCreativeAsset({ db, store, provider, authorizeUsage, productId, prompt, references = [], previousId = null, options }) {
  requireText(prompt, "Prompt");
  const product = checked(await db.from("products").select("id,name").eq("id", productId).single());
  if (!product) throw new Error("Product not found");
  let version = 1;
  if (previousId) {
    const previous = await readRecord(db, previousId, "creative_asset");
    if (previous.content.product_id !== productId) throw new Error("Previous asset belongs to another product");
    version = previous.content.version + 1;
  }
  const inputs = await Promise.all(references.map(async (asset) => ({
    bytes: await store.read(asset), mime_type: asset.mime_type, name: asset.key
  })));
  await permitUsage(authorizeUsage, { kind: "image", productId, model: "configured" });
  const result = await provider.generate({ prompt, references: inputs, options });
  const asset = await store.put(result.bytes, result.mimeType);
  const row = await record(db, "creative_asset", product.name + " creative asset", {
    product_id: productId, version, previous_id: previousId, asset, prompt, state: "review_required"
  }, [{ table: "products", id: productId }]);
  await usageRecord(db, row.id, "image", result);
  return row;
}
export async function createVideoProject({ db, truthId, objective, audience, platform, scenes, previousId = null, scriptId = null }) {
  const truth = await currentApprovedTruth(db, truthId);
  if (scriptId) {
    const script = await readRecord(db, scriptId, "video_script");
    if (script.content.state !== "approved" || !script.content.review_id || script.content.truth_id !== truthId)
      throw new Error("The script must be approved for this product truth");
    if (!sameScenes(scenes, script.content.script?.scenes)) throw new Error("Scenes must match the approved script");
  }
  if (!truth.content.product_id || !Array.isArray(truth.content.approved_assets) || !truth.content.approved_assets.length)
    throw new Error("Approved product truth and reference assets are required");
  if (!Array.isArray(scenes) || !scenes.length || scenes.length > 10) throw new Error("Provide one to ten scenes");
  for (const scene of scenes) {
    requireText(scene.visual_direction, "Scene direction");
    if (!Number.isFinite(scene.duration_seconds) || scene.duration_seconds < 1 || scene.duration_seconds > 15) throw new Error("Scene duration must be 1 to 15 seconds");
  }
  let projectId = randomUUID(), version = 1;
  if (previousId) {
    const prior = await readRecord(db, previousId, "video_project");
    if (prior.content.product_id !== truth.content.product_id) throw new Error("Previous project belongs to another product");
    projectId = prior.content.project_id;
    version = prior.content.version + 1;
  }
  return record(db, "video_project", "Video project " + projectId, {
    project_id: projectId, version, previous_id: previousId, truth_id: truthId, script_id: scriptId,
    product_id: truth.content.product_id, objective: requireText(objective, "Objective"),
    audience: requireText(audience, "Audience"), platform: requireText(platform, "Platform"),
    scenes, state: "storyboard"
  }, [{ table: "company_memory", id: truthId }, ...(scriptId ? [{ table: "company_memory", id: scriptId }] : [])]);
}
export async function produceVideo({ db, store, provider, authorizeUsage, projectRecordId, workDirectory, editing = {}, aspectRatio = "9:16", retryUncertain = false, render = renderVideo }) {
  let project = await readRecord(db, projectRecordId, "video_project");
  if (!project.content.script_id) throw new Error("An approved script is required before video generation");
  const script = await readRecord(db, project.content.script_id, "video_script");
  if (script.content.state !== "approved" || !script.content.review_id || script.content.truth_id !== project.content.truth_id)
    throw new Error("An approved script for this product is required");
  if (!sameScenes(project.content.scenes, script.content.script?.scenes) && !project.content.revision_review_id)
    throw new Error("Project scenes differ from the approved script");
  if (["scene_revision_required", "final_revision_required"].includes(project.content.state))
    throw new Error("Revise the project before continuing");
  if (["final_quality_check_pending", "founder_review", "ready_for_upload"].includes(project.content.state)) return project;
  const truth = await currentApprovedTruth(db, project.content.truth_id);
  const refs = truth.content.approved_assets || [];
  if (!refs.length || truth.content.product_id !== project.content.product_id) throw new Error("Product truth does not match");
  const references = await Promise.all(refs.slice(0, 6).map(async (asset) => ({
    bytes: await store.read(asset), mime_type: asset.mime_type
  })));
  async function snapshot(state, extra = {}) {
    const old = project;
    project = await record(db, "video_project", old.title || "Video project", {
      ...old.content, ...extra, state, previous_id: old.id, version: old.content.version + 1
    }, [{ table: "company_memory", id: old.id }]);
  }
  const clips = [...(project.content.clips || [])];
  if (["video_generation", "failed"].includes(project.content.state) && !retryUncertain)
    throw new Error("Check the previous provider request before explicitly retrying");
  try {
    for (let i = 0; i < project.content.scenes.length; i++) {
      const scene = project.content.scenes[i];
      const existing = clips.find((clip) => clip.scene === i);
      if (existing) {
        if (!existing.review?.approved || !existing.review?.review_id) {
          if (project.content.state === "generation_quality_check_pending") return project;
          await snapshot("generation_quality_check_pending", { clips }); return project;
        }
        await snapshot("generation_quality_check", { clips });
        continue;
      }
      await permitUsage(authorizeUsage, { kind: "video", projectId: project.content.project_id, scene: i });
      await snapshot("video_generation", { current_scene: i, clips });
      const prompt = "Product reference: " + JSON.stringify(truth.content.facts || {}) +
        ". Scene direction: " + scene.visual_direction + ". Preserve the referenced garment, artwork and colours. Do not invent branding.";
      const result = await provider.generate({ prompt, references, aspectRatio });
      const asset = await store.put(result.bytes, result.mimeType);
      const review = { approved: false, notes: ["Visual review is required"] };
      clips.push({ scene: i, asset, review, duration_seconds: scene.duration_seconds });
      await snapshot("generation_quality_check_pending", { clips });
      await usageRecord(db, project.content.project_id, "video", result);
      return project;
    }
    if (!workDirectory) { await snapshot("editor_handoff", { clips }); return project; }
    await mkdir(workDirectory, { recursive: true });
    const folder = await mkdtemp(join(resolve(workDirectory), "rd-video-"));
    const manifest = {
      clips: clips.map((clip) => ({ path: store.path(clip.asset), duration: clip.duration_seconds,
        transition: project.content.scenes[clip.scene]?.transition || "cut" })),
      transitionSeconds: editing.transitionSeconds ?? 0.25, captionMode: editing.captionMode || "burn",
      output: join(folder, "final.mp4"), width: aspectRatio === "9:16" ? 1080 : 1920,
      height: aspectRatio === "9:16" ? 1920 : 1080
    };
    const subtitles = sceneSubtitles(project.content.scenes);
    if (subtitles) {
      manifest.captions = join(folder, "captions.srt");
      await writeFile(manifest.captions, subtitles, { flag: "wx" });
    }
    if (editing.voiceover) manifest.voiceover = resolve(editing.voiceover);
    if (editing.music) { manifest.music = resolve(editing.music); manifest.musicVolume = editing.musicVolume ?? 0.2; }
    if (editing.approvedLogo) manifest.approvedLogo = store.path(editing.approvedLogo);
    const manifestPath = join(folder, "render.json");
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2), { flag: "wx" });
    await snapshot("cinematic_editing", { clips });
    const renderReport = await render(manifestPath);
    const finalAsset = await store.put(await readFile(renderReport.output), "video/mp4");
    await snapshot(renderReport.durationWithinTolerance ? "final_quality_check_pending" : "final_revision_required",
      { clips, final_asset: finalAsset, render_report: renderReport, final_review: { approved: false, notes: ["Final review is required"] } });
    return project;
  } catch (error) {
    await snapshot("failed", { clips, error: String(error.message || error), retry_note: "Review provider status before retrying a paid request." });
    throw error;
  }
}

export async function createVideoProjectFromScript({ db, scriptId, previousId = null }) {
  const row = await readRecord(db, scriptId, "video_script");
  const script = row.content;
  if (script.state !== "approved" || !script.review_id || !script.truth_id || !script.script?.scenes?.length)
    throw new Error("A reviewed and approved script is required");
  return createVideoProject({ db, truthId: script.truth_id, objective: script.objective,
    audience: script.audience, platform: script.platform, scenes: script.script.scenes, scriptId, previousId });
}

export async function videoDeliveryPackage({ db, store, projectRecordId }) {
  const project = await readRecord(db, projectRecordId, "video_project");
  if (project.content.state !== "ready_for_upload" || !project.content.final_asset || !project.content.final_review?.review_id)
    throw new Error("A rendered project awaiting founder review is required");
  const truth = await currentApprovedTruth(db, project.content.truth_id);
  if (truth.content.product_id !== project.content.product_id) throw new Error("Delivery product does not match");
  const asset = project.content.final_asset;
  await store.read(asset);
  const script = project.content.script_id ? (await readRecord(db, project.content.script_id, "video_script")).content.script : null;
  return { project_id: project.content.project_id, version: project.content.version, state: "ready_for_upload",
    final_asset: asset, script: script || null, caption: script?.caption || null, hashtags: script?.hashtags || [],
    technical_report: project.content.render_report || null, quality_review: project.content.final_review || null };
}

export async function exportVideoDelivery({ db, store, projectRecordId, directory }) {
  if (!directory) throw new Error("Delivery directory is required");
  const packageData = await videoDeliveryPackage({ db, store, projectRecordId });
  const bytes = await store.read(packageData.final_asset);
  await mkdir(resolve(directory), { recursive: true });
  const folder = await mkdtemp(join(resolve(directory), "rd-delivery-"));
  const videoPath = join(folder, "final.mp4");
  await writeFile(videoPath, bytes, { flag: "wx" });
  await writeFile(join(folder, "package.json"), JSON.stringify(packageData, null, 2), { flag: "wx" });
  return { directory: folder, video: videoPath, package: packageData };
}

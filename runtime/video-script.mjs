import { currentApprovedTruth } from "./studio-review.mjs";
// Business script and storyboard preparation. No provider call occurs without an explicit caller authorization.
const schema = {
  type: "object", additionalProperties: false,
  properties: {
    concept: { type: "string" }, caption: { type: "string" }, hashtags: { type: "array", items: { type: "string" } },
    scenes: { type: "array", items: { type: "object", additionalProperties: false,
      properties: {
        visual_direction: { type: "string" }, voiceover: { type: "string" }, onscreen_text: { type: "string" },
        transition: { type: "string", enum: ["cut", "fade"] }, duration_seconds: { type: "number" }
      },
      required: ["visual_direction", "voiceover", "onscreen_text", "transition", "duration_seconds"]
    } }
  },
  required: ["concept", "caption", "hashtags", "scenes"]
};
function checked(result) {
  if (result.error) throw new Error(result.error.message || "Database request failed");
  return result.data;
}
export async function prepareVideoScript({ db, provider, authorizeUsage, truthId, objective, audience, platform, voiceLanguage = "Hindi", screenLanguage = "English" }) {
  if (![objective, audience, platform].every(x => typeof x === "string" && x.trim())) throw new Error("Objective, audience and platform are required");
  const truth = await currentApprovedTruth(db, truthId);
  if (!truth?.content?.product_id || !truth.content.approved_assets?.length) throw new Error("Approved product truth and assets are required");
  if (typeof authorizeUsage !== "function" || await authorizeUsage({ kind: "text", truthId }) !== true) throw new Error("Text generation requires authorization");
  const result = await provider.generate({
    name: "video_script", schema,
    instructions: "Create an original premium RD CLOTH advertising script and storyboard. Use only verified product facts and approved claims supplied in the input. Do not invent offers, specifications or guarantees. Match the requested languages and platform. Provide one to ten scenes, each lasting 1 to 15 seconds. Use cut or fade for the outgoing transition.",
    input: JSON.stringify({ product: truth.content, sources: truth.source_refs, objective, audience, platform, voiceLanguage, screenLanguage })
  });
  const script = JSON.parse(result.text);
  if (!Array.isArray(script.scenes) || !script.scenes.length || script.scenes.length > 10 ||
      script.scenes.some(s => !s.visual_direction?.trim() || !Number.isFinite(s.duration_seconds) || s.duration_seconds < 1 || s.duration_seconds > 15 || !["cut", "fade"].includes(s.transition)))
    throw new Error("Generated scenes are invalid");
  const row = checked(await db.from("company_memory").insert({
    category: "video_script", title: "Video script for " + truth.content.product_id,
    content: { truth_id: truthId, product_id: truth.content.product_id, objective, audience, platform, script, state: "review_required", provider: result.provider, model: result.model, usage: result.usage },
    source_refs: [{ table: "company_memory", id: truthId }]
  }).select("id,content,created_at").single());
  return row;
}

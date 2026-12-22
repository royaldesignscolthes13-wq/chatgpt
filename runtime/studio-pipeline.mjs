import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { requestStudioReview, applyStudioReview, reviseStudioProject, exportStudioReview } from "./studio-review.mjs";
import { localAssetStore, produceVideo } from "./studio-workflow.mjs";

const args = process.argv.slice(2);
const option = flag => { const i = args.indexOf(flag); return i < 0 ? undefined : args[i + 1]; };
const [command, input] = args;
const modulePath = option("--clients"), assets = option("--assets");
if (!["request", "apply", "revise", "produce", "export"].includes(command) || !input || !modulePath || !assets) {
  console.error("Usage: node runtime/studio-pipeline.mjs <request|apply|revise|produce|export> <input.json> --clients <module> --assets <directory> [--allow-video-usage --work-dir <directory>] [--review-dir <directory>]");
  process.exitCode = 1;
} else {
  try {
    const clients = await import(pathToFileURL(resolve(modulePath)).href);
    if (!clients.db) throw new Error("Client module must export db");
    const data = JSON.parse(await readFile(resolve(input), "utf8"));
    const store = localAssetStore(assets);
    let result;
    if (command === "request") result = await requestStudioReview({ db: clients.db, store,
      kind: data.kind, recordId: data.recordId, scene: data.scene, assets: data.assets, employeeId: data.employeeId });
    if (command === "apply") result = await applyStudioReview({ db: clients.db, store, requestId: data.requestId });
    if (command === "export") result = await exportStudioReview({ db: clients.db, store, requestId: data.requestId, directory: option("--review-dir") });
    if (command === "revise") result = await reviseStudioProject({ db: clients.db, projectRecordId: data.projectRecordId,
      scene: data.scene, visualDirection: data.visualDirection, notes: data.notes });
    if (command === "produce") {
      if (!args.includes("--allow-video-usage") || !clients.videoProvider || typeof clients.authorizeVideoUsage !== "function")
        throw new Error("A configured video provider and explicit usage authorization are required");
      const workDirectory = option("--work-dir");
      result = await produceVideo({ db: clients.db, store, provider: clients.videoProvider,
        authorizeUsage: clients.authorizeVideoUsage, projectRecordId: data.projectRecordId,
        workDirectory, editing: data.editing || {}, aspectRatio: data.aspectRatio || "9:16" });
    }
    console.log(JSON.stringify(result, null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}

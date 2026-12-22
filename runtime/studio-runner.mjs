import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { saveProductTruthDraft, createVideoProjectFromScript, videoDeliveryPackage, exportVideoDelivery, localAssetStore } from "./studio-workflow.mjs";
import { prepareVideoScript } from "./video-script.mjs";

const args = process.argv.slice(2);
const option = flag => { const i = args.indexOf(flag); return i < 0 ? undefined : args[i + 1]; };
const command = args[0], input = args[1], modulePath = option("--clients");
if (!["truth-draft", "script", "project", "delivery"].includes(command) || !input || !modulePath) {
  console.error("Usage: node runtime/studio-runner.mjs <truth-draft|script|project|delivery> <input.json> --clients <module> [--allow-model-usage] [--assets <directory>]");
  process.exitCode = 1;
} else {
  try {
    if (command === "script" && !args.includes("--allow-model-usage")) throw new Error("Script generation requires explicit model usage");
    const clients = await import(pathToFileURL(resolve(modulePath)).href);
    if (!clients.db) throw new Error("Client module must export db");
    const data = JSON.parse(await readFile(resolve(input), "utf8"));
    let result;
    if (command === "truth-draft") result = await saveProductTruthDraft({ db: clients.db, productId: data.productId,
      facts: data.facts, sourceRefs: data.sourceRefs, previousId: data.previousId });
    if (command === "script") {
      if (!clients.ai?.generate) throw new Error("Client module must export a text provider as ai");
      result = await prepareVideoScript({ db: clients.db, provider: clients.ai, authorizeUsage: async () => true,
        truthId: data.truthId, objective: data.objective, audience: data.audience, platform: data.platform,
        voiceLanguage: data.voiceLanguage, screenLanguage: data.screenLanguage });
    }
    if (command === "project") result = await createVideoProjectFromScript({ db: clients.db, scriptId: data.scriptId, previousId: data.previousId });
    if (command === "delivery") {
      const directory = option("--assets");
      if (!directory) throw new Error("An asset directory is required");
      const store = localAssetStore(directory);
      const output = option("--output");
      result = output ? await exportVideoDelivery({ db: clients.db, store, projectRecordId: data.projectRecordId, directory: output })
        : await videoDeliveryPackage({ db: clients.db, store, projectRecordId: data.projectRecordId });
    }
    console.log(JSON.stringify(result, null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}

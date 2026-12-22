import { readFile, writeFile } from "node:fs/promises";
import { shopifyExport, metaInsightsExport } from "./provider-exports.mjs";
import { prepareImport } from "./business-import.mjs";

const [kind, input, output] = process.argv.slice(2);
if (!["shopify", "meta"].includes(kind) || !input || !output) {
  console.error("Usage: node runtime/convert-provider-export.mjs <shopify|meta> <input.json> <output.json>");
  process.exitCode = 1;
} else {
  try {
    const data = JSON.parse(await readFile(input, "utf8"));
    const document = kind === "shopify" ? shopifyExport(data) : metaInsightsExport(data);
    prepareImport(document);
    await writeFile(output, JSON.stringify(document, null, 2) + "\n", { flag: "wx" });
    console.log("Prepared " + document.records.length + " records");
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}

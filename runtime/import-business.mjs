import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { prepareImport, applyImport } from "./business-import.mjs";

const args = process.argv.slice(2);
const file = args[0];
if (!file || file.startsWith("--")) {
  console.error("Usage: node runtime/import-business.mjs <file.json> [--apply --clients <module>]");
  process.exitCode = 1;
} else {
  try {
    const prepared = prepareImport(JSON.parse(await readFile(resolve(file), "utf8")));
    if (!args.includes("--apply")) {
      console.log(JSON.stringify({ mode: "dry-run", records: prepared.map(({ table, key, row }) => ({ table, key, id: row.id })) }, null, 2));
    } else {
      const index = args.indexOf("--clients");
      if (index < 0 || !args[index + 1]) throw new Error("A client module is required for apply");
      const { db } = await import(pathToFileURL(resolve(args[index + 1])).href);
      if (!db) throw new Error("Client module must export db");
      const result = await applyImport(db, prepared);
      console.log(JSON.stringify(result, null, 2));
      if (result.failed) process.exitCode = 1;
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

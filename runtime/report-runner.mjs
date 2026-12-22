import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { scheduleReports, processReportJob } from "./report-worker.mjs";

const args = process.argv.slice(2);
const clientsIndex = args.indexOf("--clients");
const path = clientsIndex >= 0 ? args[clientsIndex + 1] : null;
const mode = args[0];
if (!path || !["schedule", "work-once"].includes(mode)) {
  console.error("Usage: node runtime/report-runner.mjs <schedule|work-once> --clients <module> [--allow-model-usage]");
  process.exit(1);
}
if (mode === "work-once" && !args.includes("--allow-model-usage")) {
  console.error("Explicit model usage authorization is required.");
  process.exit(1);
}
const clients = await import(pathToFileURL(resolve(path)).href);
if (!clients.db) throw new Error("Client module must export db");
if (mode === "schedule") {
  console.log(JSON.stringify(await scheduleReports({ db: clients.db, settings: clients.reportSettings || {} })));
} else {
  if (!clients.ai) throw new Error("Client module must export ai");
  console.log(JSON.stringify(await processReportJob({ ...clients, allowModelUsage: true })));
}

import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { runReportWorker } from "./continuous-report-worker.mjs";

const args = process.argv.slice(2);
const value = flag => { const i = args.indexOf(flag); return i < 0 ? undefined : args[i + 1]; };
const modulePath = value("--clients");
if (!modulePath || !args.includes("--allow-model-usage")) {
  console.error("Usage: node runtime/run-report-worker.mjs --clients <module> --allow-model-usage [--once] [--interval-ms 60000] [--max-jobs 1] [--catch-up-days 0]");
  process.exitCode = 1;
} else {
  const clients = await import(pathToFileURL(resolve(modulePath)).href);
  const controller = new AbortController();
  process.once("SIGINT", () => controller.abort());
  process.once("SIGTERM", () => controller.abort());
  await runReportWorker({
    clients, signal: controller.signal, allowModelUsage: true, once: args.includes("--once"),
    intervalMs: Number(value("--interval-ms") ?? 60000),
    maxJobsPerCycle: Number(value("--max-jobs") ?? 1),
    catchUpDays: Number(value("--catch-up-days") ?? 0),
    onEvent: event => console.log(JSON.stringify({ time: new Date().toISOString(), ...event }))
  });
}

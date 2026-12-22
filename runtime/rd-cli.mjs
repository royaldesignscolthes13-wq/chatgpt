import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { runCompanyRequest, generatePeriodReports } from "./company-workforce.mjs";

const args = process.argv.slice(2);
function option(name) {
  const i = args.indexOf(name);
  return i < 0 ? null : args[i + 1];
}
function removeOption(name) {
  const i = args.indexOf(name);
  if (i >= 0) args.splice(i, 2);
}
const clientsPath = option("--clients");
const conversation = option("--conversation");
const allow = args.includes("--allow-model-spend");
removeOption("--clients");
removeOption("--conversation");
if (allow) args.splice(args.indexOf("--allow-model-spend"), 1);
if (!clientsPath || !allow) {
  console.error("Usage: node runtime/rd-cli.mjs --clients <module> --allow-model-spend [--conversation <uuid>] chat | report <daily|weekly|monthly> <start> <end>");
  process.exit(1);
}
const clients = await import(pathToFileURL(resolve(clientsPath)).href);
if (!clients.db || !clients.ai || !clients.model) throw new Error("The client module must export db, ai and model");
if (args[0] === "report") {
  const result = await generatePeriodReports({ ...clients, kind: args[1], start: args[2], end: args[3] });
  console.log(JSON.stringify(result, null, 2));
} else if (args[0] === "chat") {
  const terminal = createInterface({ input: stdin, output: stdout });
  let conversationId = conversation || crypto.randomUUID();
  console.log("Conversation " + conversationId + ". Type /quit to finish.");
  try {
    while (true) {
      const message = await terminal.question("Founder > ");
      if (message.trim() === "/quit") break;
      if (!message.trim()) continue;
      try {
        const result = await runCompanyRequest({ ...clients, message, conversationId });
        conversationId = result.conversationId;
        console.log(result.employee + " > " + result.answer);
      } catch (error) { console.error("Request failed: " + error.message); }
    }
  } finally { terminal.close(); }
} else {
  throw new Error("Choose chat or report");
}

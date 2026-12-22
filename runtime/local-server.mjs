import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { createBusinessBackend } from "./business-backend.mjs";
import { businessHttpAdapter } from "./business-http.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const files = new Map([
  ["/", ["index.html", "text/html"]],
  ["/index.html", ["index.html", "text/html"]],
  ["/dashboard.html", ["dashboard.html", "text/html"]],
  ...["styles.css", "dashboard.js", "business-views.js", "business-chat.js", "employee-activity.js", "auth.js", "login.js", "supabase-config.js"].map(name =>
    ["/assets/" + name, ["assets/" + name, name.endsWith(".css") ? "text/css" : "text/javascript"]])
]);

// Local development host. Supply an initialized client module.
export function createLocalBusinessServer(clients) {
  const adapter = businessHttpAdapter(createBusinessBackend(clients), { allowModelUsage: clients.allowModelUsage === true });
  return createServer(async (req, res) => {
    try {
      if (await adapter(req, res)) return;
      const path = new URL(req.url || "/", "http://localhost").pathname;
      const file = files.get(path);
      if (req.method !== "GET" || !file) { res.writeHead(404); res.end("Not found"); return; }
      const data = await readFile(resolve(root, file[0]));
      res.writeHead(200, { "Content-Type": file[1] + "; charset=utf-8" });
      res.end(data);
    } catch {
      if (!res.headersSent) res.writeHead(500);
      res.end("Request could not be completed");
    }
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const index = process.argv.indexOf("--clients");
  if (index < 0 || !process.argv[index + 1]) {
    console.error("Usage: node runtime/local-server.mjs --clients <module>");
    process.exit(1);
  }
  const clients = await import(pathToFileURL(resolve(process.argv[index + 1])).href);
  const server = createLocalBusinessServer(clients);
  const port = Number(process.env.PORT || 3000);
  server.listen(port, "127.0.0.1", () => console.log("Local RD CLOTH workspace: http://127.0.0.1:" + port));
}

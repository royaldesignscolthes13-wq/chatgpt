// Read-only business route dispatcher. The application host supplies the business backend.
export async function businessRoute(backend, method, url) {
  const parsed = new URL(url, "http://localhost");
  if (method !== "GET") return { status: 405, body: { error: "Method not supported" } };
  const routes = {
    "/api/business/employees": () => backend.employees(),
    "/api/business/tasks": () => backend.tasks(),
    "/api/business/reports": () => backend.reports(parsed.searchParams.get("kind") || "daily"),
    "/api/business/studio": () => backend.studio(parsed.searchParams.get("kind") || "creative"),
    "/api/business/approvals": () => backend.approvals()
  };
  const run = routes[parsed.pathname];
  if (!run) return { status: 404, body: { error: "Business route not found" } };
  try { return { status: 200, body: { records: await run() } }; }
  catch { return { status: 500, body: { error: "Business data could not be loaded" } }; }
}

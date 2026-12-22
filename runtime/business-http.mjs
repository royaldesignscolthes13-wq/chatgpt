import { businessRoute } from "./business-routes.mjs";

// Mount this adapter in the application host after its request handling is configured.
// It does not start a listener or initialize external clients.
export function businessHttpAdapter(backend) {
  return async function handleBusinessHttp(request, response) {
    const url = new URL(request.url || "/", "http://localhost");
    if (!url.pathname.startsWith("/api/business/")) return false;
    const result = await businessRoute(backend, request.method, request.url);
    response.writeHead(result.status, { "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify(result.body));
    return true;
  };
}

import { businessRoute } from "./business-routes.mjs";

// Mount this adapter in the application host after its request handling is configured.
// It does not start a listener or initialize external clients.
export function businessHttpAdapter(backend, { allowModelUsage = false } = {}) {
  return async function handleBusinessHttp(request, response) {
    const url = new URL(request.url || "/", "http://localhost");
    if (!url.pathname.startsWith("/api/business/")) return false;
    if (url.pathname === "/api/business/studio-asset" && request.method === "GET") {
      try {
        const index = Number(url.searchParams.get("index") || "0");
        const asset = await backend.studioAsset(url.searchParams.get("requestId"), index);
        response.writeHead(200, { "Content-Type": asset.mimeType, "Content-Length": asset.bytes.length });
        response.end(asset.bytes);
      } catch {
        response.writeHead(404, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ error: "Review asset is unavailable" }));
      }
      return true;
    }
    let result;
    if (url.pathname === "/api/business/request" && request.method === "POST") {
      if (!allowModelUsage) {
        result = { status: 503, body: { error: "Model usage is not enabled on this host" } };
      } else {
        try {
          let body = "";
          for await (const chunk of request) {
            body += chunk.toString();
            if (body.length > 16000) throw new Error("Request too large");
          }
          const input = JSON.parse(body);
          if (typeof input.message !== "string" || !input.message.trim()) throw new Error("Message required");
          const answer = await backend.request({ message: input.message, employeeSlug: input.employeeSlug || undefined,
            conversationId: input.conversationId || undefined, allowModelUsage: true });
          result = { status: 200, body: answer };
        } catch {
          result = { status: 400, body: { error: "Business request could not be completed" } };
        }
      }
    } else {
      result = await businessRoute(backend, request.method, request.url);
    }
    response.writeHead(result.status, { "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify(result.body));
    return true;
  };
}

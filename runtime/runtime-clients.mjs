import { openRouterTextProvider } from "./openrouter-text.mjs";

// Compose the shared runtime from already initialized service clients.
export function createRuntimeClients({ db, openRouterClient, assetStore, model = "z-ai/glm-5.3:free", onUsage = async () => {}, allowModelUsage = false }) {
  if (!db || !openRouterClient?.chat?.completions) throw new Error("Database and OpenRouter clients are required");
  return {
    db, model, assetStore,
    ai: openRouterTextProvider(openRouterClient, model, onUsage),
    allowModelUsage: allowModelUsage === true
  };
}

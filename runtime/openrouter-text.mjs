// OpenRouter text adapter. Supply an initialized OpenAI-compatible client.
export function openRouterTextProvider(client, model = "z-ai/glm-5.3:free", onUsage = async () => {}) {
  return {
    async generate({ instructions, input, schema, name = "business_output" }) {
      const response = await client.chat.completions.create({
        model,
        messages: [
          { role: "system", content: instructions },
          { role: "user", content: input }
        ],
        ...(schema ? { response_format: { type: "json_schema", json_schema: { name, strict: true, schema } } } : {})
      });
      const choice = response.choices?.[0];
      if (!choice?.message?.content?.trim()) throw new Error("Text provider returned no answer");
      if (choice.finish_reason === "length") throw new Error("Text response was truncated");
      const text = choice.message.content;
      if (schema) JSON.parse(text);
      const usage = response.usage || null;
      await onUsage({ provider: "openrouter", model, usage });
      return { text, usage, provider: "openrouter", model };
    }
  };
}

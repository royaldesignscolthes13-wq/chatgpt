// Text generation adapters for the RD CLOTH business runtime.
export function openAITextProvider(client, model, onUsage = async () => {}) {
  return {
    async generate({ instructions, input, schema, name = "business_output" }) {
      const response = await client.responses.create({
        model, instructions, input, max_output_tokens: 1800, store: false,
        ...(schema ? { text: { format: { type: "json_schema", name, strict: true, schema } } } : {})
      });
      if (response.status && response.status !== "completed") throw new Error("Text generation did not complete");
      const text = response.output_text || (response.output || []).flatMap(x => x.content || [])
        .filter(x => x.type === "output_text").map(x => x.text || "").join("\n");
      if (!text.trim()) throw new Error("Text provider returned no text");
      const usage = response.usage || null;
      await onUsage({ provider: "openai", model, usage });
      return { text, usage, provider: "openai", model };
    }
  };
}
export function geminiTextProvider(client, model, onUsage = async () => {}) {
  return {
    async generate({ instructions, input, schema }) {
      const response = await client.models.generateContent({
        model, contents: input,
        config: { systemInstruction: instructions, maxOutputTokens: 1800,
          ...(schema ? { responseMimeType: "application/json", responseJsonSchema: schema } : {}) }
      });
      const text = typeof response.text === "function" ? response.text() : response.text;
      if (!text?.trim()) throw new Error("Text provider returned no text");
      const usage = response.usageMetadata || null;
      await onUsage({ provider: "gemini", model, usage });
      return { text, usage, provider: "gemini", model };
    }
  };
}

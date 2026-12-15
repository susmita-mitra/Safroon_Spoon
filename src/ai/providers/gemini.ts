import { GoogleGenAI } from "@google/genai";
import type { AiProvider } from "../types";
import { ProviderError } from "./errors";

export { ProviderError };

/**
 * Gemini provider (Google AI Studio key). JSON-mode generation with a JSON Schema,
 * a hard timeout (abort signal + race, so a hung socket can never hold a request),
 * and token counts for the run log. Throws ProviderError; the orchestrator falls back.
 * Only redacted text reaches this module (see guardrails.redactPii / quoteData).
 */

export function createGeminiProvider(apiKey: string, model: string): AiProvider {
  const client = new GoogleGenAI({ apiKey });
  return {
    name: "gemini",
    model,
    async generateJson({ system, contents, schema, timeoutMs }) {
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new ProviderError("timeout", `Gemini did not answer within ${timeoutMs} ms`));
        }, timeoutMs);
      });
      try {
        const res = await Promise.race([
          client.models.generateContent({
            model,
            contents: contents.map((c) => ({ role: c.role === "assistant" ? "model" : "user", parts: [{ text: c.content }] })),
            config: {
              systemInstruction: system,
              responseMimeType: "application/json",
              responseJsonSchema: schema,
              temperature: 0.4,
              maxOutputTokens: 1024,
              abortSignal: controller.signal,
            },
          }),
          timeout,
        ]);
        const text = res.text;
        if (!text) throw new ProviderError("invalid_output", "empty response");
        let json: unknown;
        try {
          json = JSON.parse(text);
        } catch {
          throw new ProviderError("invalid_output", "response is not JSON");
        }
        return {
          json,
          inputTokens: res.usageMetadata?.promptTokenCount ?? null,
          outputTokens: res.usageMetadata?.candidatesTokenCount ?? null,
        };
      } catch (e) {
        if (e instanceof ProviderError) throw e;
        // Never surface provider messages to users (they can echo request details).
        throw new ProviderError(controller.signal.aborted ? "timeout" : "provider_error", e instanceof Error ? e.name : "error");
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

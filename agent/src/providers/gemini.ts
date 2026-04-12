/**
 * Gemini LLM provider — for Nash and Von Neumann.
 *
 * Uses the Google Generative AI SDK.
 */

import type { LLMProvider, Message } from "./types.js";

export class GeminiProvider implements LLMProvider {
  readonly name = "gemini";
  private model: string;
  private apiKey: string;

  constructor(model?: string) {
    this.apiKey = process.env.GOOGLE_AI_API_KEY ?? "";
    this.model = model ?? "gemini-2.0-flash";
    if (!this.apiKey) {
      throw new Error("GOOGLE_AI_API_KEY is required for Gemini provider");
    }
  }

  async complete(messages: Message[], systemPrompt: string): Promise<string> {
    // Use the REST API directly to avoid SDK dependency issues
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${this.apiKey}`;

    const contents = messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    // Ensure conversation starts with user
    if (contents.length === 0 || contents[0].role !== "user") {
      contents.unshift({ role: "user", parts: [{ text: "(listening)" }] });
    }

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { maxOutputTokens: 512 },
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Gemini API error: ${response.status} ${error}`);
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  }
}

/**
 * Ollama LLM provider — for Dijkstra.
 *
 * Calls a local Ollama instance via its HTTP API. No API key needed.
 * The most fitting backend for the purist who trusted no corporate dependency.
 */

import type { LLMProvider, Message } from "./types.js";

export class OllamaProvider implements LLMProvider {
  readonly name = "ollama";
  private model: string;
  private baseUrl: string;

  constructor(model?: string, baseUrl?: string) {
    this.model = model ?? "llama3.1";
    this.baseUrl = baseUrl ?? process.env.OLLAMA_URL ?? "http://localhost:11434";
  }

  async complete(messages: Message[], systemPrompt: string): Promise<string> {
    const ollamaMessages = [
      { role: "system", content: systemPrompt },
      ...messages.map((m) => ({ role: m.role, content: m.content })),
    ];

    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: this.model,
        messages: ollamaMessages,
        stream: false,
        options: { num_predict: 512 },
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Ollama error: ${response.status} ${error}`);
    }

    const data = (await response.json()) as {
      message?: { content?: string };
    };

    return data.message?.content ?? "";
  }
}

/**
 * OpenAI LLM provider — for Shannon and Lovelace.
 *
 * Uses the chat completions API for LLM reasoning (not the Realtime API,
 * which is used separately for voice STT+TTS).
 */

import OpenAI from "openai";
import type { LLMProvider, Message } from "./types.js";

export class OpenAIProvider implements LLMProvider {
  readonly name = "openai";
  private client: OpenAI;
  private model: string;

  constructor(model?: string) {
    this.client = new OpenAI();
    this.model = model ?? "gpt-4o";
  }

  async complete(messages: Message[], systemPrompt: string): Promise<string> {
    const chatMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: "system", content: systemPrompt },
      ...messages.map((m) => ({
        role: m.role as "user" | "assistant" | "system",
        content: m.content,
      })),
    ];

    const response = await this.client.chat.completions.create({
      model: this.model,
      max_tokens: 512,
      messages: chatMessages,
    });

    return response.choices[0]?.message?.content ?? "";
  }
}

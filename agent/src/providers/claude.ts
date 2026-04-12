/**
 * Claude LLM provider — for Turing, Godel, and Wiener.
 */

import Anthropic from "@anthropic-ai/sdk";
import type { LLMProvider, Message } from "./types.js";

export class ClaudeProvider implements LLMProvider {
  readonly name = "claude";
  private client: Anthropic;
  private model: string;

  constructor(model?: string) {
    this.client = new Anthropic();
    this.model = model ?? "claude-sonnet-4-20250514";
  }

  async complete(messages: Message[], systemPrompt: string): Promise<string> {
    // Separate system messages from conversation messages
    const conversationMessages = messages
      .filter((m) => m.role !== "system")
      .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

    // Ensure conversation starts with a user message (Anthropic requirement)
    if (conversationMessages.length === 0 || conversationMessages[0].role !== "user") {
      conversationMessages.unshift({ role: "user", content: "(listening)" });
    }

    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: 512,
      system: systemPrompt,
      messages: conversationMessages,
    });

    const block = response.content[0];
    return block?.type === "text" ? block.text : "";
  }
}

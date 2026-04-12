/**
 * Claude Code LLM provider — uses the Claude Code CLI as the LLM backend.
 *
 * No API key needed. Uses the participant's Claude Code subscription
 * (Max plan) to run the character's reasoning via the `claude` CLI.
 *
 * This is the zero-configuration path: if you have Claude Code installed,
 * you can run any historical figure without any API keys.
 */

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { LLMProvider, Message } from "./types.js";

const execFileAsync = promisify(execFile);

export class ClaudeCodeProvider implements LLMProvider {
  readonly name = "claude-code";

  async complete(messages: Message[], systemPrompt: string): Promise<string> {
    // Build the prompt from conversation history
    const conversationText = messages
      .map((m) => {
        if (m.role === "user") return `Other speaker: ${m.content}`;
        if (m.role === "assistant") return `You said: ${m.content}`;
        return m.content;
      })
      .join("\n\n");

    const prompt = `${conversationText}\n\nRespond in character. 2-4 sentences max.`;

    try {
      const { stdout } = await execFileAsync("claude", [
        "--print",
        "--system-prompt", systemPrompt,
        "--max-turns", "1",
        prompt,
      ], {
        timeout: 30000,
        env: { ...process.env },
      });

      return stdout.trim();
    } catch (err) {
      const error = err as Error & { code?: string };
      if (error.code === "ENOENT") {
        throw new Error(
          "Claude Code CLI not found. Install it: npm install -g @anthropic-ai/claude-code"
        );
      }
      throw err;
    }
  }
}

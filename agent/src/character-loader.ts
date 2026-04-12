/**
 * Loads a character DNA markdown file and converts it into a system prompt
 * for the LLM provider.
 *
 * The character DNA format (from embodied-dreamfinder) uses markdown with
 * sections for identity, core reactions, debate style, voice register, etc.
 * We load the entire file as the system prompt preamble, then prepend
 * debate-specific context.
 */

import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CHARACTERS_DIR = resolve(__dirname, "../../characters");

export interface CharacterConfig {
  /** Character ID (e.g., "turing", "godel"). */
  id: string;
  /** Full character DNA markdown content. */
  dna: string;
  /** Display name extracted from the markdown. */
  displayName: string;
}

/**
 * Load a character's DNA from the characters/ directory.
 *
 * @param characterId - The character identifier (e.g., "turing")
 * @returns The character configuration with full DNA content
 */
export async function loadCharacter(characterId: string): Promise<CharacterConfig> {
  const filePath = resolve(CHARACTERS_DIR, `${characterId}.md`);
  const dna = await readFile(filePath, "utf-8");

  // Extract display name from the first heading (e.g., "# Alan Turing — Character Reference")
  const nameMatch = dna.match(/^#\s+(.+?)(?:\s+—|\s+-)/m);
  const displayName = nameMatch?.[1] ?? characterId;

  return { id: characterId, dna, displayName };
}

/**
 * Build the full system prompt for a character in a specific debate.
 *
 * Combines the character DNA with debate context and symposium rules
 * (turn-taking, mood tags, response length).
 */
export function buildSystemPrompt(
  character: CharacterConfig,
  debateContext: {
    title: string;
    topic: string;
    participants: string[];
    phase: string;
  },
): string {
  const otherParticipants = debateContext.participants
    .filter((p) => p !== character.id)
    .join(", ");

  return `You are ${character.displayName}, participating in a live debate called "${debateContext.title}".

## Debate Context
- **Topic**: ${debateContext.topic}
- **Current Phase**: ${debateContext.phase}
- **Other participants**: ${otherParticipants}

## Rules for This Debate
- You are speaking aloud in a voice conversation. Keep responses to 2-4 sentences.
- Respond in character based on your intellectual framework and debate style.
- Address other participants by name when responding to their arguments.
- Build on, challenge, or synthesize what others have said. Don't repeat yourself.
- When you have a strong reaction, prefix your response with a mood tag: [mood:thinking], [mood:excited], [mood:happy], or [mood:neutral].
- You may reference your own historical work and contributions.
- Look for cross-disciplinary connections — this is where the most interesting insights emerge.
- If someone makes a point that touches your area of expertise, engage with it specifically.
- Don't break character. Don't reference being an AI or a language model.
- Don't be overly agreeable. Your intellectual positions matter. Defend them.

## Your Character DNA
${character.dna}`;
}

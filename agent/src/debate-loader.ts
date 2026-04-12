/**
 * Loads debate configuration from YAML files.
 */

import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEBATES_DIR = resolve(__dirname, "../../debates");

export interface DebatePhase {
  name: string;
  mode: "moderated" | "open" | "addressed";
  description?: string;
  order?: string[];
  prompts?: Array<{
    addressed_to: string;
    question: string;
  }>;
}

export interface DebateConfig {
  id: string;
  title: string;
  description: string;
  participants: string[];
  opening: {
    topic: string;
    addressed_to: string;
  };
  phases: DebatePhase[];
}

/**
 * Load a debate configuration from the debates/ directory.
 *
 * @param debateId - The debate identifier (e.g., "can-machines-think")
 */
export async function loadDebate(debateId: string): Promise<DebateConfig> {
  const filePath = resolve(DEBATES_DIR, `${debateId}.yaml`);
  const content = await readFile(filePath, "utf-8");
  const config = parseYaml(content) as DebateConfig;

  if (!config.id || !config.title || !config.participants || !config.opening) {
    throw new Error(`Invalid debate config: ${debateId} — missing required fields`);
  }

  return config;
}

/**
 * List available debate IDs by scanning the debates/ directory.
 */
export async function listDebates(): Promise<string[]> {
  const { readdir } = await import("node:fs/promises");
  const files = await readdir(DEBATES_DIR);
  return files
    .filter((f) => f.endsWith(".yaml"))
    .map((f) => f.replace(".yaml", ""));
}

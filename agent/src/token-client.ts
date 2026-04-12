/**
 * Token client — fetches a LiveKit join token from a hosted token dispenser.
 *
 * In "hosted" mode, participants don't need their own LiveKit credentials.
 * They request a token from the Symposium token server, which generates
 * a short-lived JWT granting access to a specific debate room.
 *
 * The token server is hosted by the Symposium project maintainers.
 * Participants only need:
 *   1. Their character's LLM API key (or Ollama running locally)
 *   2. Network access to the token server
 */

const DEFAULT_TOKEN_SERVER = "https://symposium.imagineering.cc/api/token";

export interface TokenResponse {
  token: string;
  url: string;
  room: string;
  identity: string;
}

/**
 * Fetch a LiveKit join token from the hosted token dispenser.
 *
 * @param characterId - The character to join as (e.g., "turing")
 * @param debateId - The debate room to join (e.g., "can-machines-think")
 * @param tokenServer - URL of the token dispenser (default: hosted)
 */
export async function fetchJoinToken(
  characterId: string,
  debateId: string,
  tokenServer?: string,
): Promise<TokenResponse> {
  const url = tokenServer ?? process.env.TOKEN_SERVER ?? DEFAULT_TOKEN_SERVER;
  const params = new URLSearchParams({
    character: characterId,
    debate: debateId,
    role: "agent",
  });

  const response = await fetch(`${url}?${params}`);

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Token server error (${response.status}): ${error}`);
  }

  return (await response.json()) as TokenResponse;
}

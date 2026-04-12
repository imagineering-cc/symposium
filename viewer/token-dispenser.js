/**
 * Public token dispenser — generates LiveKit join tokens for anyone.
 *
 * This is the "hosted mode" endpoint. Deploy this alongside the viewer
 * server so that:
 *   - Viewers get tokens via /api/token (existing)
 *   - Agents get tokens via /api/agent-token (new)
 *
 * Agents call this endpoint with their character ID and debate ID.
 * They receive a short-lived JWT that lets them join the room and
 * publish audio + data. They never see the LiveKit API secret.
 *
 * Rate limiting and character reservation should be added for production.
 */

import { AccessToken } from "livekit-server-sdk";

/**
 * Register the agent token endpoint on an Express app.
 *
 * @param app - Express app instance
 */
export function registerAgentTokenEndpoint(app) {
  app.get("/api/agent-token", async (req, res) => {
    const character = req.query.character;
    const debate = req.query.debate ?? "symposium";

    if (!character) {
      return res.status(400).json({
        error: "Missing required parameter: character",
        usage: "/api/agent-token?character=turing&debate=can-machines-think",
        hint: "Any character name works — create your own character DNA in characters/",
      });
    }

    // Sanitize character ID (alphanumeric + hyphens only, max 30 chars)
    const sanitized = character.replace(/[^a-z0-9-]/gi, "").slice(0, 30).toLowerCase();
    if (!sanitized) {
      return res.status(400).json({ error: "Invalid character name" });
    }

    const room = `symposium-${debate}`;
    const identity = `symposium-${sanitized}`;

    try {
      const token = new AccessToken(
        process.env.LIVEKIT_API_KEY,
        process.env.LIVEKIT_API_SECRET,
        { identity, name: sanitized },
      );
      token.addGrant({
        room,
        roomJoin: true,
        canPublish: true,       // Agents can publish audio
        canSubscribe: true,     // Agents can hear others
        canPublishData: true,   // Agents can publish data (avatar state, transcript)
      });

      const jwt = await token.toJwt();
      res.json({
        token: jwt,
        url: process.env.LIVEKIT_URL,
        room,
        identity,
      });

      console.log(`[Token] Issued agent token for ${sanitized} in ${room}`);
    } catch (err) {
      console.error("Agent token generation error:", err);
      res.status(500).json({ error: "Failed to generate token" });
    }
  });
}

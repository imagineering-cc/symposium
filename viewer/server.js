/**
 * Viewer server — serves static files and generates LiveKit tokens
 * for the browser-based debate viewer.
 */

import "dotenv/config";
import express from "express";
import { AccessToken } from "livekit-server-sdk";
import { RoomAgentDispatch, RoomConfiguration } from "@livekit/protocol";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { registerAgentTokenEndpoint } from "./token-dispenser.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = process.env.VIEWER_PORT ?? 3002;

const app = express();
app.use(express.static(__dirname));
app.use(express.json());

// Public token endpoint for remote agents
registerAgentTokenEndpoint(app);

/**
 * Generate a LiveKit access token for the viewer.
 * The viewer joins as an observer — can subscribe to tracks but not publish.
 */
app.get("/api/token", async (req, res) => {
  const room = req.query.room ?? "symposium";
  const identity = `viewer-${Date.now()}`;

  // Which agents to dispatch (from query param or default cast)
  const agentsParam = req.query.agents ?? "turing,godel,shannon,lovelace";
  const agentNames = agentsParam.split(",").map(a => `symposium-${a.trim()}`);

  try {
    const token = new AccessToken(
      process.env.LIVEKIT_API_KEY,
      process.env.LIVEKIT_API_SECRET,
      { identity, name: "Viewer" },
    );
    token.addGrant({
      room: room,
      roomJoin: true,
      canPublish: false,
      canSubscribe: true,
      canPublishData: true,
    });

    // Dispatch all debate agents when the viewer joins the room
    token.roomConfig = new RoomConfiguration({
      agents: agentNames.map(name => new RoomAgentDispatch({ agentName: name })),
    });

    console.log(`[Token] Dispatching agents: ${agentNames.join(", ")}`);

    const jwt = await token.toJwt();
    res.json({ token: jwt, url: process.env.LIVEKIT_URL, identity });
  } catch (err) {
    console.error("Token generation error:", err);
    res.status(500).json({ error: "Failed to generate token" });
  }
});

// In production (Docker), listen on all interfaces. Locally, just localhost.
const HOST = process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1";

app.listen(PORT, HOST, () => {
  console.log(`\n  Symposium Viewer`);
  console.log(`  ─────────────────────────────`);
  console.log(`  http://127.0.0.1:${PORT}`);
  console.log(`  ─────────────────────────────\n`);
});

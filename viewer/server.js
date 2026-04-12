/**
 * Viewer server — serves static files and generates LiveKit tokens
 * for the browser-based debate viewer.
 */

import "dotenv/config";
import express from "express";
import { AccessToken } from "livekit-server-sdk";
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
      canPublishData: true, // For moderator controls
    });

    const jwt = await token.toJwt();
    res.json({ token: jwt, url: process.env.LIVEKIT_URL, identity });
  } catch (err) {
    console.error("Token generation error:", err);
    res.status(500).json({ error: "Failed to generate token" });
  }
});

app.listen(PORT, "127.0.0.1", () => {
  console.log(`\n  Symposium Viewer`);
  console.log(`  ─────────────────────────────`);
  console.log(`  http://127.0.0.1:${PORT}`);
  console.log(`  ─────────────────────────────\n`);
});

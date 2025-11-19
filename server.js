import dotenv from "dotenv";
dotenv.config();

import express from "express";
import { WebSocketServer } from "ws";
import WebSocket from "ws";

const app = express();
const PORT = 3001;

// Your backend WS server
const wss = new WebSocketServer({ noServer: true });

// Create HTTP server to upgrade to WS
const server = app.listen(PORT, () =>
  console.log(`Backend listening on http://localhost:${PORT}`)
);

server.on("upgrade", (req, socket, head) => {
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit("connection", ws, req);
  });
});

// Handle browser connection
wss.on("connection", async (browserSocket) => {
  console.log("Browser connected");

  // Connect to AssemblyAI realtime API
  const assembly = new WebSocket(
    `wss://api.assemblyai.com/v2/realtime/ws?sample_rate=16000`,
    {
      headers: { Authorization: process.env.ASSEMBLYAI_API_KEY },
    }
  );

  assembly.on("open", () => console.log("Connected to AssemblyAI"));
  assembly.on("close", () => console.log("AssemblyAI connection closed"));
  assembly.on("error", (err) => console.error("AssemblyAI error", err));

  // AssemblyAI → Browser (transcripts)
  assembly.on("message", (msg) => {
    browserSocket.send(msg.toString());
  });

  // Browser → AssemblyAI (audio)
  browserSocket.on("message", (audioChunk) => {
    // Forward raw audio to AssemblyAI
    assembly.send(audioChunk);
  });

  browserSocket.on("close", () => {
    assembly.close();
  });
});
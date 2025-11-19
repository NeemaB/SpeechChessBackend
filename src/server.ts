import dotenv from "dotenv";
dotenv.config();

import express from "express";
import type { Application } from "express";
import { WebSocketServer, WebSocket } from "ws";
import { createServer, IncomingMessage, Server } from "http";
import { Duplex } from "stream";

const app: Application = express();
const PORT: number = 3001;

// Create HTTP server
const server: Server = createServer(app);

// Your backend WS server
const wss = new WebSocketServer({ noServer: true });

server.listen(PORT, () => {
  console.log(`Backend listening on http://localhost:${PORT}`);
});

server.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
  wss.handleUpgrade(req, socket, head, (ws: WebSocket) => {
    wss.emit("connection", ws, req);
  });
});

interface AssemblyAIMessage {
  message_type?: string;
  text?: string;
  error?: string;
  audio_start?: number;
  audio_end?: number;
  confidence?: number;
  words?: Array<{
    text: string;
    start: number;
    end: number;
    confidence: number;
  }>;
}

// Handle browser connection
wss.on("connection", (browserSocket: WebSocket, _req: IncomingMessage) => {
  console.log("Browser connected");

  const apiKey = process.env.ASSEMBLYAI_API_KEY;
  if (!apiKey) {
    console.error("ASSEMBLYAI_API_KEY not set");
    browserSocket.close(1008, "Server configuration error");
    return;
  }

  // Connect to AssemblyAI realtime API
  const assembly = new WebSocket(
    `wss://streaming.assemblyai.com/v3/ws?sample_rate=16000`,
    {
      headers: { Authorization: apiKey },
    }
  );

  assembly.on("open", () => {
    console.log("Connected to AssemblyAI");
  });

  assembly.on("close", (code: number, reason: Buffer) => {
    const reasonStr = reason.length ? reason.toString() : "";
    console.log("AssemblyAI connection closed", {
      code,
      reason: reasonStr,
      timestamp: new Date().toISOString(),
    });
  });

  assembly.on("error", (err: Error) => {
    console.error("AssemblyAI error", err);
  });

  // AssemblyAI → Browser (transcripts)
  assembly.on("message", (data: Buffer) => {
    const message = data.toString();
    try {
      const parsed: AssemblyAIMessage = JSON.parse(message);
      console.log("AssemblyAI message:", parsed);

      if (parsed.error) {
        console.error("AssemblyAI error:", parsed.error);
      }
    } catch {
      console.log("AssemblyAI raw message:", message);
    }

    if (browserSocket.readyState === WebSocket.OPEN) {
      browserSocket.send(message);
    }
  });

  // Browser → AssemblyAI (audio)
  browserSocket.on("message", (audioChunk: Buffer) => {
    if (assembly.readyState === WebSocket.OPEN) {
      assembly.send(audioChunk);
    } else {
      console.warn("AssemblyAI socket not open, audio chunk not sent");
    }
  });

  browserSocket.on("close", (code: number, reason: Buffer) => {
    console.log("Browser disconnected", {
      code,
      reason: reason.toString(),
    });
    try {
      if (assembly.readyState === WebSocket.OPEN || 
          assembly.readyState === WebSocket.CONNECTING) {
        assembly.close();
      }
    } catch (err) {
      console.error("Error closing AssemblyAI socket", err);
    }
  });

  browserSocket.on("error", (err: Error) => {
    console.error("Browser socket error", err);
  });
});
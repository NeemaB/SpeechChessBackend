import dotenv from "dotenv";
dotenv.config();

import { WebSocketServer, WebSocket } from "ws";
import { IncomingMessage } from "http";
import { type AssemblyAIMessage } from "./assembly_ai.ts";

const PORT = 3001;

// WebSocketServer creates its own HTTP server when you specify a port
const wss = new WebSocketServer({ port: PORT });

wss.on("listening", () => {
  console.log(`WebSocket server listening on ws://localhost:${PORT}`);
});

// Handle browser connection
wss.on("connection", (browserSocket: WebSocket, _req: IncomingMessage) => {
  console.log("Browser connected");

  const assemblySocket = createAssemblySocket(browserSocket);

  attachBrowserSocketHandlers(browserSocket, assemblySocket);
});

const createAssemblySocket = (browserSocket: WebSocket): WebSocket => {
  const apiKey = process.env.ASSEMBLYAI_API_KEY;
  if (!apiKey) {
    browserSocket.close(1008, "Server configuration error");
    throw new Error("ASSEMBLYAI_API_KEY not set");
  }

  // Connect to AssemblyAI realtime API
  const assemblySocket = new WebSocket(
    `wss://streaming.assemblyai.com/v3/ws?sample_rate=16000`,
    {
      headers: { Authorization: apiKey },
    }
  );

  assemblySocket.on("open", () => {
    console.log("Connected to AssemblyAI");
  });

  assemblySocket.on("close", (code: number, reason: Buffer) => {
    const reasonStr = reason.length ? reason.toString() : "";
    console.log("AssemblyAI connection closed", {
      code,
      reason: reasonStr,
      timestamp: new Date().toISOString(),
    });
  });

  assemblySocket.on("error", (err: Error) => {
    console.error("AssemblyAI error", err);
  });

  // AssemblyAI → Browser (transcripts)
  assemblySocket.on("message", (data: Buffer) => {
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

  return assemblySocket;
}

const attachBrowserSocketHandlers = (browserSocket: WebSocket, assemblySocket: WebSocket) : void => {
  // Browser → AssemblyAI (audio)
  browserSocket.on("message", (audioChunk: Buffer) => {
    if (assemblySocket.readyState === WebSocket.OPEN) {
      assemblySocket.send(audioChunk);
    } else {
      console.log("Failed to send audio chunk to Assembly AI, websocket not open");
    }
  });

  browserSocket.on("close", (code: number, reason: Buffer) => {
    const reasonStr = reason.length ? reason.toString() : "";
    console.log("Web browser connection closed", {
      code,
      reason: reasonStr,
      timestamp: new Date().toISOString(),
    });
    try {
      if (assemblySocket.readyState === WebSocket.OPEN 
        || assemblySocket.readyState === WebSocket.CONNECTING) {
          assemblySocket.close();
        }
    }
    catch (err){
      console.error("Error closing AssemblyAI socket", err);
    }
  });

  browserSocket.on("error", (err: Error) => {
    console.error("Browser socket error", err);
  })
}

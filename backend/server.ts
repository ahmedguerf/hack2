/**
 * Monolith entry point: one Node process serves the Next.js API routes AND the Socket.IO
 * WebSocket server on the same port (default 4000).
 */
import "dotenv/config";
import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";
import { registerRealtime } from "./src/lib/realtime";
import { env } from "./src/lib/env";
import { dbKind } from "./src/lib/db";
import { llmStatus } from "./src/lib/ai/llm";

const dev = process.env.NODE_ENV !== "production";
const app = next({ dev, port: env.port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer = createServer((req, res) => handle(req, res));
  const io = new Server(httpServer, { cors: { origin: env.frontendOrigin, credentials: true } });
  registerRealtime(io);
  httpServer.on("error", (e: NodeJS.ErrnoException) => {
    if (e.code === "EADDRINUSE") {
      console.error(`\n✖ Port ${env.port} is already in use — another backend is probably still running.\n  Stop it (or set PORT in .env) and run again.\n`);
      process.exit(1);
    }
    throw e;
  });
  httpServer.listen(env.port, () => {
    console.log(`> RECONNECT AI backend on http://localhost:${env.port}`);
    console.log(`  db=${dbKind()}  llm=${llmStatus()}  websockets=socket.io`);
  });
});

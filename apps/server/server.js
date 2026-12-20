// Socket.IO + /plex/* on one port — the API backend for the Next.js app in apps/web.
//   dev:  npm run dev:server        prod: npm run start (from the repo root)
import { createServer } from "node:http";
import { Server } from "socket.io";
import { attachChat } from "./lib/chat.js";
import { handlePlexRequest } from "./lib/plex-http.js";
import { allowUpgrade } from "./lib/net.js";

const listenHost = "0.0.0.0";
const port = Number(process.env.PORT) || 3001;

const httpServer = createServer((req, res) => {
  if (handlePlexRequest(req, res)) return;
  // Nothing else is served here (the UI is apps/web) — answer 404 so unmatched
  // requests don't hang.
  res.writeHead(404, { "content-type": "text/plain" });
  res.end("Not found.");
});

const io = new Server(httpServer, {
  serveClient: false,
  maxHttpBufferSize: 4 * 1024,
  // WebSocket only: no long-polling, so no sticky sessions needed behind a load balancer.
  transports: ["websocket"],
  // Leave upgrade requests for other paths (Next's dev hot reload) alone.
  destroyUpgrade: false,
  // P0-2: per-IP connection cap at the websocket upgrade gate (forwarded to engine.io).
  allowRequest: allowUpgrade,
});
attachChat(io);

httpServer.listen(port, listenHost, () => {
  console.log(`Ready on http://localhost:${port} (Socket.IO at /socket.io)`);
});

// P0-1 safety net: socket.io does NOT catch throws inside event handlers — one
// bad handler would otherwise kill the process and every room with it. Log
// loudly and keep running; in-process state may be inconsistent after a crash.
// (JSON shape matches the structured-logging format step 9 standardizes.)
process.on("uncaughtException", (err) => {
  console.log(JSON.stringify({
    t: new Date().toISOString(),
    event: "process:error",
    kind: "uncaughtException",
    message: err?.message ?? String(err),
    stack: err?.stack,
  }));
});
process.on("unhandledRejection", (reason) => {
  const err = reason instanceof Error ? reason : new Error(String(reason));
  console.log(JSON.stringify({
    t: new Date().toISOString(),
    event: "process:error",
    kind: "unhandledRejection",
    message: err.message,
    stack: err.stack,
  }));
});
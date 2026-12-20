// Socket.IO + /plex/* on one port — the API backend for the Next.js app in apps/web.
//   dev:  npm run dev:server        prod: npm run start (from the repo root)
import { createServer } from "node:http";
import { Server } from "socket.io";
import { attachChat } from "./lib/chat.js";
import { handlePlexRequest } from "./lib/plex-http.js";
import { allowUpgrade } from "./lib/net.js";
import { stopRoom } from "./lib/stream-session.js";

const listenHost = "0.0.0.0";
const port = Number(process.env.PORT) || 3001;

const httpServer = createServer((req, res) => {
  // P1-5: health endpoint for Fly checks / uptime monitors (doc 03 §2 #13).
  // Exact path, GET only; every other path keeps its current behavior
  // (/plex/* then plain 404).
  if (req.method === "GET" && req.url === "/healthz") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({
      ok: true,
      uptime: process.uptime(),
      rooms: globalThis.__anonRooms?.size ?? 0,
    }));
    return;
  }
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

// P1-5: graceful shutdown on SIGTERM (doc 01 §3, doc 03 §5 P1-5). Fly deploys
// send kill_signal; with no handler the process just dies, orphaning any Plex
// transcode until Plex's own idle timeout (~15–30 s, doc 01:224). Stop
// accepting, close socket.io (clients get 1001 "going away"), then drain every
// room: stopRoom() tells the upstream Plex server to stop transcoding.
const FORCE_EXIT_MS = 25_000; // safety net < Fly kill_timeout 30 s (step 12)
let shuttingDown = false;

// Same JSON log shape as the process:error handlers above; never log room
// payloads or user data — counts and phases only.
const shutdownLog = (phase, extra) => console.log(JSON.stringify({
  t: new Date().toISOString(),
  event: "server:shutdown",
  phase,
  ...extra,
}));

process.on("SIGTERM", async () => {
  if (shuttingDown) return;
  shuttingDown = true;
  shutdownLog("received");

  // Stop accepting new connections; socket.io closes existing clients with
  // 1001 "going away" so they can reconnect to the next instance.
  httpServer.close();
  io.close();

  // Force-exit safety net: if the drain somehow hangs, log a warning and
  // exit anyway so Fly's kill_timeout (30 s, step 12) is never reached.
  const forceExit = setTimeout(() => {
    shutdownLog("force-exit", { message: `drain still running after ${FORCE_EXIT_MS} ms; exiting anyway` });
    process.exit(0);
  }, FORCE_EXIT_MS);
  forceExit.unref(); // the timer must never keep the process alive by itself

  // Snapshot the keys first — stopRoom() deletes entries while we iterate.
  const codes = [...(globalThis.__anonRooms?.keys() ?? [])];
  for (const code of codes) {
    try {
      // Async: deletes the session + cache and asks Plex to stop transcoding.
      // Safe no-op for YouTube rooms and unknown codes.
      await stopRoom(code);
    } catch {
      // Best effort: one bad room must not abort the drain.
    }
  }

  clearTimeout(forceExit);
  shutdownLog("done", { rooms: codes.length });
  process.exit(0);
});

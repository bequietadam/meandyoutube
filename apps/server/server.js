// Socket.IO + /plex/* on one port — the API backend for the Next.js app in apps/web.
//   dev:  npm run dev:server        prod: npm run start (from the repo root)
import { createServer } from "node:http";
import { Server } from "socket.io";
import { attachChat } from "./lib/chat.js";
import { handlePlexRequest } from "./lib/plex-http.js";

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
});
attachChat(io);

httpServer.listen(port, listenHost, () => {
  console.log(`Ready on http://localhost:${port} (Socket.IO at /socket.io)`);
});
// Custom Next.js server: serves the app and Socket.IO on the same port.
//   dev:  npm run dev        prod: npm run build && npm start
import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";
import { attachChat } from "./lib/chat.js";
import { handlePlexRequest } from "./lib/plex-http.js";

const dev = process.env.NODE_ENV !== "production";
const listenHost = "0.0.0.0";
const port = Number(process.env.PORT) || 3001;

let handle;
const httpServer = createServer((req, res) => {
  if (handlePlexRequest(req, res)) return;
  handle(req, res);
});
const app = next({ dev, hostname: "localhost", port, httpServer });
handle = app.getRequestHandler();

const io = new Server(httpServer, {
  serveClient: false,
  maxHttpBufferSize: 4 * 1024,
  // WebSocket only: no long-polling, so no sticky sessions needed behind a load balancer.
  transports: ["websocket"],
  // Leave upgrade requests for other paths (Next's dev hot reload) alone.
  destroyUpgrade: false,
});
attachChat(io);

await app.prepare();
httpServer.listen(port, listenHost, () => {
  console.log(`Ready on http://localhost:${port} (Socket.IO at /socket.io)`);
});

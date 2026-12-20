// Per-IP rate limits + connection cap (P0-2, doc 03 §5).
// Behind Fly's single trusted proxy, handshake.address is Fly's internal address, so the
// client IP is parsed from X-Forwarded-For — leftmost entry only, never the whole chain
// (doc 03 §2 #5). Event limits are the real shield; the upgrade gate is check-only, so a
// small race between the gate's count and the connection event is acceptable.
export const MAX_CONNS_PER_IP = 8;

export const ROOM_JOIN_PER_MIN = 30;
export const ROOM_CREATE_PER_MIN = 3;
export const RATE_WINDOW_MS = 60_000;

// Step 7 consumes this; enforcement is deliberately NOT done here yet.
export function parseAllowedOrigins() {
  const raw = process.env.ALLOWED_ORIGINS;
  if (!raw) return new Set();
  return new Set(raw.split(",").map((s) => s.trim()).filter(Boolean));
}

function leftmostXff(value) {
  const first = String(value).split(",")[0].trim();
  return first || null;
}

// socket.handshake.headers for connected sockets.
export function clientIp(socket) {
  const xff = socket.handshake.headers?.["x-forwarded-for"];
  return leftmostXff(xff) ?? socket.handshake.address;
}

// Raw IncomingMessage for the engine.io upgrade gate (no sid -> else-branch of verify()).
export function clientIpFromReq(req) {
  const xff = req.headers["x-forwarded-for"];
  return leftmostXff(xff) ?? req.socket?.remoteAddress;
}

// Fixed-window buckets per IP+kind: Map<"ip|kind", {n, resetAt}>.
const buckets = new Map();

export function allowEvent(ip, kind, limit, windowMs) {
  const key = `${ip}|${kind}`;
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now >= b.resetAt) {
    buckets.set(key, { n: 1, resetAt: now + windowMs });
    return { ok: true };
  }
  if (b.n >= limit) return { ok: false };
  b.n += 1;
  return { ok: true };
}

// Live connection counts per IP, tracked via the socket.io connection/disconnect events.
const live = new Map();

export function noteConnection(socket) {
  const ip = clientIp(socket);
  live.set(ip, (live.get(ip) ?? 0) + 1);
}

export function noteDisconnection(socket) {
  const ip = clientIp(socket);
  const n = live.get(ip);
  if (n === undefined) return;
  if (n <= 1) live.delete(ip);
  else live.set(ip, n - 1);
}

// engine.io allowRequest hook (websocket-only server: every client hits this gate).
// Check-only against the live count; step 7 adds the Origin check here.
export function allowUpgrade(req, done) {
  const ip = clientIpFromReq(req);
  if ((live.get(ip) ?? 0) >= MAX_CONNS_PER_IP) {
    done("Too many connections — slow down.", false);
    return;
  }
  done(undefined, true);
}
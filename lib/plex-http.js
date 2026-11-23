// HTTP handler for the /plex/* routes (spec §6.7), called from server.js before Next.
//
// handlePlexRequest(req, res) is SYNCHRONOUS: it returns true when the path starts
// with /plex/ (the response is sent, or being sent, here) and false otherwise.
// Async work runs inside, and every promise gets a .catch that sends 502 when the
// headers have not been sent yet — no unhandled rejection escapes this module.
//
// Rooms come from globalThis.__anonRooms (lib/chat.js shape:
// { users, history, video, stream, deleteTimer? }); the transcode sessions and
// opaque pl/seg ids live in lib/stream-session.js.
//
// The host password is compared only as a SHA-256 digest (timingSafeEqual on
// equal-length digests — raw strings of different lengths would throw). Neither
// the password nor the Plex token is ever logged.

import { createHash, timingSafeEqual } from "node:crypto";
import * as plex from "./plex.js";
import * as streamSession from "./stream-session.js";

const M3U8_TYPE = "application/vnd.apple.mpegurl";
const ROOM_RE = /^[a-z0-9-]+$/;
const DIGITS_RE = /^\d+$/;

// Every /plex/ response carries nosniff; a finished response is never re-sent.
function send(res, status, body, headers) {
  if (res.writableEnded) return;
  res.writeHead(status, { "X-Content-Type-Options": "nosniff", ...headers });
  res.end(body);
}

function json(res, status, payload) {
  send(res, status, JSON.stringify(payload), { "Content-Type": "application/json" });
}

// Compare the candidate to HOST_PASSWORD by SHA-256 digest, never by raw string.
function hostPasswordOk(candidate) {
  const expected = process.env.HOST_PASSWORD;
  if (typeof candidate !== "string" || candidate === "" || !expected) return false;
  const a = createHash("sha256").update(candidate).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

// Tail of an async route: an unknown id is a 404; a client that already went away
// gets nothing; any other failure is a 502 while the headers are unsent, or just
// ends a response that had already started.
function settle(promise, res) {
  promise.catch((e) => {
    if (res.writableEnded) return;
    if (e && e.name === "AbortError") return; // the client disconnected; nobody to answer
    if (e && e.code === "PLEX_ID_NOT_FOUND") {
      json(res, 404, { ok: false, error: e.message });
      return;
    }
    if (res.headersSent) return res.end();
    json(res, 502, { ok: false, error: "Upstream request failed." });
  });
}

// Abort the in-flight upstream fetch if the client disconnects before the
// response finishes. (req's "close" also fires on a normal GET once the request
// is fully received, so the !writableEnded guard is what distinguishes a real
// disconnect.) The signal is passed through to the session layer, whose Stage-1
// API ignores it today; a disconnected client's fetch then finishes and its
// result is simply discarded.
function watchDisconnect(req, res, controller) {
  const onClose = () => {
    if (!res.writableEnded) controller.abort();
  };
  req.on("close", onClose);
  const cleanup = () => req.off("close", onClose);
  res.on("finish", cleanup);
  res.on("close", cleanup);
}

export function handlePlexRequest(req, res) {
  let url;
  try {
    url = new URL(req.url, "http://localhost");
  } catch {
    return false; // unparseable URL — not a /plex/ path
  }
  if (!url.pathname.startsWith("/plex/")) return false;

  if (req.method !== "GET") {
    json(res, 404, { ok: false, error: "Not found." });
    return true;
  }

  const parts = url.pathname.split("/");

  // GET /plex/search?q=...
  if (parts.length === 3 && parts[2] === "search") {
    if (!hostPasswordOk(req.headers["x-host-password"])) {
      json(res, 401, { ok: false, error: "Wrong host password." });
      return true;
    }
    if (!plex.isConfigured()) {
      json(res, 503, { ok: false, error: "Plex isn't configured on this server." });
      return true;
    }
    const work = plex.search(url.searchParams.get("q") || "").then((items) =>
      send(res, 200, JSON.stringify(items), { "Content-Type": "application/json", "Cache-Control": "no-store" })
    );
    settle(work, res);
    return true;
  }

  // GET /plex/<room>/<epoch>/index.m3u8 | pl?id=N | seg?id=N
  if (parts.length === 5 && (parts[4] === "index.m3u8" || parts[4] === "pl" || parts[4] === "seg")) {
    const room = parts[2];
    const epoch = parts[3];
    if (!ROOM_RE.test(room) || !DIGITS_RE.test(epoch)) {
      json(res, 404, { ok: false, error: "Not found." });
      return true;
    }
    const r = globalThis.__anonRooms?.get(room);
    if (!r || r.video?.kind !== "plex") {
      json(res, 404, { ok: false, error: "Not found." });
      return true;
    }
    if (!r.stream || String(r.stream.epoch) !== epoch) {
      json(res, 410, { ok: false, error: "Gone." });
      return true;
    }

    const controller = new AbortController();
    watchDisconnect(req, res, controller);

    if (parts[4] === "index.m3u8") {
      const work = streamSession.getEntryPlaylist(room, r.video.id, controller.signal).then((text) =>
        send(res, 200, text, { "Content-Type": M3U8_TYPE, "Cache-Control": "no-store" })
      );
      settle(work, res);
      return true;
    }

    const id = url.searchParams.get("id");
    if (!DIGITS_RE.test(id || "")) {
      json(res, 400, { ok: false, error: "Bad id." });
      return true;
    }
    const call =
      parts[4] === "pl"
        ? streamSession.getSubPlaylist(room, id, controller.signal)
        : streamSession.getSegment(room, id, controller.signal);
    const work = call.then(({ body, contentType }) =>
      send(
        res,
        200,
        body,
        parts[4] === "pl"
          ? { "Content-Type": M3U8_TYPE, "Cache-Control": "no-store" }
          : { "Content-Type": contentType, "Cache-Control": "public, max-age=60" }
      )
    );
    settle(work, res);
    return true;
  }

  json(res, 404, { ok: false, error: "Not found." });
  return true;
}

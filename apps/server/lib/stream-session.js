// Per-room Plex transcode sessions (spec §6.6, Stage 1 part — GATE A).
//
// Sessions live on `globalThis.__plexSessions` (same hot-reload reason as
// `__anonRooms` in lib/chat.js). There is one session per room, created
// lazily on the first `getEntryPlaylist` call: the transcode starts then,
// not at room creation, so a room nobody watches costs nothing.
//
// GATE A is in force: `epoch` stays 0 forever — no `seekTo`, no
// `stream:restart`, no idle-stop. The transcode stops only via `stopRoom`.
//
// Rewritten playlists replace every upstream URI (non-`#` lines and
// `URI="…"` in #EXT-X-MEDIA / #EXT-X-KEY / #EXT-X-MAP) with an opaque
// `/plex/<code>/<epoch>/pl?id=N` or `seg?id=N` reference registered in the
// session's `ids` map. Every URL is origin-checked against `PLEX_URL`, and
// any `X-Plex-Token` query param is stripped before registration — the
// token travels only in the X-Plex-Token header and is never logged.

import { randomUUID } from "node:crypto";
import * as plex from "./plex.js";
import { SegmentCache } from "./segment-cache.js";
import { log } from "./log.js";

const M3U8_TYPE = "application/vnd.apple.mpegurl";
const SEGMENT_TYPE_FALLBACK = "video/mp2t";

// One shared cache for every session (spec §6.5); cleared per room in stopRoom.
const cache = new SegmentCache();
// Segment cache key -> upstream content type, so cache hits can answer with the type.
const segmentTypes = new Map();

function err(code, message) {
  return Object.assign(new Error(message), { code });
}

function sessions() {
  if (!globalThis.__plexSessions) globalThis.__plexSessions = new Map();
  return globalThis.__plexSessions;
}

// Keep-alive pinger (spec §6.6): Plex auto-kills a transcode after ~15–30 s
// without segment requests, and Stage 1 has no recovery path (no idle-stop,
// epoch stays 0), so while a session EXISTS we ping it every 10 s. Stored on
// `globalThis` (same hot-reload pattern as `__plexSessions`) so a reload
// never stacks a second timer. Best effort: a dead upstream session is
// simply skipped — `stopRoom` still owns deletion.
if (!globalThis.__plexKeepAlive) {
  globalThis.__plexKeepAlive = setInterval(() => {
    for (const session of globalThis.__plexSessions?.values() ?? []) {
      plex.pingTranscode(session.session).catch(() => {});
    }
  }, 10_000);
}

function assertPlexOrigin(url) {
  const plexUrl = process.env.PLEX_URL;
  if (!plexUrl) throw err("PLEX_NOT_CONFIGURED", "Plex isn't configured on this server.");
  const abs = new URL(url);
  if (abs.origin !== new URL(plexUrl).origin) {
    throw err("PLEX_BAD_ORIGIN", "Refusing to serve a URL outside the Plex origin.");
  }
  return abs;
}

// Token hygiene: drop any X-Plex-Token query param before registration.
function stripToken(url) {
  const u = new URL(url);
  u.searchParams.delete("X-Plex-Token");
  return u;
}

// Resolve one URI against the playlist's own upstream URL, origin-check it,
// register it in the session's ids map, and return the opaque replacement.
function registerUri(sess, uri, upstreamUrl) {
  const abs = assertPlexOrigin(new URL(uri, upstreamUrl));
  const clean = stripToken(abs);
  const id = String(sess.nextId++);
  sess.ids.set(id, clean.toString());
  const suffix = clean.pathname.endsWith(".m3u8") ? "pl" : "seg";
  return `/plex/${sess.code}/${sess.epoch}/${suffix}?id=${id}`;
}

// Line-by-line rewrite; every other tag and the line order are preserved.
function rewritePlaylist(text, sess, upstreamUrl) {
  const out = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("#")) {
      if (/^#EXT-X-(?:MEDIA|KEY|MAP)\b/.test(line)) {
        out.push(raw.replace(/URI="([^"]*)"/g, (whole, uri) => `URI="${registerUri(sess, uri, upstreamUrl)}"`));
      } else {
        out.push(raw);
      }
    } else if (line === "") {
      out.push(raw);
    } else {
      out.push(registerUri(sess, line, upstreamUrl));
    }
  }
  return out.join("\n");
}

async function fetchUpstreamText(url) {
  const res = await plex.fetchUpstream(url);
  if (!res.ok) throw err("PLEX_UPSTREAM_ERROR", "The Plex server returned an error.");
  return { text: await res.text(), contentType: res.headers.get("content-type") || M3U8_TYPE };
}

function requireId(code, id) {
  const sess = sessions().get(code);
  const key = String(id);
  if (!sess || !sess.ids.has(key)) throw err("PLEX_ID_NOT_FOUND", "Unknown stream reference.");
  return sess;
}

// Lazy start: create the session (and with it the Plex transcode session)
// only on the room's first entry-playlist request.
export async function getEntryPlaylist(code, itemId) {
  const all = sessions();
  let sess = all.get(code);
  if (!sess) {
    const now = Date.now();
    sess = {
      code,
      itemId: String(itemId),
      session: randomUUID(),
      epoch: 0,
      offset: 0,
      startedAt: now,
      lastRequestAt: now,
      ids: new Map(),
      nextId: 1,
    };
    all.set(code, sess);
  }
  touch(code);
  const url = plex.transcodeUrl({ id: sess.itemId, session: sess.session, offset: sess.offset });
  const { text } = await fetchUpstreamText(url);
  const rewritten = rewritePlaylist(text, sess, url);
  sess.entryPlaylist = rewritten;
  return rewritten;
}

export async function getSubPlaylist(code, id) {
  const sess = requireId(code, id);
  touch(code);
  const upstream = sess.ids.get(String(id));
  const { text, contentType } = await fetchUpstreamText(upstream);
  const rewritten = rewritePlaylist(text, sess, upstream);
  return { body: Buffer.from(rewritten, "utf8"), contentType };
}

export async function getSegment(code, id) {
  const sess = requireId(code, id);
  touch(code);
  const upstream = sess.ids.get(String(id));
  const key = `${code}:${sess.epoch}:${new URL(upstream).pathname}`;
  const body = await cache.getOrFetch(key, async () => {
    const res = await plex.fetchUpstream(upstream);
    if (!res.ok) throw err("PLEX_UPSTREAM_ERROR", "The Plex server returned an error.");
    segmentTypes.set(key, res.headers.get("content-type") || SEGMENT_TYPE_FALLBACK);
    return Buffer.from(await res.arrayBuffer());
  });
  return { body, contentType: segmentTypes.get(key) || SEGMENT_TYPE_FALLBACK };
}

export function touch(code) {
  const sess = sessions().get(code);
  if (sess) sess.lastRequestAt = Date.now();
}

export async function stopRoom(code) {
  const all = sessions();
  const sess = all.get(code);
  if (!sess) return; // safe no-op for YouTube rooms and unknown codes
  // P1-9: a session exists only for a real Plex transcode, so this event means
  // "a Plex session was actually stopped" — never logged for YouTube/unknown no-ops.
  log("transcode:stop", { code });
  all.delete(code);
  cache.clear(code);
  for (const key of [...segmentTypes.keys()]) {
    if (key.startsWith(`${code}:`)) segmentTypes.delete(key);
  }
  await plex.stopTranscode(sess.session); // best effort, never throws
}

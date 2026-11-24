// Watch-party rooms on Socket.IO: chat + synchronized YouTube/Plex playback. No Next.js imports.
//
// Client -> server events:
//   clock                          -> ack(serverTimeMs)   (used by clients to measure clock offset)
//   room:create {name, source, hostPassword?, color?}
//       -> ack {ok, room, you, users, history, video, stream} | {ok:false, error}
//       (source = {kind: "youtube"|"plex", input}; hostPassword? for Plex;
//        color optional in the payload; defaults to #6b7280 when missing/invalid)
//   room:join   {room, name, userId?, color?}   (userId lets a reconnecting client keep its identity)
//       (color optional in the payload; defaults to #6b7280 when missing/invalid; ack includes `video` + `stream`)
//   room:leave
//   chat        "text"             -> ack {ok} | {ok:false, error}
//   player:update {playing, time}  a user pressed play/pause or scrubbed; `time` = their position in seconds
//   video:change {source, hostPassword?}   -> ack {ok} | {ok:false, error}
//       (source = {kind: "youtube"|"plex", input}; hostPassword? for Plex)
// Server -> client events:
//   chat          {id, from, text, ts}
//   presence      {type: "joined"|"left", user, users}
//   player:state  {playing, time, at, action, by}   sent to everyone *except* the sender
//   video:changed {video, stream, by}   sent to everyone in the room, including the sender
//   stream:restart {state, by?}   (Stage 2 only: the Plex transcode restarted; `state` = the new
//       playback state, `by` present for everyone except the sender)
//
// Playback state is {kind, id, rev, playing, time, at}: the video was at `time` seconds at server time `at` (ms).
// While `playing`, the current position is time + (now - at) / 1000. A late joiner just computes that.
// `stream` is {epoch, offset} for Plex rooms and null for YouTube rooms.
import { randomUUID, randomInt, createHash, timingSafeEqual } from "node:crypto";
import * as plex from "./plex.js";
import { parsePlexItem } from "./plex-parse.js";
import { stopRoom } from "./stream-session.js";
import { parseVideoId } from "./youtube.js";

const EMPTY_ROOM_TTL = 60_000;

const MAX_TEXT = 1000;
const MAX_NAME = 24;
const MAX_HISTORY = 50;
const MAX_ROOM_SIZE = 50;

const ADJ = ["amber", "quiet", "brisk", "mossy", "lunar", "dusty", "swift", "clear", "bold", "misty"];
const NOUN = ["fox", "heron", "otter", "birch", "comet", "ridge", "wren", "delta", "cedar", "finch"];

// code -> { users: Map<socketId, {id,name,color}>, history: [], video: {id, playing, time, at} }
// Kept on globalThis so it survives module reloads in dev.
const rooms = (globalThis.__anonRooms ??= new Map());

function newRoomCode() {
  for (; ;) {
    const code = `${ADJ[randomInt(ADJ.length)]}-${NOUN[randomInt(NOUN.length)]}-${randomInt(10, 100)}`;
    if (!rooms.has(code)) return code;
  }
}

const roster = (room) => [...room.users.values()];
const cleanName = (n) => String(n || "").trim().slice(0, MAX_NAME) || "Guest";
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const DEFAULT_COLOR = "#6b7280";
const cleanColor = (c) => (typeof c === "string" && HEX_COLOR.test(c) ? c : DEFAULT_COLOR);
const reply = (ack, payload) => typeof ack === "function" && ack(payload);
const obj = (v) => (v && typeof v === "object" ? v : {});
const positionNow = (v, now) => (v.playing ? v.time + (now - v.at) / 1000 : v.time);

// Compare a candidate password against the server's HOST_PASSWORD without
// holding plaintext copies: SHA-256 digests are always 32 bytes, so
// timingSafeEqual can never throw on a length mismatch. Missing/empty
// sides just return false.
function safeEqualPassword(candidate, envPassword) {
  if (typeof candidate !== "string" || !candidate) return false;
  if (typeof envPassword !== "string" || !envPassword) return false;
  const a = createHash("sha256").update(candidate).digest("hex");
  const b = createHash("sha256").update(envPassword).digest("hex");
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

// Validate a source payload and build { video, stream } (spec §6.9, Stage 1).
// GATE A: stream stays { epoch: 0, offset: 0 } — no seekTo, no restarts.
// Every thrown message is user-safe: never a password, token, or upstream URL.
export async function buildVideo(source, hostPassword) {
  const src = source && typeof source === "object" ? source : {};
  if (src.kind === "youtube") {
    const id = parseVideoId(src.input);
    if (!id) throw new Error("That doesn’t look like a YouTube link or video ID.");
    return { video: { kind: "youtube", id }, stream: null };
  }
  if (src.kind === "plex") {
    if (!plex.isConfigured()) throw new Error("Plex isn't configured on this server.");
    if (!safeEqualPassword(hostPassword, process.env.HOST_PASSWORD)) throw new Error("Wrong host password.");
    const id = parsePlexItem(src.input);
    if (!id) throw new Error("That doesn’t look like a Plex link or ID.");
    const item = await plex.getItem(id);
    return {
      video: { kind: "plex", id, title: item.title, durationSec: item.durationSec },
      stream: { epoch: 0, offset: 0 },
    };
  }
  throw new Error("Unknown source kind.");
}

export function attachChat(io) {
  function leave(socket) {
    const code = socket.data.room;
    const room = code && rooms.get(code);
    socket.data.room = null;
    if (!room) return;
    const user = room.users.get(socket.id);
    socket.leave(code);
    if (!user) return; // already replaced by a newer connection
    room.users.delete(socket.id);
    if (room.users.size === 0) {
      // Keep the room around briefly, in case the last person is just refreshing the page
      clearTimeout(room.deleteTimer);
      room.deleteTimer = setTimeout(() => {
        // Stop the transcode when the room is deleted, not on the last leave: a refresh
        // goes through the timer, and must not kill the transcode.
        if (room.users.size === 0 && rooms.get(code) === room) { rooms.delete(code); stopRoom(code); }
      }, EMPTY_ROOM_TTL);
      return;
    }
    io.to(code).emit("presence", { type: "left", user, users: roster(room) });
  }

  function enter(socket, code, name, wantedId, color, ack) {
    const room = rooms.get(code);
    if (!room) return reply(ack, { ok: false, error: `No room called “${code}”.` });
    if (room.users.size >= MAX_ROOM_SIZE) return reply(ack, { ok: false, error: "That room is full." });
    leave(socket);
    clearTimeout(room.deleteTimer); // someone is here, so cancel any pending deletion
    room.deleteTimer = null;

    // A reconnecting client sends its old id; drop the stale entry that still holds it.
    const id = typeof wantedId === "string" && wantedId.length <= 64 ? wantedId : randomUUID();
    for (const [sid, u] of room.users) if (u.id === id) room.users.delete(sid);

    const user = { id, name: cleanName(name), color: cleanColor(color) };
    room.users.set(socket.id, user);
    socket.join(code);
    socket.data.room = code;

    socket.to(code).emit("presence", { type: "joined", user, users: roster(room) });
    reply(ack, { ok: true, room: code, you: user, users: roster(room), history: room.history, video: room.video, stream: room.stream });
  }

  io.on("connection", (socket) => {
    let sent = 0;
    let playerSent = 0;
    const windowTimer = setInterval(() => { sent = 0; playerSent = 0; }, 5000);

    socket.on("clock", (ack) => reply(ack, Date.now()));

    socket.on("room:create", async (payload, ack) => {
      const p = obj(payload);
      let built;
      try {
        built = await buildVideo(p.source, p.hostPassword);
      } catch (err) {
        return reply(ack, { ok: false, error: err.message });
      }
      const code = newRoomCode();
      rooms.set(code, {
        users: new Map(),
        history: [],
        video: { ...built.video, rev: 0, playing: false, time: 0, at: Date.now() },
        stream: built.stream,
      });
      enter(socket, code, p.name, undefined, p.color, ack);
    });

    socket.on("room:join", (payload, ack) => {
      const p = obj(payload);
      enter(socket, String(p.room || "").trim().toLowerCase(), p.name, p.userId, p.color, ack);
    });

    socket.on("room:leave", () => leave(socket));

    socket.on("chat", (text, ack) => {
      const room = rooms.get(socket.data.room);
      const user = room?.users.get(socket.id);
      const clean = String(text || "").trim().slice(0, MAX_TEXT);
      if (!user) return reply(ack, { ok: false, error: "You’re not in a room." });
      if (!clean) return reply(ack, { ok: false });
      if (++sent > 10) return reply(ack, { ok: false, error: "Slow down a little." });

      const entry = { id: randomUUID(), from: user, text: clean, ts: Date.now() };
      room.history.push(entry);
      if (room.history.length > MAX_HISTORY) room.history.shift();
      io.to(socket.data.room).emit("chat", entry);
      reply(ack, { ok: true });
    });

    socket.on("player:update", (payload) => {
      const code = socket.data.room;
      const room = rooms.get(code);
      const user = room?.users.get(socket.id);
      if (!user || ++playerSent > 30) return;

      const p = obj(payload);
      if (typeof p.playing !== "boolean" || !Number.isFinite(p.time)) return;
      const prev = room.video;
      // Plex: never report a position outside [0, durationSec]; YouTube keeps the 24 h cap.
      const cap = prev.kind === "plex" ? prev.durationSec : 24 * 3600;
      const time = Math.min(Math.max(p.time, 0), cap);

      const now = Date.now();
      const action = p.playing !== prev.playing ? (p.playing ? "play" : "pause") : "seek";
      // A "seek" to where the video already is (e.g. several clients all reporting the end) is a no-op.
      if (action === "seek" && Math.abs(positionNow(prev, now) - time) < 0.5) return;

      room.video = { ...prev, playing: p.playing, time, at: now };
      socket.to(code).emit("player:state", { playing: p.playing, time, at: now, action, by: user.name });
    });

    socket.on("video:change", async (payload, ack) => {
      const code = socket.data.room;
      const room = rooms.get(code);
      const user = room?.users.get(socket.id);
      if (!user) return reply(ack, { ok: false, error: "You’re not in a room." });
      if (++sent > 10) return reply(ack, { ok: false, error: "Slow down a little." });

      // Old video + stream, captured before the await so the epoch can continue across the change.
      const prev = room.video;
      const prevStream = room.stream;

      const p = obj(payload);
      let built;
      try {
        built = await buildVideo(p.source, p.hostPassword);
      } catch (err) {
        return reply(ack, { ok: false, error: err.message });
      }

      // Re-check after the await: the room may be gone and the user may have left.
      const liveRoom = rooms.get(code);
      const liveUser = liveRoom?.users.get(socket.id);
      if (!liveUser) return reply(ack, { ok: false, error: "You’re not in a room." });

      // A Plex room was playing: stop its transcode before the room points at the new video.
      if (prev.kind === "plex") stopRoom(code);

      // epoch continues: old epoch + 1 when both old and new are Plex, else built.stream (0 / null).
      const stream =
        prev.kind === "plex" && built.video.kind === "plex"
          ? { epoch: (prevStream?.epoch ?? 0) + 1, offset: 0 }
          : built.stream;

      liveRoom.video = { ...built.video, rev: prev.rev + 1, playing: false, time: 0, at: Date.now() };
      liveRoom.stream = stream;

      // io.to (not socket.to): the sender gets the event too, so everyone reacts the same way
      io.to(code).emit("video:changed", { video: liveRoom.video, stream, by: liveUser.name });
      reply(ack, { ok: true });
    });

    socket.on("disconnect", () => {
      clearInterval(windowTimer);
      leave(socket);
    });
  });
}

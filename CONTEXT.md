# CONTEXT: meandyoutube

Anonymous watch-party app (Next.js 15 app router + Socket.IO on a custom server, port 3001).
No accounts: each browser gets an auto-generated username and palette color; rooms evaporate when empty.
A room streams YouTube or one shared Plex HLS transcode (branch `feat/plex-cc`).

## Architectural decisions
- Socket + room state live in the module-level `store` in `lib/roomClient.js`, NOT in any component; the module survives client-side navigation, so lobby → `/<code>` keeps the same socket and the stored join response.
- The home page (`app/page.jsx`) is a pure lobby with no socket state: a single-field `<SourcePicker>` for create (→ `createRoom(me, source)` then `router.push("/<code>")`) and a join form.
- The room page (`app/[code]/page.jsx`) mounts, loads identity, and calls `joinRoom(code, me)`; `joinRoom` short-circuits to the stored response if the room was just created.
- `store.onRejoined` is the reconnect hook: the room page registers it for re-join results after a dropped connection (including `{ ok: false }` for a closed room) and calls `playerApiRef.current?.applyState(res.video, res.stream)`.
- Lobby mount calls `leaveRoom()` — browser-back from a room leaves the room. Invite links are `/<code>`; old `/?room=code` links are redirected by the lobby.
- `<SyncedPlayer>` reads `socket` and `clockRef.current.offset`; `store.clock` keeps the ref shape `{ current: { offset } }`.
- Local playback actions are reported client-side via the player's `onLocal` prop (action "play"/"pause"/"seek" derived BEFORE overwriting `shared`); `apply()` (remote path) never `emit`s, so no double log lines.
- Identity is client-owned: `lib/identity.js` generates `{ id, name, color }` once per browser (localStorage `meandyoutube-identity`, WebCrypto with a `Math.random` fallback); the client `id` (8 chars) doubles as the user id for reconnects, the server `randomUUID` is the fallback; the stored session carries `{ code, name, userId, color }` and the reconnect re-join re-sends the color. Loaded in a mount-only (client-only) `useEffect` to avoid SSR hydration mismatch.
- Source input is one plain-text field everywhere (`components/SourcePicker.jsx`); the client sends raw user text and never learns that numeric Plex IDs are accepted. Resolution is server-side in `buildVideo` (`lib/chat.js`): a bare numeric string is always a Plex ID attempt first, otherwise the YouTube link/ID parser. Page-facing text, including error messages, never mentions Plex.

## Naming / API conventions
- `lib/roomClient.js` exports: `store`, `getSocket()`, `createRoom(me, source)`, `joinRoom(code, me)`, `leaveRoom()`, `changeVideo(source)`; `store` = `{ socket, ready, clock: { current: { offset } }, session, joined, joining, onRejoined }`, where `joined` holds the last join ack.
- `store.onRejoined(res)` receives the full re-join ack, including `{ ok: false, error }`; `leaveRoom()` is idempotent (safe with no socket/session).
- Identity palette: 10 hex colors (#ef4444 #f97316 #eab308 #22c55e #14b8a6 #3b82f6 #8b5cf6 #ec4899 #f59e0b #6b7280); roster/presence users are `{ id, name, color }`.

### Socket events (client -> server)
- `clock` -> ack(serverTimeMs)
- `room:create { name, color?, source }` -> ack `{ ok, room, you, users, history, video, stream }` | `{ ok:false, error }`
- `room:join { room, name, userId?, color? }` -> ack as above
- `room:leave`; `chat "text"` -> ack `{ ok }` | `{ ok:false, error }`; `player:update { playing, time }`
- `video:change { source }` -> ack `{ ok: true }` | `{ ok: false, error }` (rate-limited; shares chat's `sent` counter, 10 per 5s; async, re-checks room+user after the await)
- `source` is a plain string (raw user text), resolved server-side in `buildVideo`: bare numeric string → Plex ID attempt first (even an 11-digit one that could look like a YouTube ID), then the YouTube link/ID parser.

### Socket events (server -> client)
- `chat { id, from: {id,name,color}, text, ts }`
- `presence { type: "joined"|"left", user, users }`
- `player:state { playing, time, at, action, by }` (sent to everyone except the sender)
- `video:changed { video, stream, by }` (broadcast to everyone INCLUDING the sender, via `io.to`)
- `store.failReady` rejects `store.ready` on `connect_error` with no session; `joinRoom` short-circuits on the stored code and dedupes by code (`store.joining`); `chat`/`presence` are NOT wired in `roomClient` — the room page subscribes.

## Video-switch decisions
- A new video resets the room to paused at 0:00 (`{ …built, rev: prev.rev+1, playing: false, time: 0, at: Date.now() }`); autoplay is deliberately avoided (browsers block autoplay without prior user interaction).
- `store.joined` is refreshed on `video:changed` (video + stream) so a player remount (keyed `${video.id}:${video.rev}`) does not resurrect the old video; late joiners/reconnects need no work — `enter()` already returns `room.video` (+ `room.stream`).
- `changeVideo(source)` is a standalone Promise (not on `emitWithTimeout`, which needs `me`): 5s timeout, rejects "Not connected." when there is no socket, resolves on `{ ok: true }`. The `video:changed` listener lives in `getSocket()` (refreshes `store.joined`); the room page subscribes for UI updates, like `chat`/`presence`.

## Plex shared streaming (branch `feat/plex-cc`; plan: PLAN.md)
- Data model: `room.video = { kind, id, title?, durationSec?, rev, playing, time, at }` (kind "youtube"|"plex"); `room.stream = { epoch, offset }` for Plex, `null` for YouTube. Positions are MOVIE seconds; the player converts to video time as `moviePos - stream.offset`. `rev` starts at 0, +1 per `video:change`; player key is `${id}:${rev}`. `epoch` starts at 0, +1 per transcode restart, continues across `video:change` (Plex→Plex: old epoch + 1), never resets.
- Server: `lib/plex.js` (API client: `getItem`, `isConfigured`; env read at call time), `lib/segment-cache.js` (byte budget, in-flight dedupe), `lib/stream-session.js` (one transcode per room on `globalThis.__plexSessions`, lazy start on the first `index.m3u8`, playlist rewriting), `lib/plex-http.js` (`/plex/*` intercepted in `server.js` before Next). `stopRoom(code)` is a no-op for YouTube/unknown rooms; runs on room deletion (60 s timer), not on the last leave. Stage 1: no idle-stop while the room has users.
- Transcode: `directStream=0` REQUIRED (directStream=1 is broken on this server: segments 404); identity `X-Plex-Client-Identifier=meandyoutube` + `X-Plex-Product=meandyoutube` + `X-Plex-Platform=Web` (a UUID + `X-Plex-Product: Plex for Web` → 400); health via `/ping` (`/status/health` is 404); a 10 s keep-alive pinger is REQUIRED (Plex auto-kills idle transcodes in ~15–30 s).
- Routes: `GET /plex/<room>/<epoch>/index.m3u8|pl?id=|seg?id=` → 404 non-Plex room/unknown id, 410 stale epoch. The old host-password-gated `GET /plex/search` was removed with the single-source UI change; `HOST_PASSWORD` is no longer read by the app and may stay in `.env`.
- Security: room create/change are un-gated by design; nothing sensitive is logged/echoed. No open proxy: only URLs from playlists fetched from Plex, origin-checked, rewritten to opaque ids. `X-Plex-Token` is header-only, stripped from playlists, redacted in logs, never in browser traffic. Per-socket rate limit on create/change; handlers re-check room+user after every await.
- Credentials: `PLEX_URL`/`PLEX_TOKEN` in a local `.env` (gitignored); defaults `MAX_BITRATE_KBPS=3000`, `CACHE_MB=256` (256 MB ≈ 6 min at 3 Mbps; ~1.35 GB per viewer-hour).
- Client: `lib/plex-parse.js` (`parsePlexItem`: bare numeric ID ONLY — app.plex.tv and `/library/metadata` handling dropped); `components/HlsSyncedPlayer.jsx` (delivered verbatim; movie vs video time; lazy hls.js; 410 → wait for `stream:restart`); `components/SourcePicker.jsx` is a single field emitting a plain string — the client never knows about Plex.
- Gotchas: `player:update` must spread `room.video` (`{...prev, …}`) — the old rebuild dropped `kind`/`rev`/`title`; Plex seek targets clamp to `[0, durationSec]`; `HlsSyncedPlayer`'s `room` prop is the lowercase room code.
- `lib/plex.js` no longer exports `search` (step 7): its unique helpers `playableItems` and the `SEARCH_LIMIT`/`SEARCH_CAP` constants went with it; the pre-existing unused `VIDEO_ELEMENT` constant was left alone (not search-specific).

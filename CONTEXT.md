# CONTEXT: meandyoutube

Anonymous watch-party app (Next.js 15 app router + Socket.IO on a custom server, port 3001).
No accounts: each browser gets an auto-generated username and palette color; rooms evaporate when empty.
Since the Plex feature (branch `feat/plex-cc`) a room streams YouTube or one shared Plex HLS transcode.

## Architectural decisions
- Socket + room state live in the module-level `store` in `lib/roomClient.js`, NOT in any component.
  The module survives Next.js client-side navigation, so lobby → `/<code>` keeps the same socket
  and the stored join response (this fixes the old empty-page bug where the home component's
  cleanup called `socket.disconnect()`).
- The home page (`app/page.jsx`) is a pure lobby with no socket state. "Create a room" calls
  `createRoom()` then `router.push("/<code>")`; the "Join" form just `router.push("/<code>")`.
- The room page (`app/[code]/page.jsx`) mounts, loads identity, and calls `joinRoom(code, me)`;
  `joinRoom` short-circuits to the stored response if the room was just created.
- `store.onRejoined` is the reconnect hook: the room page registers it to receive re-join results
  after a dropped connection (including `{ ok: false }` for a closed room) and calls
  `playerApiRef.current?.applyState(res.video, res.stream)`.
- Lobby mount calls `leaveRoom()` — browser-back from a room leaves the room.
- Invite link format is `/<code>`; old `/?room=code` links are redirected by the lobby.
- `<SyncedPlayer>` reads `socket` and `clockRef.current.offset`; `store.clock` keeps the ref
  shape `{ current: { offset } }`.
- Local playback actions are reported client-side via the player's `onLocal` prop (action
  "play"/"pause"/"seek" derived BEFORE overwriting `shared`); the log shows "You …" from `onLocal`
  and "Name …" from `player:state`/`onRemote`; `apply()` (remote path) never calls `emit`, so no double lines.
- Identity is client-owned: `lib/identity.js` generates `{ id, name, color }` once per browser
  (localStorage `meandyoutube-identity`) via WebCrypto with a `Math.random` fallback. The client
  `id` (8 chars) doubles as the user id for reconnects; the server's `randomUUID` is the fallback.
  The server only sanitizes (name; color `/^#[0-9a-f]{6}$/i` → default `#6b7280`); the word lists
  (16 adj / 20 nouns) and the "Guest" fallback are unchanged.
- The stored session carries `{ code, name, userId, color }`; the reconnect re-join re-sends the color.
- The lobby identity line is a plain `<p>`; the Create button is disabled until the identity loads (`!me`).
- Identity loads in a mount-only (client-only) `useEffect` to avoid SSR hydration mismatch.

## Naming / API conventions
- `lib/roomClient.js` exports: `store`, `getSocket()`, `createRoom(me, source, hostPassword)`,
  `joinRoom(code, me)`, `leaveRoom()`, `changeVideo(source, hostPassword)`, `searchPlex(q)`.
- `store` shape: `{ socket, ready, clock: { current: { offset } }, session, joined, joining,
  onRejoined, hostPassword }`; `joined` holds the last ack `{ ok, room, you, users, history, video, stream }`.
  `hostPassword` is in memory only (never localStorage); `leaveRoom()` clears it.
- `store.onRejoined(res)` receives the full re-join ack, including `{ ok: false, error }`.
- `leaveRoom()` is idempotent: safe to call with no socket/session.
- Identity: `{ id: <8 random chars>, name: "<adjective> <animal>", color: "#rrggbb" }`; palette of 10 hex
  (#ef4444 #f97316 #eab308 #22c55e #14b8a6 #3b82f6 #8b5cf6 #ec4899 #f59e0b #6b7280); roster/presence
  users are `{ id, name, color }`; invite link `/<code>`, legacy `/?room=code` redirected by the lobby.

### Socket events (client -> server)
- `clock` -> ack(serverTimeMs)
- `room:create { name, color?, source, hostPassword? }` -> ack `{ ok, room, you, users, history, video, stream }` | `{ ok:false, error }`
- `room:join { room, name, userId?, color? }` -> ack as above
- `room:leave`; `chat "text"` -> ack `{ ok }` | `{ ok:false, error }`; `player:update { playing, time }`
- `video:change { source, hostPassword? }` -> ack `{ ok: true }` | `{ ok: false, error }` (rate-limited; shares chat's `sent` counter, 10 per 5s)
- `source = { kind: "youtube"|"plex", input }`; unknown `kind` is rejected cleanly.

### Socket events (server -> client)
- `chat { id, from: {id,name,color}, text, ts }`
- `presence { type: "joined"|"left", user, users }`
- `player:state { playing, time, at, action, by }` (sent to everyone except the sender)
- `video:changed { video, stream, by }` (broadcast to everyone INCLUDING the sender, via `io.to`)
- `stream:restart { epoch, offset, state }` (Stage 2 only; to others with `by`, to the sender without)
- `store.failReady` lets `connect_error` reject `store.ready` when no session exists; `joinRoom`
  short-circuits on the stored code and dedupes by code (`store.joining`); `chat`/`presence` are NOT
  wired in `roomClient` — the room page subscribes.
- The room page registers `store.onRejoined` on mount but does NOT clear it in its own cleanup;
  the lobby's mount `leaveRoom()` (which nulls `onRejoined`) handles that, and the room page's
  fatal re-join path calls `leaveRoom()` before rendering the fatal state.

## Video-switch decisions
- A new video resets the room to paused at 0:00 (`{ …built, rev: prev.rev+1, playing: false, time: 0, at: Date.now() }`);
  autoplay is deliberately avoided (browsers block autoplay without prior user interaction).
- `store.joined` is refreshed on `video:changed` (video + stream) so a player remount
  (keyed `${video.id}:${video.rev}`) does not resurrect the old video.
- Late joiners/reconnects need no work: `enter()` already returns `room.video` (+ `room.stream`).
- Accepted trade-off: a stray `player:update` from the old video can land right after a switch and
  be applied to the new video (rare, harmless); optional follow-up is to include the video id in
  `player:update` and drop mismatches server-side.
- `video:change` reuses the chat handler's exact error strings and sits immediately after
  `player:update` in `lib/chat.js`; it is async and re-checks room+user after the await.
- `changeVideo(source, hostPassword)` is a standalone Promise (not on `emitWithTimeout`, which needs `me`):
  5s timeout, rejects "Not connected." when there is no socket, resolves on `{ ok: true }`.
- The `video:changed` listener lives in `getSocket()` (refreshes `store.joined`); the room page
  subscribes for UI updates, like `chat`/`presence`.
- Room page change-video UI: topbar "Change video" button toggles `changing`; the form is a
  `<SourcePicker>` (lobby and room share it); `submitVideo` validates in the picker then
  `await changeVideo(source, hostPassword)`; `onVideoChanged` updates `room.video`/`room.stream`.

## Plex shared streaming (branch `feat/plex-cc`; plan: PLAN.md)
- Data model: `room.video = { kind, id, title?, durationSec?, rev, playing, time, at }` (kind "youtube"|"plex");
  `room.stream = { epoch, offset }` for Plex, `null` for YouTube. Positions are MOVIE seconds; the player
  converts to video time as `moviePos - stream.offset`. `rev` starts at 0, +1 per `video:change`; the player
  key is `${id}:${rev}`. `epoch` starts at 0, +1 per transcode restart, continues across `video:change`
  (Plex→Plex: old epoch + 1), never resets; stays 0 if pre-flight 3.3 shows Plex serves far-ahead segments
  itself (then Stage 2 is skipped: no `seekTo`/`stream:restart`, native controls).
- Server: `lib/plex.js` (API client, env read at call time), `lib/segment-cache.js` (byte budget, in-flight
  dedupe), `lib/stream-session.js` (one transcode per room on `globalThis.__plexSessions`, lazy start on the
  first `index.m3u8`, playlist rewriting), `lib/plex-http.js` (`/plex/*` intercepted in `server.js` before Next).
  `stopRoom(code)` is a no-op for YouTube/unknown rooms; runs on room deletion (60 s timer), not on the last
  leave. Stage 1: no idle-stop while the room has users.
- Routes: `GET /plex/search?q=` (header `x-host-password`; 401 bad password, 503 unconfigured);
  `GET /plex/<room>/<epoch>/index.m3u8|pl?id=|seg?id=` → 404 non-Plex room/unknown id, 410 stale epoch
  (the player then waits up to 8 s for `stream:restart`).
- Security: `HOST_PASSWORD` compared via `timingSafeEqual` on SHA-256 digests (throws on length
  mismatch); same check for `/plex/search`; never logged/echoed. No open proxy: only URLs from playlists
  fetched from Plex, origin-checked, rewritten to opaque ids. `X-Plex-Token` is header-only, stripped from
  playlists, redacted in logs, never in browser traffic. Per-socket rate limit on Plex create/change;
  handlers re-check room+user after every await.
- Credentials: `PLEX_URL`/`PLEX_TOKEN`/`HOST_PASSWORD` in a local `.env` (gitignored); defaults
  `MAX_BITRATE_KBPS=3000`, `CACHE_MB=256` (256 MB ≈ 6 min at 3 Mbps; ~1.35 GB per viewer-hour).
- Client: `lib/plex-parse.js` (`parsePlexItem`: bare id, app.plex.tv link, `/library/metadata/<id>`);
  `components/HlsSyncedPlayer.jsx` (delivered verbatim; movie vs video time; lazy hls.js; 410 → wait for
  `stream:restart`); `components/SourcePicker.jsx` (lobby + change form); `searchPlex(q)` in `roomClient`.
- Gotchas: `player:update` must spread `room.video` (`{...prev, …}`) — the old rebuild dropped
  `kind`/`rev`/`title`; Plex seek targets clamp to `[0, durationSec]`; `HlsSyncedPlayer`'s `room` prop is
  the lowercase room code; the native seek bar spans only the current transcode window (Stage 2 needs a
  custom bar for full-movie scrubbing).

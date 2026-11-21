# CONTEXT: meandyoutube

Anonymous YouTube watch-party app (Next.js 15 app router + Socket.IO on a custom server, port 3001).
No accounts: each browser gets an auto-generated username and palette color; rooms evaporate when empty.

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
  after a dropped connection (including `{ ok: false }` for a closed room).
- Lobby mount calls `leaveRoom()` — browser-back from a room leaves the room.
- Invite link format is now `/<code>`; old `/?room=code` links are redirected by the lobby.
- `<SyncedPlayer>` is unchanged; it reads `socket` and `clockRef.current.offset`, and
  `store.clock` keeps the ref shape `{ current: { offset } }`.
- Identity is client-owned: `lib/identity.js` generates `{ id, name, color }` once per browser
  and persists it in localStorage. The server only sanitizes what it receives; it never invents
  usernames.
- The client-generated `id` (8 random chars) doubles as the user id, so a reconnecting client
  reuses it via the stored session. The server's `randomUUID` is only the fallback when no valid
  id is sent.
- `color` is optional end-to-end: an absent or malformed hex on the server falls back to one
  fixed default color, `#6b7280`, keeping the API backward compatible with older clients.
- The server's room-code word lists (ADJ/NOUN) and the "Guest" name fallback are unchanged.
- Pages keep the existing hue-from-id tint as a rendering fallback for any user object that
  lacks a stored color.
- Identity loads in a mount-only (client-only) `useEffect` to avoid an SSR hydration mismatch.
- `lib/identity.js` reads `globalThis.crypto.getRandomValues` (WebCrypto, present in Node 19+
  and all modern browsers) for the 8-char id, with a `Math.random` fallback; word/palette picks
  use plain `Math.random`.
- The stored session carries `{ code, name, userId, color }`; the reconnect re-join re-sends the
  color.
- The lobby identity line is a plain `<p>` (no new CSS class); the Create button is disabled
  until the identity is loaded (`!me`).

## Naming / API conventions
- `lib/roomClient.js` exports: `store`, `getSocket()`, `createRoom(me, videoId)`,
  `joinRoom(code, me)`, `leaveRoom()`.
- `store` shape: `{ socket, ready, clock: { current: { offset } }, session, joined, joining,
  onRejoined }`; `joined` holds the last server ack `{ ok, room, you, users, history, video }`.
- `store.onRejoined(res)` receives the full re-join ack, including `{ ok: false, error }`.
- `leaveRoom()` is idempotent: safe to call with no socket/session.
- localStorage key: `meandyoutube-identity` (JSON of `{ id, name, color }`).
- Identity shape: `{ id: <8 random chars>, name: "<adjective> <animal>", color: "#rrggbb" }`.
- Word lists: exactly 16 lowercase adjectives, 20 lowercase animals.
- Palette (10 hex): #ef4444 #f97316 #eab308 #22c55e #14b8a6 #3b82f6 #8b5cf6 #ec4899 #f59e0b #6b7280.
- Server color rule: accept only `/^#[0-9a-f]{6}$/i`; missing/invalid → fixed default `#6b7280`
  (`lib/chat.js` `cleanColor` + `DEFAULT_COLOR`).
- User object broadcast in roster/presence: `{ id, name, color }`.
- Invite link: `/<code>` (e.g. `https://host/amber-fox-42`); legacy `/?room=code` is redirected
  by the lobby.

### Socket events (client -> server)
- `clock` -> ack(serverTimeMs)
- `room:create { name, video, color? }` -> ack `{ ok, room, you, users, history, video }` | `{ ok:false, error }`
- `room:join { room, name, userId?, color? }` -> ack as above
- `room:leave`
- `chat "text"` -> ack `{ ok }` | `{ ok:false, error }`
- `player:update { playing, time }`

### Socket events (server -> client)
- `chat { id, from: {id,name,color}, text, ts }`
- `presence { type: "joined"|"left", user: {id,name,color}, users: [{id,name,color}] }`
- `player:state { playing, time, at, action, by }` (sent to everyone except the sender)
- Step 1: `store.failReady` lets `connect_error` reject `store.ready` when no session exists, so
  create/join fail fast with the unreachable-server message; `joinRoom` short-circuits
  case-insensitively on the stored code and dedupes concurrent joins by code (`store.joining`);
  `chat`/`presence` are NOT wired in `roomClient` — the room page subscribes to both.
- The room page registers `store.onRejoined` on mount but does NOT clear it in its own cleanup;
  the lobby's mount `leaveRoom()` (which nulls `onRejoined`) handles that, and the room page's
  fatal re-join path calls `leaveRoom()` before rendering the fatal state.

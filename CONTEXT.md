# CONTEXT: meandyoutube

Anonymous YouTube watch-party app (Next.js + Socket.IO). No accounts: each browser
gets an auto-generated username and palette color; rooms evaporate when empty.

## Architectural decisions
- Identity is client-owned: `lib/identity.js` generates `{ id, name, color }` once
  per browser and persists it in localStorage. The server only sanitizes what it
  receives; it never invents usernames.
- The client-generated `id` (8 random chars) doubles as the user id, so a
  reconnecting client reuses it via `sessionRef`. The server's `randomUUID` is
  only the fallback when no valid id is sent.
- `color` is optional end-to-end: an absent or malformed hex on the server falls
  back to a deterministic color derived from the user id, keeping the API
  backward compatible with older clients.
- The server's room-code word lists (ADJ/NOUN) and the "Guest" name fallback are
  untouched by this change.
- `app/page.jsx` keeps the existing hue-from-id tint as a rendering fallback for
  any user object that lacks a stored color.
- Identity loads in a mount-only (client-only) `useEffect` to avoid an SSR
  hydration mismatch.
- `lib/identity.js` reads `globalThis.crypto.getRandomValues` (WebCrypto, present
  in Node 19+ and all modern browsers) for the 8-char id, with a `Math.random`
  fallback; word/palette picks use plain `Math.random`.
- `sessionRef` carries `{ code, name, userId, color }`; `applyJoined(res, name, color)`
  takes the color as a third argument so the reconnect re-join re-sends it.
- The lobby identity line is a plain `<p>` (no new CSS class); the Create button is
  also disabled until the identity is loaded (`!me`).

## Naming / API conventions
- localStorage key: `meandyoutube-identity` (JSON of `{ id, name, color }`).
- Identity shape: `{ id: <8 random chars>, name: "<adjective> <animal>", color: "#rrggbb" }`.
- Word lists: exactly 16 lowercase adjectives, 20 lowercase animals.
- Palette (10 hex): #ef4444 #f97316 #eab308 #22c55e #14b8a6 #3b82f6 #8b5cf6 #ec4899 #f59e0b #6b7280.
- Server color rule: accept only `/^#[0-9a-f]{6}$/i`; otherwise derive from the user id.
- Derive function (`lib/chat.js` `colorFor`): 31-multiplier char-code hash kept in a
  32-bit unsigned int (`h = (h*31 + charCode) >>> 0`), index `h % 10` into the palette.
- User object broadcast in roster/presence: `{ id, name, color }`.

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

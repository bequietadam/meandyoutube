# PLAN: meandyoutube — split the room into its own route

> Model budget: ~4 steps. Each step touches at most 1–2 files and 1 logical unit.
> Context rule: each step may read **only** the files listed under "Reads".
> **No `git commit` in steps 1–3.** The single commit (branch `feat/room-page-cc`,
> already created and checked out) happens in step 4 only.

Status legend: `TODO` / `IN_PROGRESS` / `DONE` / `BLOCKED`

## Assumptions
- `store.clock` is ref-shaped: `{ current: { offset } }`, so `<SyncedPlayer clockRef={store.clock}>` keeps reading `clockRef.current.offset` unchanged.
- `joinRoom(code, me)` short-circuits: if `store.joined` exists with `room === code` and `you.id === me.id`, it resolves with the stored ack and emits nothing — this is the empty-page fix after create → navigate.
- `store.onRejoined` is a hook the room page registers; it receives the full re-join ack, **including** `{ ok: false, error }`; the page decides the fatal state.
- Step 3 recovers the pre-rewrite room JSX from git history (`git show HEAD:app/page.jsx`, the room branch ~lines 215–283), because step 2 has already replaced the working-tree file with the lobby.
- `leaveRoom()` is idempotent: safe to call when no socket/session exists (the lobby mount calls it unconditionally).

## Step 1 — Extract the shared client into `lib/roomClient.js`
- **Goal:** Move the socket lifecycle, clock sync, create/join, and reconnect re-join out of `app/page.jsx` into a module-level `store` that survives Next.js client-side navigation.
- **Reads:** `app/page.jsx`
- **Writes:** `lib/roomClient.js`
- **Acceptance:** `node --check lib/roomClient.js` exits 0; the module exports exactly `store`, `getSocket`, `createRoom`, `joinRoom`, `leaveRoom`; it imports `socket.io-client` and no React.
- **Status:** DONE
- **Summary:** `lib/roomClient.js` created verbatim: module-level `store` (survives client-side nav) with lazy `getSocket()`, best-of-4 `syncClock`, reconnect re-join via `store.onRejoined`, `createRoom`/`joinRoom` with `joining` dedupe and join short-circuit, idempotent `leaveRoom()`. `node --check` exits 0; exports exactly `store, getSocket, createRoom, joinRoom, leaveRoom`; imports `socket.io-client`, no React. No other files touched; no commit (step 4 only).

Module scope (NOT component scope) state:
- `store = { socket: null, ready: null, clock: { current: { offset: 0 } }, session: null, joined: null, joining: null, onRejoined: null }`
  - `session`: `{ code, name, userId, color }` — used to re-join after a dropped connection.
  - `joined`: the last successful create/join ack `{ ok, room, you, users, history, video }`.
  - `joining`: in-flight create/join promise (dedupe so double-clicks can't fire two emits).
- `getSocket()` — lazy `io(SOCKET_URL, { transports: ["websocket"] })` (same `NEXT_PUBLIC_SOCKET_URL` rule as today). On `connect`: run `syncClock` (best of 4 pings, as in the current page), resolve `store.ready`, and if `store.session` exists, re-emit `room:join` with the stored session and pass the ack to `store.onRejoined?.(res)`; on a failed re-join clear `store.session`/`store.joined` first. `connect_error` disconnects and nulls `store.socket` **only when there is no session** (in-room: keep retrying quietly). `chat`/`presence` events are NOT wired here — the room page subscribes on its own.
- `createRoom(me, videoId)` → dedupe via `store.joining`; `socket.timeout(8000).emitWithAck("room:create", { name: me.name, video: videoId, color: me.color })`; on success set `store.session` and `store.joined`, resolve with the ack.
- `joinRoom(code, me)` → short-circuit per Assumption 2; otherwise `room:join` with `{ room: code, name: me.name, color: me.color }` (no `userId` on a fresh join); same session/joined bookkeeping.
- `leaveRoom()` → `socket?.emit("room:leave")`, `socket?.disconnect()`, then null `socket`, `ready`, `session`, `joined`, `joining`, `onRejoined`.

## Step 2 — Rewrite `app/page.jsx` as lobby-only
- **Goal:** Turn the home page into a pure lobby with zero socket state: creating and joining only `router.push("/<code>")`.
- **Reads:** `app/page.jsx`, `lib/roomClient.js`
- **Writes:** `app/page.jsx`
- **Acceptance:** `grep -n "socket.io-client\|SyncedPlayer" app/page.jsx` matches nothing; `grep -n "router.push" app/page.jsx` shows the create and join handlers; the file renders only the lobby (no topbar/stage/sidebar JSX).
- **Status:** DONE
- **Summary:** `app/page.jsx` rewritten verbatim as a pure lobby: mount effect loads identity, calls `leaveRoom()`, and redirects legacy `?room=code` → `/<code>`; create validates `parseVideoId`, `createRoom(me, id)` → `router.push("/<code>")`; join just `router.push`. All socket refs, room JSX, and `SyncedPlayer`/`io` imports are gone.

Behavior:
- Client-only mount effect loads identity via `loadOrCreateIdentity()`; the Create button stays disabled until `me` is set (as today).
- Mount effect also: `leaveRoom()` (browser-back = leave room), and if `?room=code` is present in the query string → `router.replace("/" + code)` (old-style invite links redirect to the new format).
- "Create a room": validate with `parseVideoId` (inline error for bad links, as today), `const res = await createRoom(me, videoId)`, then `router.push("/" + res.room)`.
- "Join" form: just `router.push("/" + code.trim())` — no socket, no busy state; join errors (bad code, no room) surface on the room page.
- Delete: all socket refs, `getSocket`, `syncClock`, `applyJoined`, `reset`, the room JSX branch, and the `SyncedPlayer`/`io` imports.

## Step 3 — New room route `app/[code]/page.jsx`
- **Goal:** A `/<code>` page that joins the room through the shared module and renders the topbar, `<SyncedPlayer>`, people chips, and chat.
- **Reads:** `lib/roomClient.js`, `components/SyncedPlayer.jsx` (room markup is copied from `git show HEAD:app/page.jsx`)
- **Writes:** `app/[code]/page.jsx`
- **Acceptance:** the mount effect calls `joinRoom(code, me)`; `store.onRejoined` is registered and cleared on unmount; the fatal "no room" state renders a back-to-home button; `<SyncedPlayer>` receives `videoId, initial, socket, clockRef={store.clock}, apiRef, onRemote`. Full compile check happens in step 4.
- **Status:** DONE
- **Summary:** `app/[code]/page.jsx` created verbatim: mount loads identity and calls `joinRoom(code, me)` (short-circuits to the stored ack); `store.onRejoined` registered to re-apply state on reconnect (fatal path calls `leaveRoom()` first); fatal state renders a "Back to home" button; renders topbar, `<SyncedPlayer>` with `videoId, initial, socket, clockRef={store.clock}, apiRef, onRemote`, people chips, and chat. All acceptance markers grep-verified in the written file; no other files touched, no commit (step 4 only).

Behavior:
- `useParams()` → `code`; client-only identity load (same pattern as the lobby).
- Mount: `const res = await joinRoom(code, me)` (short-circuits to the stored response if the room was just created — the empty-page fix). On `res.ok`: set room/users/items/video state; on a re-join, `playerApiRef.current?.applyState(res.video)` to catch up.
- Register `store.onRejoined = (res2) => res2.ok ? applyJoined(res2) : setFatal("The room closed while you were away.")` (re-join also re-applies `applyState`); clear the hook on unmount — do NOT disconnect there (leaving the room is the lobby's job; its mount calls `leaveRoom()`).
- Wire `socket.on("chat")` / `socket.on("presence")` from `getSocket()` for the log and people list (same rendering as the old page, including the hue-from-id `tint` fallback for missing colors).
- On `res.ok === false`: fatal state — error text plus a "Back to home" button (`router.push("/")`).
- Topbar: copy code, copy invite link (now `${window.location.origin}/${code}`), and Leave → `leaveRoom()` then `router.push("/")`.

## Step 4 — Verify and make the single commit
- **Goal:** Verify the build and the server syntax, then make the one and only git commit on `feat/room-page-cc`.
- **Reads:** —
- **Writes:** — (commit only, no file edits)
- **Acceptance:** `npm run build` exits 0; `node --check server.js` and `node --check lib/roomClient.js` exit 0; `git log --oneline -1` on `feat/room-page-cc` shows exactly one new commit covering `lib/roomClient.js`, `app/page.jsx`, `app/[code]/page.jsx` (steps 1–3 added no commits).
- **Status:** DONE
- **Summary:** `npm run build` exits 0; `node --check server.js` and `node --check lib/roomClient.js` exit 0. Working tree matched exactly the five expected files; single commit on `feat/room-page-cc` covering `lib/roomClient.js`, `app/page.jsx`, `app/[code]/page.jsx`, `PLAN.md`, `CONTEXT.md`; tree clean after commit.

Commit message: `Move room state into lib/roomClient.js; split lobby and room into separate routes` (stage `lib/roomClient.js`, `app/page.jsx`, `app/[code]/page.jsx`, plus `CONTEXT.md`/`PLAN.md` if changed).

## Cross-step notes
- **No commits in steps 1–3** — the single final commit is step 4, on `feat/room-page-cc` (branch already exists and is checked out).
- `store` contract (step 1 → steps 2–3): `store = { socket, ready, clock: { current: { offset } }, session, joined, joining, onRejoined }`; `getSocket()`; `createRoom(me, videoId) → Promise<ack>`; `joinRoom(code, me) → Promise<ack>`; `leaveRoom()`.
- Server ack shape (unchanged): `{ ok, room, you, users, history, video }` | `{ ok: false, error }`.
- Unchanged on purpose: `components/SyncedPlayer.jsx` (props `videoId, initial, socket, clockRef, apiRef, onRemote`), `lib/identity.js` (`loadOrCreateIdentity()` → `{ id, name, color }`), `lib/youtube.js` (`parseVideoId`), and the whole server socket API (`clock`, `room:create`, `room:join`, `room:leave`, `chat`, `player:update` → `chat`, `presence`, `player:state`).
- Invite link format is now `/<code>`; old `/?room=code` is redirected by the lobby.

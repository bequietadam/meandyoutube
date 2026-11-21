# HANDOFF — meandyoutube

Anonymous YouTube watch-party app (Next.js 15 + Socket.IO, no accounts).
State: COMPLETE — room split done, reviewed, committed on `feat/room-page-cc`.

## DONE
- Room state moved out of the page into `lib/roomClient.js`: module-level `store` (socket, ready/failReady, clock `{current:{offset}}`, session, joined, joining dedupe, onRejoined) that survives Next client-side navigation.
- `app/page.jsx` is now lobby-only: identity + create/join only; create → `createRoom()` then `router.push("/<code>")`; join → push; legacy `/?room=code` redirected to `/<code>`; lobby mount calls `leaveRoom()`.
- New `app/[code]/page.jsx` room route: joins via `joinRoom(code, me)` (short-circuits to the stored ack — the empty-page fix), fatal "no room" state with back-to-home, reconnect results via `store.onRejoined`, SyncedPlayer wired with `store.socket` / `store.clock`.
- Single commit `1f84097` on `feat/room-page-cc` (5 files: the 3 above + PLAN.md + CONTEXT.md). `npm run build` passes; routes `/`, `/_not-found`, `/[code]`.

## NEXT
- None — feature complete. Optional follow-ups (not scheduled):
  1. Server-side ownership check for the client-supplied `userId` (a client can evict/replace a matching stale entry).
  2. Name dedup / collision handling (320 possible names; plausible in a 50-user room).
  3. Manual browser test of: create → land in room, invite link `/<code>`, reconnect after network drop, Leave button, browser-back to lobby.

## REMAINING
- None.

## Key decisions & gotchas
- Socket + room state live in `lib/roomClient.js` module scope — never re-create the socket in a page effect; pages share `store`.
- `joinRoom` short-circuits on `store.joined.room === code` (case-insensitive); `joining` dedupes concurrent joins (React strict mode double-mount).
- The room page does NOT clear `store.onRejoined` in its cleanup; the lobby's mount `leaveRoom()` nulls it (and the fatal re-join path calls `leaveRoom()` first).
- `leaveRoom()` is idempotent; lobby mount calls it unconditionally.
- `SyncedPlayer` is unchanged: props `videoId, initial, socket, clockRef, apiRef, onRemote`; `store.clock` is ref-shaped on purpose.
- Server API unchanged (`clock`, `room:create`, `room:join`, `room:leave`, `chat`, `player:update` → `chat`, `presence`, `player:state`).
- Commit style for this project: one commit per logical chunk at the end of the work, not per step (user preference).
- Dev: `npm run dev` (port 3001). Build: `npm run build`.

## Open BLOCKED items
- None.

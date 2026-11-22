# HANDOFF — meandyoutube

Anonymous YouTube watch-party app (Next.js 15 + Socket.IO, no accounts).
State: COMPLETE — room split + change-video + local events done, reviewed, committed on `feat/room-page-cc`.

## DONE
- Room state in `lib/roomClient.js` module-level `store`; lobby `app/page.jsx`; room route `app/[code]/page.jsx` (commit `1f84097`).
- Change-video: server `video:change` handler, `changeVideo()` + `video:changed` listener in `roomClient`, room-page UI (commit `2c7c6a6`). User's refresh fix + field position in `f3dac08`.
- Local events (commit `8b5ddf9`): `SyncedPlayer` gained an `onLocal` prop — `emit` derives `action` (play/pause/seek) BEFORE overwriting `shared`, emits as before, then calls `onLocalRef.current?.({ action, time })`; `apply()` (remote path) never calls `emit`, so no false "You…" lines. Room page: `describe`/`addEvent` helpers, `onRemote` ("Name …") and `onLocal` ("You …") both append `type:"event"` items; `onLocal={onLocal}` passed to the player.
- `npm run build` passes (4/4 pages); `node --check` clean.

## NEXT
- None — feature complete. Optional follow-ups (not scheduled):
  1. Stray `player:update` from the old video can land right after a video switch (rare/harmless; fix: include video id in the payload, drop mismatches server-side).
  2. Server-side ownership check for the client-supplied `userId`.
  3. Name dedup / collision handling (320 possible names).
  4. `feat/room-page-cc` is ahead of origin (not pushed — user to push/merge when ready).

## REMAINING
- None.

## Key decisions & gotchas
- Socket + room state live in `lib/roomClient.js` module scope — never re-create the socket in a page effect; pages share `store`.
- Player event split: remote actions arrive as `player:state` (server excludes the sender) → `onRemote`; local actions are reported client-side via `onLocal` → "You …" lines. Never double-report.
- In `SyncedPlayer.emit`, `action` must be computed BEFORE `shared.playing` is overwritten, else every local action logs as "seek".
- `video:changed` uses `io.to(code)` (sender included); new video resets to `{playing:false, time:0}` (deliberate).
- `store.joined` refreshed on `video:changed` so remounts don't resurrect the old video; player switches via `key={videoId}`.
- The room page does NOT clear `store.onRejoined` in its cleanup; the lobby's mount `leaveRoom()` nulls it.
- `joinRoom` short-circuits on `store.joined.room === code` (case-insensitive); `joining` dedupes concurrent joins.
- Server API: `clock`, `room:create`, `room:join`, `room:leave`, `chat`, `player:update`, `video:change` → `chat`, `presence`, `player:state`, `video:changed`.
- Commit style: one commit per logical chunk at the end of the work, not per step (user preference).
- Dev: `npm run dev` (port 3001). Build: `npm run build`.

## Open BLOCKED items
- None.

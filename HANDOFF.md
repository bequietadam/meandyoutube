# HANDOFF — meandyoutube

Anonymous YouTube watch-party app (Next.js 15 + Socket.IO, no accounts).
State: COMPLETE — room split + change-video done, reviewed, committed on `feat/room-page-cc`.

## DONE
- Room state lives in `lib/roomClient.js` module-level `store` (survives client-side navigation); `app/page.jsx` is lobby-only; `app/[code]/page.jsx` is the room route (commit `1f84097`).
- Change-video feature (commit `2c7c6a6`): server `video:change` handler in `lib/chat.js` (validates with `parseVideoId`, shares chat's `sent` rate limit, resets `room.video` to paused 0:00, broadcasts `video:changed {video, by}` to everyone incl. sender); `changeVideo()` export + `video:changed` listener refreshing `store.joined` in `lib/roomClient.js`; room-page UI — "Change video" toggle in topbar, conditional input row, `onVideoChanged` listener that swaps the player via `key={videoId}` (no SyncedPlayer changes).
- `npm run build` passes (4/4 pages); `node --check` clean for server + roomClient.

## NEXT
- None — feature complete. Optional follow-ups (not scheduled):
  1. Stray `player:update` from the old video can land right after a switch and apply to the new one (rare/harmless; fix: include video id in the payload, drop mismatches server-side).
  2. Server-side ownership check for the client-supplied `userId` (a client can evict/replace a matching stale entry).
  3. Name dedup / collision handling (320 possible names; plausible in a 50-user room).
  4. `feat/room-page-cc` is 1 commit ahead of origin (not pushed — user to push/merge when ready).

## REMAINING
- None.

## Key decisions & gotchas
- Socket + room state live in `lib/roomClient.js` module scope — never re-create the socket in a page effect; pages share `store`.
- `video:changed` uses `io.to(code)` (NOT `socket.to`) so the sender reacts too; new video always resets to `{playing:false, time:0}` (deliberate — autoplay would be blocked).
- `store.joined` is refreshed on `video:changed` so a remount (strict mode) doesn't resurrect the old video; `SyncedPlayer` switches via `key={videoId}`.
- The room page does NOT clear `store.onRejoined` in its cleanup; the lobby's mount `leaveRoom()` nulls it.
- `joinRoom` short-circuits on `store.joined.room === code` (case-insensitive); `joining` dedupes concurrent joins.
- Server API: `clock`, `room:create`, `room:join`, `room:leave`, `chat`, `player:update`, `video:change` → `chat`, `presence`, `player:state`, `video:changed`.
- Commit style: one commit per logical chunk at the end of the work, not per step (user preference).
- Dev: `npm run dev` (port 3001). Build: `npm run build`.

## Open BLOCKED items
- None.

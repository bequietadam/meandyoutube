# PLAN: meandyoutube — change the video from inside a room

> Model budget: ~4 steps. Each step touches at most 1–2 files and 1 logical unit
> (one function, one component, one test file).
> Context rule: each step may read **only** the files listed under "Reads".
> **No `git commit` in steps 1–3.** The single commit (branch `feat/room-page-cc`)
> happens in step 4 only.

Status legend: `TODO` / `IN_PROGRESS` / `DONE` / `BLOCKED`

## Assumptions
- Only ONE git commit — in step 4, on branch `feat/room-page-cc`. Steps 1–3 must NOT commit (user requirement).
- `video:change` shares chat's `sent` rate-limit counter (10 per 5s); no separate limiter is added.
- A new video resets the room to paused at 0:00 (`{ id, playing: false, time: 0, at: Date.now() }`);
  autoplay is deliberately avoided (browsers block autoplay for users without prior interaction).
- A stray `player:update` from the old video may land right after a switch and be applied to the
  new one; accepted as rare and harmless (optional follow-up: include the video id in
  `player:update` and drop mismatches server-side).
- Late joiners and reconnects need no work: `enter()` already returns `room.video`.

## Step 1 — Server: `video:change` handler in `lib/chat.js`
- **Goal:** Add a `video:change` socket handler that validates the video, resets the room's video to paused at 0:00, and broadcasts `video:changed` to the whole room including the sender.
- **Reads:** `lib/chat.js`
- **Writes:** `lib/chat.js`
- **Acceptance:** `node --check lib/chat.js` exits 0. The new `socket.on("video:change", (payload, ack) => ...)` sits right after `player:update`: looks up room/user, rate-limits with the shared `sent` counter (10 per 5s), validates `parseVideoId(obj(payload).video)`, sets `room.video = { id: videoId, playing: false, time: 0, at: Date.now() }`, then `io.to(code).emit("video:changed", { video: room.video, by: user.name })` (io.to, NOT socket.to — sender included) and `reply(ack, { ok: true })`. The two protocol comment lines (`video:change` client→server, `video:changed` server→client) are added to the header comments.
- **Status:** DONE
- **Summary:** Added `video:change` handler right after `player:update` in `lib/chat.js`: room/user lookup, shared `sent` rate limit (10/5s), `parseVideoId` validation, resets `room.video` to paused at 0:00, broadcasts `video:changed {video, by}` via `io.to` (sender included), acks `{ok:true}`. Both protocol comment lines added to the header. `node --check` passes for `lib/chat.js` and `server.js`.

## Step 2 — Client: `video:changed` listener + `changeVideo()` in `lib/roomClient.js`
- **Goal:** Keep `store.joined` current on `video:changed` and export `changeVideo(videoId)` so the room page can switch the video with an ack.
- **Reads:** `lib/roomClient.js`
- **Writes:** `lib/roomClient.js`
- **Acceptance:** `node --check lib/roomClient.js` exits 0. Inside `getSocket()`, right after the `connect_error` handler: `s.on("video:changed", ({ video }) => { if (store.joined) store.joined = { ...store.joined, video }; })` (keeps the cached join response current so a remount doesn't resurrect the old video). New export at the bottom: `changeVideo(videoId)` — rejects if no socket, else `store.socket.timeout(5000).emit("video:change", { video: videoId }, (err, res) => ...)` with the standard error messages ("The server didn’t respond. Try again." / `res.error`).
- **Status:** DONE
- **Summary:** Added `s.on("video:changed", ...)` inside `getSocket()` right after the `connect_error` handler, refreshing `store.joined = { ...store.joined, video }` when present. Added `changeVideo(videoId)` export at the bottom: rejects with "Not connected." if no socket, else `store.socket.timeout(5000).emit("video:change", { video: videoId }, ...)` with the standard error messages. `node --check` exits 0.

## Step 3 — Room page: change-video UI in `app/[code]/page.jsx`
- **Goal:** Add a "Change video" topbar button, an input row, and a `video:changed` handler so any user in the room can switch the video.
- **Reads:** `app/[code]/page.jsx`
- **Writes:** `app/[code]/page.jsx`
- **Acceptance:** The page imports `parseVideoId` and `changeVideo`; new state `changing` (input open) + `newVideo`; new `onVideoChanged({ video, by })` handler (updates `room.videoId`/`room.initial` via `setRoom` and appends an event item "`${by}` changed the video") registered and unregistered with the other socket listeners in the big `useEffect`; new `submitVideo` submit handler (validate with `parseVideoId`, `await changeVideo(id)`, clear state, catch errors); a "Change video" button inside `.actions` before "Copy invite link" that toggles `changing`; right after `</header>` a conditional form row (`className="joinrow card"`, input + "Switch" button) rendered when `changing`.
- **Status:** DONE
- **Summary:** Added imports (`parseVideoId`, `changeVideo`), state `changing`/`newVideo`, `onVideoChanged({video, by})` (updates `room.videoId`/`initial`, appends "`${by}` changed the video" event) registered/unregistered in the big `useEffect`, `submitVideo` handler (validate → `await changeVideo(id)` → clear state, catch errors), "Change video" button before "Copy invite link" toggling `changing`, and the conditional `joinrow card` form (input + "Switch") right after `</header>`. All other code verbatim; no commit made.

## Step 4 — Verify and single final commit
- **Goal:** Verify the whole change set and make exactly one git commit on branch `feat/room-page-cc`.
- **Reads:** —
- **Writes:** — (git commit of the steps 1–3 changes; no new files)
- **Acceptance:** `node --check lib/chat.js`, `node --check lib/roomClient.js`, and `npm run build` all pass. Exactly one new commit exists on `feat/room-page-cc` covering `lib/chat.js`, `lib/roomClient.js`, and `app/[code]/page.jsx`; no commits were made during steps 1–3.
- **Status:** DONE
- **Summary:** `npm run build` exits 0; `node --check` passes for `lib/chat.js` and `lib/roomClient.js`.
  Working tree held exactly the five expected modifications (steps 1–3 made no commits).
  Single commit on `feat/room-page-cc` covering `lib/chat.js`, `lib/roomClient.js`, `app/[code]/page.jsx`, `PLAN.md`, `CONTEXT.md`; `HANDOFF.md` left unstaged.

## Cross-step notes
- Steps 1–3 must NOT commit; the single final commit happens in step 4 on branch `feat/room-page-cc`.
- Protocol: `video:change {video}` client→server → ack `{ ok: true }` | `{ ok: false, error }`
  (rate-limited, shares chat's `sent` counter). `video:changed {video, by}` server→client is
  broadcast to everyone INCLUDING the sender (`io.to`, not `socket.to`).
- New video resets to `{ id, playing: false, time: 0, at: Date.now() }` — paused at 0:00 on purpose.
- `store.joined` is refreshed on `video:changed` so a `SyncedPlayer` remount (`key={videoId}`)
  does not resurrect the old video.
- `SyncedPlayer` is unchanged: remounting via `key={videoId}` is the whole client-side playback switch.
- No late-joiner/reconnect work: `enter()` already returns `room.video`.

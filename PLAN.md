# PLAN: meandyoutube — show your own playback actions in the room log

> Model budget: ~3 steps. Each step touches at most 1–2 files and 1 logical unit
> (one function, one component, one test file).
> Context rule: each step may read **only** the files listed under "Reads".
> **No `git commit` in steps 1–2.** The single commit (branch `feat/room-page-cc`)
> happens in step 3 only.

Status legend: `TODO` / `IN_PROGRESS` / `DONE` / `BLOCKED`

## Assumptions
- Only ONE git commit — in step 3, on branch `feat/room-page-cc`. Steps 1–2 must NOT commit (user requirement: no per-step commits).
- There is NO `HlsSyncedPlayer.jsx` in this project — the only player component is `components/SyncedPlayer.jsx`, so nothing is done for an HLS player (out of scope).
- `emit` inside `SyncedPlayer` is only called for local actions (play/pause press, scrub, video end); remote updates flow through `apply()`, which never calls `emit` — so no false "You …" lines from remote echoes.
- The server keeps echoing `player:state` to everyone EXCEPT the sender (no server change); the sender's own line comes from the new client-side `onLocal` callback.
- The room log already renders `type: "event"` items as plain text lines (`.event`), so "You …" lines reuse the same item shape `{ type: "event", id: uid(), text }` as join/leave/remote lines — no new CSS or item type.

## Step 1 — Player: new `onLocal` prop in `components/SyncedPlayer.jsx`
- **Goal:** Make the player report each local playback action (play/pause/seek) to the caller via a new `onLocal` prop.
- **Reads:** `components/SyncedPlayer.jsx`
- **Writes:** `components/SyncedPlayer.jsx`
- **Acceptance:** The file shows: `onLocal` added to the props signature next to `onRemote`; `const onLocalRef = useRef(onLocal);` next to `onRemoteRef`; the existing effect becomes `useEffect(() => { onRemoteRef.current = onRemote; onLocalRef.current = onLocal; });`; and `emit` first computes `const action = playing !== shared.playing ? (playing ? "play" : "pause") : "seek";` BEFORE overwriting `shared`, then does the existing `shared` assignments + `socket.emit("player:update", { playing, time })`, then calls `onLocalRef.current?.({ action, time })`. No other changes.
- **Status:** DONE
- **Summary:** Added `onLocal` prop + `onLocalRef` to `SyncedPlayer`; effect now syncs both refs.
  `emit` computes `action` ("play"/"pause"/"seek") BEFORE overwriting `shared`, then emits `player:update` and calls `onLocalRef.current?.({ action, time })`.
  No other changes; no git commit (single commit reserved for step 3).

## Step 2 — Room page: "You …" log lines in `app/[code]/page.jsx`
- **Goal:** Log the local user's own play/pause/skip actions as "You …" event lines in the room log.
- **Reads:** `app/[code]/page.jsx`
- **Writes:** `app/[code]/page.jsx`
- **Acceptance:** The page shows: `const describe = (action, time) => action === "play" ? `played at ${fmt(time)}` : action === "pause" ? `paused at ${fmt(time)}` : `skipped to ${fmt(time)}`;`; `const addEvent = (text) => setItems((prev) => [...prev, { type: "event", id: uid(), text }]);`; `onRemote` rewritten as `(s) => { if (!s.by) return; addEvent(`${s.by} ${describe(s.action, s.time)}`); }`; new `const onLocal = ({ action, time }) => addEvent(`You ${describe(action, time)}`);`; and `onLocal={onLocal}` added to the `<SyncedPlayer>` element with all other props unchanged.
- **Status:** DONE
- **Summary:** Added `describe`/`addEvent` helpers; `onRemote` now uses them, and new `onLocal`
  logs "You played/paused/skipped …" lines as `type: "event"` items.
  `onLocal={onLocal}` wired to `<SyncedPlayer>`; no other changes; no git commit.

## Step 3 — Verify and single final commit
- **Goal:** Verify the change set and make exactly one git commit on branch `feat/room-page-cc`.
- **Reads:** —
- **Writes:** — (git commit of the steps 1–2 changes; no new files)
- **Acceptance:** `npm run build` exits 0 (both edited files are JSX, so `node --check` is not applicable — the build is the syntax gate). Exactly one new commit exists on `feat/room-page-cc` covering `components/SyncedPlayer.jsx` and `app/[code]/page.jsx` (plus `PLAN.md`/`CONTEXT.md` if updated); no commits were made during steps 1–2.
- **Status:** DONE
- **Summary:** `npm run build` exited 0; verified the tree held exactly the steps 1–2 changes (plus PLAN.md).
  Made the single commit on `feat/room-page-cc` covering `components/SyncedPlayer.jsx`, `app/[code]/page.jsx`, and `PLAN.md`.
  No commits in steps 1–2; `CONTEXT.md` (living session-bridge doc) left uncommitted by design.

## Cross-step notes
- Steps 1–2 must NOT commit; the single final commit happens in step 3 on branch `feat/room-page-cc` (user requirement).
- The action must be derived BEFORE `shared` is overwritten in `emit`: `playing !== shared.playing` distinguishes play/pause from seek; overwriting first would log every action as "seek".
- `apply()` (the remote path) does NOT call `emit`, so a remote `player:state` message produces only the "Name …" line via `onRemote`, never a "You …" line.
- `emit` is called only for local actions — play/pause press (`onStateChange`), scrub (poll jump > 1.2s), video end — so each local action yields exactly one "You …" line.
- No server change: `player:state` is still echoed to everyone except the sender; `lib/chat.js` is untouched.
- No `HlsSyncedPlayer.jsx` exists in this project; there is nothing to do there (out of scope).

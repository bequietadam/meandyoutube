# HANDOFF — meandyoutube

Anonymous YouTube watch-party app (Next.js 15 + Socket.IO, no accounts).
State: COMPLETE — all PLAN.md steps DONE, reviewed, committed on `feat/mvp`.

## DONE
- Identity: `lib/identity.js` — 16 lowercase adjectives × 20 animals, 10-hex palette, 8-char id; persisted in `localStorage["meandyoutube-identity"]` (SSR-safe, regenerates if corrupt).
- Server: `lib/chat.js` — users are `{ id, name, color }`; color sanitized (`#rrggbb`) else derived deterministically from id; room-code ADJ/NOUN lists and "Guest" fallback untouched.
- UI: `app/page.jsx` — Display-name input removed; read-only "You are: <name>" in lobby (in the user's color); name+color sent on create/join/reconnect (`sessionRef` carries color); chips + chat senders colored per user (`tint(id)` fallback).
- Commits: `ade5946` (feature), `665e873` (join-button identity guard). Working tree clean.

## NEXT
- None — feature complete. Optional follow-ups (not scheduled):
  1. Server-side ownership check for the client-supplied `userId` (a client can currently evict/replace a matching stale entry).
  2. Name dedup / collision handling (320 possible names; plausible in a 50-user room).

## REMAINING
- None.

## Key decisions & gotchas
- Identity is client-generated and client-trusted; the server only sanitizes (name ≤ 24 chars, color `#rrggbb`, id ≤ 64 chars).
- The client 8-char id doubles as the user id; reconnects reuse it via `sessionRef { code, name, userId, color }`.
- Identity loads in a mount-only `useEffect` (client-only, avoids SSR/hydration mismatch); Create AND Join buttons are gated on `me`.
- The server's ADJ/NOUN lists generate ROOM CODES (`amber-fox-42`), not usernames — don't mix them up.
- Hue-from-id `tint()` in `page.jsx` is the render fallback for any user object lacking a stored color.
- Commit style for this project: one commit per logical chunk at the end of the work, not per step (user preference).
- Dev: `npm run dev` (port 3001). Build: `npm run build`.

## Open BLOCKED items
- None.

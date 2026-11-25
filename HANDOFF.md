# HANDOFF — meandyoutube

Anonymous YouTube/Plex watch-party app (Next.js 15 + Socket.IO, no accounts).
State: PLEX SHARED STREAMING — Stage 1 COMPLETE, browser test PASSED, search/password UI removed. Branch `feat/plex-cc`.
PLAN closed: 29 DONE (steps 1–24, 28–32), 3 SKIPPED (25–27, GATE A).

## DONE
- Room split + change-video + own-notification events (committed; see git log).
- All 28 plan steps closed. Stage 1 verified: `npm run build` 0; 11/11 checklist items server-side/code-verified (step 24); GATE A branch confirmed in code (step 28: no `seekTo`/`stream:restart`, offset 0, native controls).
- Browser-level test PASSED (user, 2026-11-25): two real browsers + real Plex stream — title, play/pause sync, mid-playback join, refresh keeps the transcode, Plex↔YT switch, 60 s delete (checklist: BROWSER_TEST.md).
- Steps 29–32 (2026-11-25): search UI + host-password field removed from the client (picker = link/ID only); client no longer knows `hostPassword`/`searchPlex`; server create/change un-gated; `HOST_PASSWORD` now gates only server-side `GET /plex/search` (no client calls it).
- Local `.env` created (credentials), gitignored. CONTEXT.md ≤100 lines, current.

## NEXT
- None in PLAN.md. Only optional: user to confirm `PLEX_TOKEN` is a long-lived account token (not ≤48 h) — not verifiable via API.

## REMAINING
- None.

## Key decisions & gotchas
- GATE A (spec 3.3, tested via the public plex.direct relay 2026-11-23): Plex serves far-ahead segments itself in <1 s → no Stage 2; `stream` stays `{epoch:0,offset:0}`; native controls; no `seekTo`/`stream:restart`.
- REQUIRED: `directStream=0` in the transcode URL — `directStream=1` is BROKEN on the user's server (segments 404).
- Plex API returns JSON with `Accept: application/json`; client identity must be `meandyoutube`/`meandyoutube` (UUID + "Plex for Web" → 400). `/status/health` 404 → use `/ping`.
- Token validity NOT verifiable via API — user to confirm it is a long-lived account token, not a ≤48 h transient one.
- Token never reaches a browser: header-only upstream, opaque ids, redacted in logs. `HOST_PASSWORD` (env) gates only `GET /plex/search` via `x-host-password` (SHA-256 digest compare); create/change un-gated by design.
- Plex auto-kills idle transcodes (~15–30 s) → the 10 s pinger is REQUIRED while a session exists.
- v1 limitation: client-disconnect abort plumbed but ignored by stream-session (fetch finishes, discarded). Acceptable for v1.
- `player:update` must not drop video fields (step 14); `stopRoom` is a no-op for YouTube rooms/unknown codes.
- Commit style: `step N: <title>`, one commit per step. Dev: `npm run dev` (3001). Build: `npm run build`.

## Open BLOCKED items
- None.

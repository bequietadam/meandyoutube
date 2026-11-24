# HANDOFF — meandyoutube

Anonymous YouTube/Plex watch-party app (Next.js 15 + Socket.IO, no accounts).
State: PLEX SHARED STREAMING in progress — branch `feat/plex-cc`, plan approved (28 steps).
HANDOFF.md is refreshed after EVERY step (user request, 2026-11-23).

## DONE
- Room split + change-video + own-notification events (committed; see git log).
- PLAN.md for Plex: 28 steps. Steps 1–15 DONE: gate (GATE A), hls.js 1.7.4, `.env.example`, gitignore `.env`, `lib/plex-parse.js`, `lib/plex.js`, `lib/segment-cache.js`, `lib/stream-session.js` (+keep-alive pinger fix), `lib/plex-http.js`, `server.js` intercept (live: /plex/search→401, lobby→200), `lib/chat.js` complete: `buildVideo`/`safeEqualPassword`, async `room:create`, async `video:change` (epoch continues Plex→Plex, `stopRoom` on old Plex), `player:update` (spread, Plex clamp to `durationSec`), join ack + `video:changed` carry `stream`, delete timer calls `stopRoom`, header comment updated.
- Local `.env` created (credentials), gitignored. CONTEXT.md refreshed (committed in step 28). NOTE: CONTEXT.md is 115 lines (over the ≤100 cap; never rewritten wholesale per loop).

## NEXT
- Step 16: `lib/roomClient.js` (spec §6.10) — client socket wrapper.
- Then steps 17–24, then 28. Steps 25–27 SKIPPED (GATE A).

## REMAINING
- Steps 16–24, 28 of PLAN.md.

## Key decisions & gotchas
- GATE A (spec 3.3, tested via the public plex.direct relay 2026-11-23): Plex serves far-ahead segments itself in <1 s → no Stage 2; `stream` stays `{epoch:0,offset:0}`; native controls; no `seekTo`/`stream:restart`.
- REQUIRED: `directStream=0` in the transcode URL — `directStream=1` is BROKEN on the user's server (segments 404).
- Plex API returns JSON with `Accept: application/json`; client identity must be `meandyoutube`/`meandyoutube` (UUID + "Plex for Web" → 400). `/status/health` 404 → use `/ping`.
- Token validity NOT verifiable via API — user to confirm it is a long-lived account token, not a ≤48 h transient one.
- Token never reaches a browser: header-only upstream, opaque ids, redacted in logs. Host password compared as SHA-256 digests via timingSafeEqual.
- Plex auto-kills idle transcodes (~15–30 s) → the 10 s pinger is REQUIRED while a session exists.
- v1 limitation: client-disconnect abort plumbed but ignored by stream-session (fetch finishes, discarded). Acceptable for v1.
- `player:update` must not drop video fields (step 14); `stopRoom` is a no-op for YouTube rooms/unknown codes.
- Commit style: `step N: <title>`, one commit per step. Dev: `npm run dev` (3001). Build: `npm run build`.

## Open BLOCKED items
- None.

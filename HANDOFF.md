# HANDOFF — meandyoutube (robustness pass)

Anonymous watch-party app; npm-workspaces monorepo: apps/server (Socket.IO + /plex/*, :3001) +
apps/web (Next 15, :3000). Branch `feat/robust` (cut from feat/ui @ e64879a). Plan: PLAN-robust.md,
14 steps; progress = commits (`step N: <title>`), no Status fields in the plan file.

## DONE (steps 1–11, committed)
1. Monorepo restructure — pure git mv, npm workspaces, server.js drops Next (8f15472)
2. P0-1 process + socket error safety net (9a3d712)
3. P0-3 MAX_ROOMS=300 total-room cap (7b9aee4)
4. P0-4 room codes widened to ~23 bits + join placeholder (818806b)
5. P0-2 per-IP rate limits + connection cap, XFF-aware — net.js + allowRequest gate (329de23)
   (+ fix 9bc74ff: clientIp XFF fallback — no literal "undefined" without the header)
6. P1-5 SIGTERM graceful shutdown + /healthz (ac71ab2)
7. P1-6 Origin allowlist on WS upgrade — fail-closed, absent Origin allowed (5ff1f3c)
8. P1-7 segment-fetch concurrency cap — FETCH_CAP=10 module-level semaphore (788750f)
9. P1-9 minimal structured logging — lib/log.js, JSON events, privacy-clean (876c970)
10. P1-8 security headers + locked CSP in apps/web (8d2675a)
11. Split-readiness: HLS base from env + null-ack guard + /plex CORS (412cb50)

## NEXT
- Step 12: Fly deployment config — Dockerfile + fly.toml + .dockerignore (no app-code changes;
  actual deploy is a user action — needs `fly auth login`; docker/fly CLIs NOT on this machine)

## REMAINING
- Steps 12–14: Fly config (12), Vercel wiring (13, user-action), final verification (14).
- Deferred follow-up for step 14 fix-forward: `apps/web/lib/roomClient.js:86` (emitWithTimeout)
  has the same unguarded `res.ok` null-ack family as step 11's fix (flagged by step 11 subagent).

## Key decisions & gotchas
- UI COMPLETE + LOCKED on feat/ui — never reopen PLAN-ui.md/HANDOFF-ui.md design spec. Only
  non-design client edits allowed: step 4 placeholder (done) and step 11 HLS base URL.
- Engine gate: socket.io forwards all Server opts to engine.io; `allowRequest(req,(message,success))`
  is honored on the websocket-only upgrade path; reject = HTTP 403. Step 7 adds the Origin check at
  the same gate. engine.io does NO same-origin check by itself.
- net.js: clientIp = leftmost XFF entry else handshake.address; MAX_CONNS_PER_IP=8; room:join
  30/min, room:create 3/min (60s windows); ALLOWED_ORIGINS parsed by parseAllowedOrigins() but NOT
  enforced until step 7. Never log chat text/names.
- maxHttpBufferSize 4KB stays (fail-closed on emoji overflow — deliberate, step 2 note).
- web_search is DOWN (HTTP 402) — web_fetch direct URLs only. No next/font/google (fonts local).
- Dev: `npm run dev:server` (:3001, needs root .env) + `npm run dev:web` (:3000, needs
  apps/web/.env.local NEXT_PUBLIC_SOCKET_URL). Test sockets need `{transports:["websocket"]}`.
- Never touch lib/plex.js config semantics or PLAN.md (plex plan). Commits only inside
  meandyoutube/ (HANDOFF/CONTEXT/NEW-SESSION-PROMPT files excepted).
- One subagent at a time; checkpoint with the user after each step.

## Open BLOCKED items
- None.
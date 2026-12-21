# HANDOFF — meandyoutube (robustness pass)

Anonymous watch-party app; npm-workspaces monorepo: apps/server (Socket.IO + /plex/*, :3001) +
apps/web (Next 15, :3000). Branch `feat/robust` (cut from feat/ui @ e64879a). Plan: PLAN-robust.md,
14 steps; progress = commits (`step N: <title>`), no Status fields in the plan file.

## DONE (steps 1–12 + 14, committed; step 13 is user-action)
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
12. Fly deploy config — Dockerfile (context = repo root, npm ci --workspace server --omit=dev),
    fly.toml (app `meandyoutube-server`, cdg, kill_signal/kill_timeout TOP-LEVEL — plan sketch's
    placement bug caught), .dockerignore; npm ci + tomllib + COPY audit verified (ddbc207)
14. Final verification (85e2598; includes the user-approved emitWithTimeout null-ack guard,
    roomClient.js:85): build clean; /healthz 200; e2e 30/30 (YouTube create/join/chat/presence,
    player play/pause/seek sync, room-code shape, identity across drop+re-join via userId,
    SIGTERM exit 0 → re-join ok:false → post-restart create/join OK); fatal branch verified at
    [code]/page.jsx:346-355 + :479-490. Real-browser light/mobile checks deferred to user.

## NEXT
- Step 13 (USER-ACTION — the only remaining work): push `feat/robust` (remote
  github.com/bequietadam/anon-watch-test.git, no upstream, 97+ ahead of origin/main), Fly deploy
  (docker/fly CLIs NOT on this machine; `fly auth login` needed), Vercel wiring (root dir
  `apps/web`, `NEXT_PUBLIC_SOCKET_URL` in 3 scopes, Deployment Protection must allow anonymous
  visitors), then post-deploy smoke (go-live checklist) + real-browser light/mobile checks.

## Key decisions & gotchas
- UI COMPLETE + LOCKED on feat/ui — never reopen PLAN-ui.md/HANDOFF-ui.md design spec. Only
  non-design client edits allowed: step 4 placeholder (done) and step 11 HLS base URL.
- fly.toml app name `meandyoutube-server` must be globally unique; if taken, adjust AND update the
  step-10 CSP + step-13 refs (all hardcode the hostname).
- Engine gate: socket.io forwards all Server opts to engine.io; `allowRequest(req,(message,success))`
  is honored on the websocket-only upgrade path; reject = HTTP 403. engine.io does NO same-origin
  check by itself.
- net.js: clientIp = leftmost XFF entry else handshake.address; MAX_CONNS_PER_IP=8; room:join
  30/min, room:create 3/min (60s windows). Never log chat text/names.
- maxHttpBufferSize 4KB stays (fail-closed on emoji overflow — deliberate, step 2 note).
- Sandbox headless Chromium CANNOT complete http navigation (tooling failure, noted in CONTEXT.md)
  — step 14 relies on curl/Node simulations; browser checks are user's real browser only.
- web_search is DOWN (HTTP 402) — web_fetch direct URLs only. No next/font/google (fonts local).
- Dev: `npm run dev:server` (:3001, needs root .env) + `npm run dev:web` (:3000, needs
  apps/web/.env.local NEXT_PUBLIC_SOCKET_URL). Test sockets need `{transports:["websocket"]}`.
  `npm run build` while dev servers run corrupts dev static assets — build FIRST, then start.
  Kill servers after verification; :3000/:3001 must be free.
- Plex reachable from this machine; test item ID 14292 ("Colony") works. Never print PLEX_URL /
  PLEX_TOKEN. Empty rooms delete 60s after last leave — keep a client connected while probing
  /plex; server 404s HEAD on /plex (use GET).
- Step-12 npm ci sim noted 4 informational high-severity npm vulns (server dep chain) — recorded,
  not blocking; revisit if user policy demands.
- Never touch lib/plex.js config semantics or PLAN.md (plex plan). Commits only inside
  meandyoutube/ (HANDOFF/CONTEXT/NEW-SESSION-PROMPT files excepted).
- One subagent at a time; checkpoint with the user after each step. Subagent failure pattern:
  runtime sometimes reports "failed" AFTER a complete report — verify git log/status first.

## Open BLOCKED items
- None. Step 14 done; remaining work (step 13: push/Fly/Vercel + post-deploy smoke) is user-action.
# PLAN-robust — robustness + monorepo split + Fly/Vercel deploy

**Branch:** `feat/robust` @ `e64879a` — identical to `feat/ui`. UI redesign COMPLETE + LOCKED there;
this plan drives work on `feat/robust` only. Do not reopen UI design.

**Sources (read in this order):** `hardening-research/01-flyio-server.md` (Fly),
`02-vercel-frontend.md` (Vercel), `03-monorepo-hardening.md` (monorepo + P0/P1/P2 fix list — this
plan's backbone), and the user's `websocket-app-hardening.md` checklist (attachment). Citations are
repo-root-relative at the pre-split tree; post-move paths are given per step.

## 1. Goal

Separate server and frontend into one npm-workspaces monorepo (`apps/server` + `apps/web`, **no**
`packages/shared` — doc 03 §1.3: nothing is genuinely shared), harden the Socket.IO server against
crashes and external abuse, deploy the server to Fly.io at the cheapest viable size
(`shared-cpu-1x` 512 MB, `cdg`/`ams`, always-on, `--ha=false`) and the frontend to Vercel Hobby.
Sequencing is user-locked: **restructure first (pure moves, zero logic changes), then P0
hardening, then P1, then deployment configs, then final verification.**

## 2. Conventions

- One commit per step, message exactly `step N: <title>`. Stay on `feat/robust`; use `git mv` so
  `git log --follow` survives. No branch switching.
- Zero UI design changes. The ONLY client-code edits in the whole plan: the join placeholder
  string (step 4) and `HlsSyncedPlayer`'s URL builder (step 11) — both non-design.
- Toolchain: node v24.22.1 / npm 11.19.1 (workspaces supported; npm lockfile).
- Root `.env` (gitignored, never committed) holds `PLEX_URL`/`PLEX_TOKEN`/`HOST_PASSWORD`; steps
  note local amendments; `.env.example` is committed.
- Each step ends with its verify commands passing and its commit made before the next starts.

---

## Step 1 — Monorepo restructure: npm workspaces, pure moves (doc 03 §1.3–1.5)

**Scope:** root `package.json`/`package-lock.json`/`.gitignore`/`README.md`; new
`apps/server/{package.json,server.js,lib/}`, `apps/web/{package.json,next.config.mjs,app/,components/,lib/}`.

**What & why:**
- `git mv` to `apps/server/`: `lib/chat.js lib/plex-http.js lib/plex.js lib/plex-parse.js
  lib/stream-session.js lib/segment-cache.js lib/youtube.js` → `apps/server/lib/`; `server.js`.
  `youtube.js` goes to **server** despite its "shared" comment — only importer is `lib/chat.js:31`
  (doc 03 §1.2; doc 02 §7 wrongly lists it under web — Conflicts §5.2).
- `git mv` to `apps/web/`: `lib/identity.js lib/roomClient.js` → `apps/web/lib/`; `app/ components/
  next.config.mjs`. Import statements stay byte-identical (relative imports; lib/ moves wholesale —
  doc 03 §1.4).
- Split `package.json`: root `{ private, workspaces:["apps/*"], engines:">=20.6" (bumped from
  >=18.18 for node --env-file), scripts dev:server/dev:web/build/start per doc 03 §1.4 }`;
  `apps/server/package.json` (`@meandyoutube/server`, dep `socket.io`, `dev` =
  `node --env-file=../../.env server.js`, `start` = `node server.js`); `apps/web/package.json`
  (`@meandyoutube/web`, deps `next react react-dom hls.js socket.io-client`, `dev` = `next dev`,
  `build` = `next build`). Root `.env` stays at root (doc 03 §1.3); gitignored `apps/web/.env.local`
  gets `NEXT_PUBLIC_SOCKET_URL=http://localhost:3001`.
- `apps/server/server.js`: DELETE the Next part only — drop `import next` + app/handle plumbing
  (`server.js:13-19,31`); keep `createServer` → `handlePlexRequest` first, then `new Server(...)`
  with the existing options (`server.js:21-28`) + `attachChat(io)` + `listen(port,"0.0.0.0")`.
- `.gitignore`: add `node_modules` (no leading slash) or `/apps/*/node_modules`.
- `README.md`: update ONLY the Run section (two terminals: `npm run dev:server` :3001,
  `npm run dev:web` :3000). Full docs pass deferred (P2-5, §6).

**Verify:** `npm install` (root) → `npm run build` clean → dev:server + dev:web → browser on
:3000: create YouTube room, join second tab, chat both ways (baseline for step 14). `git status`
shows renames + config only; no JSX/CSS logic changes.

**Commit:** `step 1: monorepo restructure — npm workspaces split into apps/server + apps/web`

## Step 2 — P0-1: process + socket error safety net (doc 03 §5 P0-1, §2 #12)

**Scope:** `apps/server/server.js`, `apps/server/lib/chat.js` (connection handler ~`:133`).

**What & why:** socket.io does not catch throws inside event handlers — one bad handler kills the
process and every room (doc 03 §2 #12; checklist "Robustness"). Add at bottom of `server.js`:
`process.on("uncaughtException"/"unhandledRejection", …)` → log `{event:"process:error",…}` and
continue (log loudly; state may be inconsistent). Inside `attachChat`'s connection handler:
`socket.on("error", …)` log-and-drop.

**Note (do NOT change — plan-brief requirement):** `maxHttpBufferSize: 4 * 1024`
(`server.js:23`) stays. Edge case: a 1,000-char all-emoji message (~4 bytes/char) exceeds 4 KB
once JSON-wrapped → socket.io disconnects that socket. Fail-closed is acceptable here (doc 03 §2
#4); clients auto-reconnect. 8–16 KB if emoji chat ever matters — deliberately deferred.

**Verify:** `node --check` both files; start server; create/join/chat works; connect+disconnect a
socket via a node `socket.io-client` one-liner — server stays up.

**Commit:** `step 2: process + socket error safety net (P0-1)`

## Step 3 — P0-3: total room cap (doc 03 §5 P0-3, §3 item 2)

**Scope:** `apps/server/lib/chat.js`.

**What & why:** `rooms` is an unbounded Map (`chat.js:45`) and `room:create` is free (YouTube
resolution is a local regex — `chat.js:84-86`): one socket can mint rooms without limit. Add
`const MAX_ROOMS = 300;` near the caps (`chat.js:33-38`); in `room:create` before `rooms.set`
(`chat.js:148`): `if (rooms.size >= MAX_ROOMS) return reply(ack, { ok:false, error:"Server busy —
try again in a bit." });` (polite rejection, doc 03 §3).

**Verify:** `node --check`; create a room (works). Temporarily set `MAX_ROOMS = 1`, restart, create
two rooms → second gets "Server busy"; restore `300` before committing.

**Commit:** `step 3: total room cap MAX_ROOMS (P0-3)`

## Step 4 — P0-4: widen room-code entropy (doc 03 §5 P0-4, §2 #2)

**Scope:** `apps/server/lib/chat.js` (`newRoomCode`, `:49`), `apps/web/app/page.jsx` (join
placeholder `:167`).

**What & why:** codes are `ADJ-NOUN-randomInt(10,100)` = 10×10×90 = 9,000 ≈ 13.1 bits —
enumerable (doc 03 §2 #2; checklist §2). Keep the share-by-voice UX, widen the number:
`randomInt(1000, 100000)` → ≈9.9M codes ≈ 23.2 bits (doc 03's cheap option). Update placeholder
`"amber-fox-42"` → `"amber-fox-12345"`. Rejected: `randomBytes(3).toString("base64url")` suffix
(~40 bits — longer codes hurt the UX; step 5's join rate-limit kills enumeration regardless);
full UUID codes (break share-by-voice — doc 03 §5).

**Verify:** create a room → code shape `^[a-z0-9]+-[a-z0-9]+-\d{4,6}$`; join works. Grep for other
hardcoded `amber-fox-42` strings; update if found (docs only).

**Commit:** `step 4: widen room-code entropy to ~23 bits (P0-4)`

## Step 5 — P0-2: per-IP rate limits + connection cap, XFF-aware (doc 03 §5 P0-2, §2 #5)

**Scope:** new `apps/server/lib/net.js`; `apps/server/server.js` (Socket.IO options);
`apps/server/lib/chat.js` (`room:create` `:140`, `room:join` `:158`).

**What & why:** per-socket windows exist (`chat.js:134-136`) but there is NO per-IP control and no
XFF handling — behind Fly's proxy `handshake.address` is Fly's internal address (doc 03 §2 #5;
checklist §5). In `net.js`:
- `clientIp(socket)`: leftmost `x-forwarded-for` entry if present (single trusted Fly proxy — don't
  blindly trust the whole header; checklist §5, doc 03 §5), else `handshake.address`.
- `parseAllowedOrigins()` → Set from comma-list env `ALLOWED_ORIGINS` (shared by steps 7 and 11c).
- Fixed-window buckets `Map<ip,{n,resetAt}>`.
Enforce: **~8 concurrent connections/IP** (reject the upgrade — gate mechanics below); **~30
`room:join`/IP/min** (kills the step-4 enumeration vector) and **~3 `room:create`/IP/min**, checked
at the top of each `chat.js` handler; on exceed reply `{ ok:false, error:"Too many attempts — slow
down." }` (doc 03 §3 polite rejection).

**Upgrade gate:** doc 03 says `allowRequest`/`verifyClient` on the `new Server(...)` options.
Confirm against `node_modules/socket.io/dist/index.js` which option engine.io 6.6 honors for the
**websocket-only** upgrade path (polling disabled — a handshake-only check would miss upgrades,
doc 03 §1.4). Wire the connection cap there; step 7 adds the Origin check at the same gate.

**Verify:** `node --check`; node one-liner opening 9 sockets → 9th rejected; 35 fake `room:join`
emits from one client → rejected after ~30 with the polite error; normal create/join works.
Sanity: curl upgrade with different `X-Forwarded-For` values treated as different IPs.

**Commit:** `step 5: per-IP rate limits + connection cap, XFF-aware (P0-2)`

## Step 6 — P1-5: SIGTERM graceful shutdown + `/healthz` (doc 03 §5 P1-5, doc 01 §3)

**Scope:** `apps/server/server.js`.

**What & why:** zero `process.on` handlers exist (doc 03 §2 #11); Fly deploys kill the process and
orphan Plex transcodes until Plex's ~15–30 s idle timeout (doc 01:224). No health route exists for
Fly checks / uptime monitors (doc 03 §2 #13).
- In the request handler BEFORE `handlePlexRequest` (`server.js:14-16`): `GET /healthz` → 200 JSON
  `{ ok:true, uptime: process.uptime(), rooms: globalThis.__anonRooms?.size ?? 0 }`. (Doc 01 §3
  suggested `/api/health`; doc 03 + brief say `/healthz` — Conflicts §5.1.)
- SIGTERM handler: `shuttingDown` guard; `httpServer.close()` + `io.close()` (clients get 1001 —
  doc 01 §2); iterate `globalThis.__anonRooms.keys()` calling `await stopRoom(code)` (import from
  `lib/stream-session.js`; try/catch each — tells upstream Plex to stop transcoding); 25 s
  force-exit timer (< Fly `kill_timeout = 30s`, step 12); `process.exit(0)`.

**Verify:** `node --check`; `curl -s localhost:3001/healthz` → 200 JSON with room count; with a
room active, `kill -TERM <pid>` → clean exit 0, shutdown log line; no orphan transcode (Plex
dashboard / `fly logs` shape post-deploy).

**Commit:** `step 6: SIGTERM graceful shutdown + /healthz (P1-5)`

## Step 7 — P1-6: Origin allowlist on WS upgrade (doc 03 §5 P1-6, doc 02 §4.1, checklist §1)

**Scope:** `apps/server/server.js` (same step-5 gate), `apps/server/lib/net.js` (already has the
parser), local root `.env` (append, gitignored) + `.env.example`.

**What & why:** browsers don't enforce same-origin on WebSockets — any website can open a socket if
it knows the Fly URL; engine.io 6.6 performs NO same-origin check (doc 02 §4.1; doc 03 §2 #1). Once
the Fly URL is public this is open CSWSH. At the step-5 upgrade gate: if the handshake HAS an
`Origin` header not in `ALLOWED_ORIGINS`, reject. **Absent Origin (non-browser clients) is allowed**
— CSWSH is a browser attack; rejecting absent-Origin breaks local tooling. Dev allowlist must
include `http://localhost:3000` (web dev port after the split — doc 03 §1.4). Append
`ALLOWED_ORIGINS=http://localhost:3000` to local root `.env`; add the line + a comment to
`.env.example` (production value set via `fly secrets`, step 12).

**Verify:** web app on :3000 still connects; curl upgrade with `Origin: https://evil.example` →
rejected; upgrade with no Origin → allowed (node socket.io-client works).

**Commit:** `step 7: Origin allowlist on WS upgrade (P1-6)`

## Step 8 — P1-7: segment-fetch concurrency cap (doc 03 §5 P1-7, §3 item 1)

**Scope:** `apps/server/lib/segment-cache.js` (`getOrFetch`, `:43-63`).

**What & why:** the cache budget covers only *stored* entries; in-flight fetches are uncapped —
every miss buffers an entire segment via `res.arrayBuffer()` before storing
(`stream-session.js:156-161`), stacking tens of MB on a 512 MB machine during a multi-room Plex
spike (doc 03 §3). Add a semaphore (constant `FETCH_CAP = 10`, doc 03's 8–12) inside `getOrFetch`
around the fetcher path only: cache hits and in-flight dedupe (`:44-47`) untouched; FIFO wait
queue, never rejects (waiting is friendlier than 503 for hls.js). `CACHE_MB=128–192` is deploy-time
env (step 12; doc 01:213,230,261) — code default 256 (`segment-cache.js:27`) stays for tests/local.
FIFO-not-LRU eviction wart left alone (P2-4, deferred).

**Verify:** `node --check`; play a Plex room locally (root `.env` has PLEX_URL) — segments load,
playback works, no fetch errors in logs.

**Commit:** `step 8: segment-fetch concurrency cap (P1-7)`

## Step 9 — P1-9: minimal structured logging (doc 03 §5 P1-9, §4)

**Scope:** `apps/server/server.js`, `lib/chat.js` (connect/disconnect/create/delete),
`lib/stream-session.js` (transcode stop).

**What & why:** the only log line today is the startup banner (`server.js:33`) — post-spike
forensics impossible (doc 03 §2 #14). Tiny `log(event, data)` helper →
`console.log(JSON.stringify({ t: new Date().toISOString(), event, ...data }))`. Events:
`server:listen`, `socket:connect {id,ip}`, `socket:disconnect {id,room}`, `ratelimit:hit {ip,kind}`
(wire into step 5's reject paths), `room:create {code,ip}`, `room:delete {code}`,
`transcode:stop {code}`. **Privacy rule (doc 03 §4; checklist "Anonymous-user specifics"): never
log chat text, display names, or PLEX_TOKEN/URLs.**

**Verify:** run server + one room session; JSON lines appear for connect/create/disconnect/delete;
grep log output for chat text (must be absent).

**Commit:** `step 9: minimal structured logging (P1-9)`

## Step 10 — P1-8: security headers in apps/web (doc 03 §5 P1-8, doc 02 §4.4/§7)

**Scope:** `apps/web/next.config.mjs` (empty `{}` today).

**What & why:** no CSP / nosniff / referrer policy on app pages (doc 03 §2 #9; checklist §9). Add
`headers()`, one `source: "/(.*)"` entry: `X-Content-Type-Options: nosniff`,
`Referrer-Policy: strict-origin-when-cross-origin`, and the doc 02 §4.4 CSP with the Fly origin
filled in for app name `meandyoutube-server` (reconcile with step 12 if the real name differs):
`default-src 'self'; script-src 'self' 'unsafe-inline' https://www.youtube.com; frame-src https://www.youtube.com; connect-src 'self' https://meandyoutube-server.fly.dev wss://meandyoutube-server.fly.dev http://localhost:3001 https://www.youtube.com; img-src 'self' data: blob:; media-src blob:; style-src 'self' 'unsafe-inline'`.
`'unsafe-inline'` for the inline theme script (`app/layout.jsx:46`) + inline styles;
`http://localhost:3001` for local dev (minor prod loosening, accepted); `media-src blob:` = hls.js
MSE; self-hosted fonts fall under `default-src 'self'`. A misconfigured CSP is the most likely
split breakage (doc 02 §4.4) — step 14 tests BOTH room types against it.

**Verify:** `npm run build` clean; `curl -sI localhost:3000/` shows all three headers; lobby +
YouTube room + Plex room (if configured) load with zero CSP console violations.

**Commit:** `step 10: security headers + CSP in apps/web (P1-8)`

## Step 11 — Split-readiness client fixes: HLS base, null-ack guard, /plex CORS

**Scope:** `apps/web/components/HlsSyncedPlayer.jsx` (`:83`), `apps/web/lib/roomClient.js` (`:126`),
`apps/server/lib/plex-http.js` (`send()`, `:18-22`).

**What & why — three fixes required for the Vercel split to actually work:**
1. **HLS base from env** (doc 02 §4.5 — the one Vercel-mandated client change): `:83` builds a
   same-origin `/plex/…` URL that 404s on Vercel. Add module-level
   `const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || undefined;` (mirrors `roomClient.js:4`)
   + `const PLEX_BASE = SOCKET_URL ? new URL(SOCKET_URL).origin : "";`, then
   ``const url = () => `${PLEX_BASE}/plex/${encodeURIComponent(room)}/${stream.epoch}/index.m3u8`;``
   Empty base → same-origin → local single-server mode still works. hls.js resolves all relative
   `pl`/`seg` URIs (registered by `stream-session.js:72-79`) against the entry playlist's origin —
   no further client changes (doc 02 §4.5).
2. **Null-ack guard** (doc 03 P2-6, §2 #10): `roomClient.js:126` reads `res.ok` without checking
   `res` — a missing ack payload throws a client-side TypeError (timeout path usually masks it).
   Change to `if (err || !res) return reject(new Error("The server didn't respond. Try again."));`.
3. **CORS on `/plex/*` HTTP responses** (⚠️ GAP IN THE RESEARCH — Conflicts §5.3): doc 02 §4.5
   proves wss needs no CORS, but hls.js loads playlists/segments via XHR — cross-origin XHR **does**
   require CORS, and `plex-http.js` sets none. Without this, Plex rooms silently fail on Vercel.
   In `send()`: if the request's `Origin` is in `parseAllowedOrigins()` (step 5 `net.js`, same
   `ALLOWED_ORIGINS` env), add `Access-Control-Allow-Origin: <origin>` + `Vary: Origin`. GET-only
   simple requests → no preflight; no credentials on `/plex/*`.

**Verify:** two-terminal dev (web :3000, `NEXT_PUBLIC_SOCKET_URL=http://localhost:3001`): Plex room
loads/plays cross-origin; YouTube room works; `curl -sI -H 'Origin: http://localhost:3000'
'http://localhost:3001/plex/<room>/0/index.m3u8'` shows the ACAO header; foreign Origin → none.

**Commit:** `step 11: HLS base from env + null-ack guard + /plex CORS (split readiness)`

## Step 12 — Fly deployment config: Dockerfile + fly.toml + .dockerignore

**Scope:** new `apps/server/Dockerfile`, `apps/server/fly.toml`, `.dockerignore` (repo root). No
app-code changes.

**What & why (doc 01 §3/§7; doc 03 §1.4):** `shared-cpu-1x` 512 MB, region `cdg` (or `ams`) — no
Madrid region, both ~closest EU options (doc 01 §2); always-on, exactly ONE machine (in-memory
rooms — doc 01 §4). Image contains **no Next.js** (post-split — supersedes doc 01 §3's pre-split
sketch that copied `.next/`; Conflicts §5.6).

`Dockerfile` (build context = **repo root**, so the lockfile-pinned workspace install works):
```dockerfile
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY apps/server/package.json ./apps/server/
COPY apps/web/package.json ./apps/web/
RUN npm ci --workspace @meandyoutube/server --omit=dev
COPY apps/server/server.js ./apps/server/
COPY apps/server/lib ./apps/server/lib
CMD ["node", "apps/server/server.js"]
```
(`apps/web/package.json` is copied only so `npm ci` sees a complete workspaces tree. Fallback if
`npm ci --workspace` misbehaves: self-contained Dockerfile in `apps/server/` with
`npm install --omit=dev`, no lockfile — record which was used.)

Root `.dockerignore`: `node_modules`, `.next`, `.env`, `.env.*`, `.git`, `.DS_Store`, `*.md` — do
NOT exclude all of `apps/web` (its package.json must stay reachable).

`fly.toml` sketch:
```toml
app = "meandyoutube-server"        # globally unique — adjust if taken; update steps 10/13
primary_region = "cdg"             # or ams; EU price/latency ⚠️ verify after deploy (doc 01 §2)

[env]
MAX_BITRATE_KBPS = "3000"

[http_service]
internal_port = 3001
force_https = true
auto_stop_machines = "off"         # websockets don't keep machines alive; cold starts kill room
min_machines_running = 1           # UX (doc 01 §2/§7)

[[http_service.checks]]
grace_period = "15s"               # doc 01 §3: no-grace checks are a top failure mode
interval = "30s"
method = "GET"
path = "/healthz"                  # route from step 6
timeout = "5s"

kill_signal = "SIGTERM"            # handler from step 6 (doc 01: Fly default is SIGINT)
kill_timeout = "30s"               # doc 01 §3: default 5s too short for transcode drain
```
Secrets (never in fly.toml — doc 01 §3): `fly secrets set PLEX_URL=… PLEX_TOKEN=… HOST_PASSWORD=…
CACHE_MB=128 ALLOWED_ORIGINS="https://<vercel-app>.vercel.app" -a meandyoutube-server` (CACHE_MB
isn't secret but is grouped per the locked secret list; 128–192 per doc 01:230).

**Deploy (user runs, needs `fly auth login`):** from repo root: `fly apps create
meandyoutube-server --region cdg` (if needed) → `fly deploy . --config apps/server/fly.toml
--dockerfile apps/server/Dockerfile` (Fly docs: first arg = build context; `--config`/`--dockerfile`
relative to it). Then confirm exactly ONE machine (`fly machines list`); if two appear,
`fly scale count 1`.

**Verify:** deploy builds; `curl https://meandyoutube-server.fly.dev/healthz` → 200; `fly logs`
shows `server:listen`.

**Commit:** `step 12: Fly deploy config — Dockerfile, fly.toml, .dockerignore`

## Step 13 — Vercel wiring + go-live checklist (user-action step; no repo changes expected)

**What & why (doc 02 §7, §4.2–4.3):**
- ⚠️ **Pre-check — Hobby ToS:** read https://vercel.com/legal/terms manually before committing
  (client-rendered, unverifiable by fetch — doc 02 §1.2). Widely-known position: Hobby is for
  personal/non-commercial use. This app (anonymous watch party, no payments/ads/brand) is likely
  fine, but it's ToS-level. Worst case (Pro $20/mo) makes all-in-Fly the cost winner.
- Vercel project from the repo, **Root Directory = `apps/web`**, framework preset Next.js
  (auto-detected; `server.js` is not in `apps/web` so it can't leak into the build — doc 02 §2).
- Env `NEXT_PUBLIC_SOCKET_URL=https://meandyoutube-server.fly.dev` (real Fly hostname; must be
  `https://` so socket.io-client derives `wss://` — never `ws://`, doc 02 §4.3) in **Production,
  Preview, AND Development** scopes (doc 02 §4.2/§7). Inlined at build time; `roomClient.js:4`
  uses the full static name ✓. Redeploy after any change (old deployments keep old values).
- ⚠️ **Deployment Protection:** Hobby enables Vercel Authentication for preview **and production**
  (doc 02 §1.1/§4.3). Anonymous production visitors must NOT hit a login wall — check project
  Settings → Deployment Protection and disable/allow anonymous for production. **If Hobby does not
  permit fully disabling it for production, this is a BLOCKER** (exact toggle unverified — doc 02
  §4.3). Previews: Sharable Links capped at 1/account on Hobby; use Deployment Protection
  Exceptions for specific preview domains.
- Set a usage alert: Hobby **pauses** the project on quota exceed (30-day wait — doc 02 §1.1).
  Realistic consumption is tiny (no API routes; HLS never touches Vercel — doc 02 §1.3/§3).

**Go-live checklist (user):**
1. Plex reachable from the internet: Fly fetches segments from `PLEX_URL` over the public internet
   — home Plex behind CGNAT / no port-forward / dynamic DNS is the most likely "works locally,
   broken in prod" failure (doc 01 §7 risk 3). Test `PLEX_URL` from outside the home network
   (phone on cellular) BEFORE deploying.
2. Fly budget alert set (Risks §4 — $5/mo free-tier cliff bills the whole month).
3. Post-deploy smoke: `https://<fly>/healthz` 200; Vercel lobby loads; create a YouTube room →
   DevTools Network shows `wss://<fly>/socket.io` connecting; Plex room plays if configured
   (first real cross-origin test of step 11).
4. Rejoin behavior on server restart (step 14's live check).

**Commit:** none expected (no repo changes) — or a `docs:` commit if the checklist produced notes.

## Step 14 — Final verification

**Scope:** no code changes unless a check fails (fix-forward with a `step 14:` commit).

**Verify:**
1. Clean tree on `feat/robust`; `npm run build` clean; `node apps/server/server.js` starts;
   `/healthz` 200.
2. Full local e2e (web :3000 + server :3001): create/join/chat/presence, YouTube sync
   (play/pause/seek), new 5-digit room-code shape.
3. **"Room gone"/reconnect re-verification after the moves (brief requirement):** with a client in
   a room, `kill -TERM` the server → client auto-reconnects, rejoin returns null → fatal branch
   "The room closed while you were away." renders with Back-to-home
   (`apps/web/app/[code]/page.jsx:346-355` + fatal branch `:479-490` — re-verify line refs after
   moves). Restart server → create/join works. Also verify plain reconnect keeps identity
   (`userId` re-join path, `roomClient.js:40-54`).
4. Real-browser convention (per `HANDOFF-ui.md`): sandbox Chromium caveats still apply — it ignores
   `--force-prefers-color-scheme`, has a ≥500px CSS floor, so light/mobile screenshots are NOT
   trustworthy (HANDOFF-ui.md:38-40). Light/mobile verification stays DEFERRED to the user's real
   browser; note the convention's port reference changed — after the split the UI is `npm run
   dev:web` on **:3000** (server :3001), not :3001 alone. Dark-mode desktop checks may use the
   HANDOFF-ui.md sandbox flags if desired.
5. If step 13 was completed: post-deploy smoke from its go-live checklist.

**Commit:** `step 14: final verification` (only if fixes were needed).

---

## 4. Deployment summary (locked decisions)

- **Fly:** `shared-cpu-1x` 512 MB, `cdg`/`ams`, `auto_stop_machines = "off"`,
  `min_machines_running = 1`, single machine (`--ha=false` semantics), `internal_port = 3001`,
  `CACHE_MB=128–192`, `kill_timeout = "30s"` + SIGTERM handler, `/healthz` check with
  `grace_period`. Secrets: `PLEX_URL`, `PLEX_TOKEN`, `HOST_PASSWORD`, `CACHE_MB` (+ `ALLOWED_ORIGINS`
  required by steps 7/11; `MAX_BITRATE_KBPS` optional). Est. ~$5–15/mo total, egress-dominated
  (~$0.027/viewer-hour at 3 Mbps) — prices ⚠️ unverified (doc 01 §1).
- **Vercel:** Hobby free; Root Directory `apps/web`; `NEXT_PUBLIC_SOCKET_URL` in 3 scopes;
  Deployment Protection must allow anonymous production visitors (⚠️ verify toggle); ⚠️ Hobby
  commercial-use ToS re-check before committing.

## 5. Risks & deferred verification

1. **State loss on every deploy/restart** — in-memory rooms, single machine: every deploy wipes all
   rooms and live Plex sessions (doc 01 §4/§7). Mitigations: SIGTERM handler (step 6), client
   "room gone" UX (step 14), deploy at low-traffic times.
2. **Fly $5 billing cliff** — exceeding the free plan's $5/mo auto-moves the org to Developer and
   bills the **whole month from the first cent** (doc 01 §1). Streaming egress trips this easily;
   set budget alerts, keep `MAX_BITRATE_KBPS=3000`.
3. **Vercel Hobby pauses on quota exceed** (30-day wait — doc 02 §1.1); ToS commercial-use
   restriction ⚠️ unverified (client-rendered terms page).
4. **Prices ⚠️ unverified** — `web_search` was down during research (HTTP 402); only official-doc
   fetches were possible; EU-region (`cdg`/`ams`) prices run above the iad/ewr base quotes
   (doc 01 §1/§2). Re-verify at deploy time.
5. **Plex reachability (CGNAT)** — most likely "works locally, broken in prod" failure (doc 01 §7
   risk 3); go-live checklist item 1.
6. **CSP misconfiguration** is the most likely split breakage (doc 02 §4.4) — steps 10/14 test both
   room types explicitly.
7. **Light/mobile UI verification remains deferred** to a real browser per the existing convention
   (HANDOFF-ui.md:38-40) — sandbox Chromium cannot do it; step 14 reuses that convention.

## 6. Research-doc conflicts found — and resolutions

1. **Health endpoint:** doc 01 §3 `/api/health` vs doc 03 P1-5 + brief `/healthz` → **`/healthz`**
   (two sources vs one; doc 01 predates the split).
2. **`youtube.js` placement:** doc 02 §7 lists it under `apps/web`; doc 03 §1.2 verified via import
   graph that the only importer is `lib/chat.js:31` (server) → **`apps/server/lib/`** (doc 03 is
   code-verified).
3. **Doc 02 §4.5's "one client change suffices" is incomplete:** it correctly proves wss needs no
   CORS, but hls.js fetches playlists/segments over XHR — cross-origin HTTP **does** need CORS,
   which no doc covers → plan adds `Access-Control-Allow-Origin` to `/plex/*` (step 11c).
4. **Landing order:** doc 03 §5 suggests deploying to Fly mid-hardening; the user-locked sequence
   puts all hardening before deployment configs → **user sequence wins** (steps 2–11, then 12–13).
5. **`/?room=` lobby redirect:** doc 03 §1.5 flags it "stale/wrong" post-split; it's client-side
   routing (`router.replace`) unaffected by hosting and still works → **kept as-is**; only the
   README Run section changes (step 1).
6. **Doc 01 §3's Dockerfile copies `.next/`** "until the split lands" — moot post-split; Fly image
   is server-only (doc 03 §1.4) → step 12 excludes Next entirely.
7. Minor: doc 01 notes Fly's default kill signal is SIGINT (Machines API) → fly.toml sets
   `kill_signal = "SIGTERM"` explicitly to match the step-6 handler.

## 7. P2 items — disposition

- **P2-6 (null-ack guard):** promoted to REQUIRED — step 11 (brief mandate).
- **P2-5 (docs pass):** partially done in step 1 (README Run section — required because the split
  breaks `npm run dev`). Remaining docs (Render→Fly/Vercel prose, wss-only note, "anonymous ≠
  private" line — doc 03 §4): **deferred**; this plan's deployment section is the interim record.
- **P2-1 (zod schemas):** **deferred** — adds a dep; manual validation covers every current handler
  (doc 03 §2 #3); revisit when a new handler lands.
- **P2-2 (bound transcode `ids` Map):** **deferred** — slow leak, only matters for Plex sessions
  running hours (doc 03 §3).
- **P2-3 (idle-room reaping):** **deferred** — product decision (one idle user = deliberate "keep
  watching"); needs a UX call.
- **P2-4 (LRU eviction):** **deferred** — pure hit-rate quality (doc 03 §3).

## 8. Out of scope (locked)

- **No UI design changes** — feat/ui complete + locked; only the two non-design client edits above.
- **No auth/accounts** — identity stays per-browser localStorage (`lib/identity.js`).
- **No Redis / horizontal scale** — single machine by design (doc 01 §4).
- **No room creator tokens** — doc 03 §4: skip (no admin actions exist to protect).
- **No real bans** — impossible without auth; IP rate-limiting is the only lever (checklist
  "Anonymous-user specifics").

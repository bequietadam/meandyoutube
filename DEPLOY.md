# DEPLOY.md — Step 13: Deploy + Production Test Checklist

Anonymous watch-party app → **Fly.io** (Socket.IO server) + **Vercel Hobby** (Next.js frontend).
Branch: `feat/robust` → remote `github.com/bequietadam/anon-watch-test.git`.
Sources: PLAN-robust.md step 13, hardening-research/01-flyio-server.md (doc 01),
02-vercel-frontend.md (doc 02), HANDOFF.md. Every ⚠️-VERIFY figure was re-checked against
official Fly/Vercel docs on 2026-12-21; re-verify anything marked ⚠️ at deploy time.

How to use: work top to bottom, tick the boxes. Parts 0–3 are setup; Part 4 is the test
checklist; Part 5 is troubleshooting if something fails.

---

## Part 0 — Prerequisites & decisions (before touching any CLI)

- [ ] **Read the Vercel Hobby ToS** (https://vercel.com/legal/terms — client-rendered, fetch
  can't verify; doc 02 §1.2). Hobby is for personal/non-commercial use. This app (anonymous
  watch party, no payments/ads/brand) is likely fine, but it's a ToS-level judgment call.
  Worst case: Pro $20/mo, or fall back to all-in-Fly (doc 02 §6).
- [ ] **Decide the Fly app name.** Default: `meandyoutube-server` (fly.toml). Must be globally
  unique. If taken → pick another name and you MUST update TWO things (both hardcode the
  hostname): the CSP `connect-src` in `apps/web/next.config.mjs:17` (a repo commit) and the
  Vercel env var in Part 3.
- [ ] **Decide the STREAM_CODE value** for Plex rooms. Plex input format is `<CODE>:<videoID>`
  (e.g. `PLEX:14292`); the code is case-insensitive but must match `fly secrets` exactly
  (commit 029c5d5). Unset/empty STREAM_CODE disables Plex input entirely.
  ⚠️ HANDOFF note: this var was committed as `STREAM_CODE` (earlier draft said `PLEX_CODENAME`;
  rename confirmation was pending — if you want the other name, it's one small commit + this
  guide's secret line).
- [ ] **Verify Plex is reachable from the internet** — the #1 "works locally, broken in prod"
  risk (doc 01 §7 risk 3). Fly fetches segments from `PLEX_URL` over the public internet.
  Test from a phone on cellular (off the home network): the Plex web UI / a library page must
  load at your `PLEX_URL`. CGNAT / no port-forward / dynamic DNS are the usual failure causes.
  Do this BEFORE deploying — no point wiring prod around an unreachable Plex.
- [ ] **Install flyctl** (not on this machine): `brew install flyctl` or
  `curl -L https://fly.io/install.sh | sh`, then `fly auth login`.
- [ ] **Vercel account** with access to the GitHub repo (or import via GitHub app).
- [ ] **Fly budget alert set** (doc 01 §1 ⚠️): Free plan = $5/mo usage once a card is added;
  exceeding it auto-moves the org to Developer and bills the **whole month from the first cent**
  — not just the overage. Set a spending alert in the Fly dashboard.
- [ ] Confirm you're deploying the right thing: `git -C meandyoutube log --oneline -1` should
  show step-14-era commits on `feat/robust`, clean tree.

**Cost expectation (doc 01 §1, ⚠️ VERIFY at deploy):** one always-on `shared-cpu-1x` 512 MB
machine ≈ $3.69/mo base (cheapest US regions); EU regions `cdg`/`ams` run ~$4–6/mo. Egress
$0.02/GB ⇒ ≈1.35 GB and ~$0.027 per viewer-hour at MAX_BITRATE_KBPS=3000. Realistic total for
a small watch-party app: ~$5–15/mo, dominated by streaming egress. Vercel Hobby: $0.

---

## Part 1 — Push the branch

- [ ] `cd meandyoutube && git push -u origin feat/robust`
- [ ] **Decide what Vercel builds.** `origin/main` is ~100+ commits behind `feat/robust` — it
  predates the whole UI redesign and the robustness work. If Vercel builds `main` it ships the
  OLD app. Two options:
  - **(Recommended for a solo hobby app) merge to main:**
    `git checkout main && git merge feat/robust && git push origin main`
  - Or point the Vercel project's Production Branch at `feat/robust` (Part 3).
  Everything below assumes `feat/robust` is what gets pushed to GitHub one way or the other.

---

## Part 2 — Fly.io (the server)

### 2.1 Pin the machine size (do this first — locked decision: shared-cpu-1x, 512 MB)

`apps/server/fly.toml` has **no `[[vm]]` section**, and Fly does not enforce a machine size at
deploy time unless it's specified — the default is not guaranteed to be 512 MB (⚠️ default
memory figure is not clearly documented; a 256 MB default would OOM on the first Plex stream
with CACHE_MB=128). Pin it explicitly:

- [ ] Add this to the **top level** of `apps/server/fly.toml` (not inside any other table):

  ```toml
  [[vm]]
    size = "shared-cpu-1x"
    memory = "512mb"
  ```

  Commit it (`step 13: pin machine size` or a `docs:`/`fix:` note — your call).
  Alternative without editing the file: `--vm-size shared-cpu-1x --vm-memory 512` flags on the
  deploy command, but that's per-deploy and easy to forget. The toml pin is the safe one.

### 2.2 Create the app

- [ ] `fly apps create meandyoutube-server --region cdg`
  (region `cdg` or `ams` — no Madrid region; EU price/latency unverified, re-check at deploy
  time, doc 01 §2. If the name is taken, see Part 0 — you'll need the two hostname updates.)

### 2.3 Set secrets (NEVER in fly.toml — doc 01 §3)

- [ ] ```
  fly secrets set \
    PLEX_URL="<your-plex-url>" \
    PLEX_TOKEN="<your-plex-token>" \
    CACHE_MB=128 \
    ALLOWED_ORIGINS="https://<your-vercel-app>.vercel.app" \
    STREAM_CODE="<your-codename>" \
    -a meandyoutube-server
  ```
  - ⚠️ **ALLOWED_ORIGINS unset = every browser socket rejected (fail-closed empty allowlist —
    step 7).** Browsers always send an `Origin` header on WebSocket handshakes, so forgetting
    this breaks the entire app for real users while curl/Node clients still work. It must be
    the EXACT Vercel origin: scheme + host, no trailing slash, no path.
  - `CACHE_MB=128` per the locked decision (128–192). `PLEX_TOKEN`/`PLEX_URL` never printed.
  - `HOST_PASSWORD` is vestigial (no longer read by the app) — skip it.
  - `MAX_BITRATE_KBPS=3000` is already in fly.toml `[env]` — not secret, no action.
- [ ] `fly secrets list -a meandyoutube-server` → verify the NAMES are all there (values are
  never displayed — that's expected).

### 2.4 Deploy

- [ ] From the **repo root** (`meandyoutube/` — the Docker build context):

  ```
  fly deploy . --config apps/server/fly.toml --dockerfile apps/server/Dockerfile --ha=false
  ```

  - Context is the repo root because the Dockerfile runs `npm ci` for the workspace
    (`npm ci --workspace server`); `.dockerignore` keeps `apps/web/package.json` + lockfile
    reachable. Do NOT `cd apps/server` first.
  - `--ha=false` is required: default is 2 machines (doc 01 §1/§7), and in-memory rooms mean
    exactly ONE machine must serve everyone (`min_machines_running = 1` in fly.toml enforces
    always-on, `--ha=false` prevents the second).

### 2.5 Verify the deploy

- [ ] `fly machines list -a meandyoutube-server` → **exactly one** machine, `started`, size
  `shared-cpu-1x`, **512 MB** (if it's not 512, the §2.1 pin didn't take — fix before testing).
- [ ] `curl -i https://meandyoutube-server.fly.dev/healthz` → HTTP 200 (step 6 route).
- [ ] `fly logs -a meandyoutube-server` → look for the `server:listen` event with
  `{ "port": 3001 }` (step 9 structured logging), no crash loops.

---

## Part 3 — Vercel (the frontend)

- [ ] **New Project** → import `bequietadam/anon-watch-test` → **Root Directory: `apps/web`**
  (critical — doc 02 §2/§7). Framework preset: Next.js (auto-detected).
  Note: the npm workspace lockfile lives at the repo root; Vercel handles workspace monorepos
  from a subdirectory root — if the build fails on missing workspace deps, check Vercel's
  npm-workspaces monorepo docs (rare).
- [ ] **Env var** `NEXT_PUBLIC_SOCKET_URL` = `https://meandyoutube-server.fly.dev` — set it in
  **Production, Preview, AND Development** scopes (doc 02 §4.2/§7):
  - Must be `https://` so socket.io-client derives `wss://` — never `ws://` (doc 02 §4.3).
  - It's inlined at **build time** (`roomClient.js:4` uses the full static name) — any change
    requires a **redeploy**; old deployments keep old values forever.
  - If you renamed the Fly app (Part 0): use the new hostname here AND update the CSP in
    `apps/web/next.config.mjs:17` (repo commit) in the same go.
- [ ] **Deployment Protection** (doc 02 §1.1/§4.3): Hobby enables Vercel Authentication for
  preview **and production** by default. Project Settings → Deployment Protection → production:
  disable it / allow anonymous visitors. Anonymous viewers must NOT hit a Vercel login wall.
  ⚠️ If Hobby does not permit fully disabling it for production, this is a **BLOCKER** —
  fallback is all-in-Fly (doc 02 §6) or Vercel Pro ($20/mo).
  Previews on Hobby: Sharable Links are capped at 1 per account; use Deployment Protection
  Exceptions for specific preview domains if needed.
- [ ] **Usage alert** set (Project → Settings / account spending limits). Hobby **pauses** the
  project on quota exceedance with a 30-day wait (doc 02 §1.1). Realistic consumption is tiny
  (no API routes; HLS segments never touch Vercel — doc 02 §1.3/§3).
- [ ] **Enable Web Analytics** — Vercel dashboard → your project → **Analytics** → **Enable**
  (the tracking code ships with the `feat: Vercel Web Analytics` commit, out-of-plan
  2026-12-21). ⚠️ Enable BEFORE the first deploy, or redeploy after enabling: deploying the
  tracking code before enabling makes `script.js` 404 and collects nothing (Vercel
  troubleshooting docs). Enabling adds `/_vercel/insights/*` + `/<unique-path>/*` routes after
  the next deploy. Hobby = 50k events/month included, **page views only** (custom events are
  Pro+); overage = collection pauses after a 3-day grace, never billed. Room-code redaction is
  built in (`apps/web/components/VercelAnalytics.jsx`): room page views are tracked as `/room`
  — the join code never leaves the browser.
- [ ] If you chose the feat/robust path in Part 1: Settings → Git → Production Branch →
  `feat/robust`. Otherwise confirm it builds `main` (post-merge).
- [ ] **Deploy.** First build takes a few minutes; watch the build log for CSP/CORS surprises.

---

## Part 4 — Production test checklist

### A. Immediate smoke (5 min, right after both deploys)

- [ ] `https://meandyoutube-server.fly.dev/healthz` → 200.
- [ ] Vercel URL loads the lobby (no login wall — Part 3 protection check worked).
- [ ] DevTools → Network: opening the lobby shows the socket.io request going to
  `wss://meandyoutube-server.fly.dev/socket.io/...` and status 101 (Switching Protocols).
- [ ] DevTools → Console: no CSP violations (if any → Fly app name vs CSP mismatch).
- [ ] Web Analytics (after a few visits — not instant): Vercel dashboard → Analytics shows
  page views; room visits appear as `/room` and NO `/word-word-12345` URLs (redaction working).

### B. YouTube room (the core flow — two browsers)

- [ ] Browser A: create a room → copy the code → Browser B (or incognito): join with the code.
- [ ] Both see each other in the member list; chat round-trips both ways.
- [ ] Paste a YouTube link → player loads; play/pause/seek in A syncs in B within ~1–2 s.
- [ ] Refresh B → it rejoins with the same identity (userId persistence, step-14 e2e parity).

### C. Plex room (the new `<CODE>:<ID>` format — commit 029c5d5)

- [ ] Create/join a room, submit `<CODE>:14292` (your codename + a real Plex item ID, e.g.
  "Colony") → title resolves and video plays for both clients. This is the first real
  cross-origin test of the /plex proxy (step 11) — watch for CORS/console errors.
- [ ] **Negative test:** submit a bare number `14292` (no code) → must show
  "That doesn't look like a valid link or ID." (bare numerics no longer resolve — if it plays,
  the deployed server predates 029c5d5).
- [ ] **Negative test 2:** wrong codename (`WRONG:14292`) → rejected, not resolved.
- [ ] If playback fails but the title resolved: PLEX_URL unreachable from Fly (Part 0 check)
  or STREAM_CODE mismatch → Part 5.

### D. Hardening spot-checks (prod parity with local step-2/7/9 tests)

- [ ] **Origin gate (fail-closed):**
  ```
  curl -i -N \
    -H "Connection: Upgrade" -H "Upgrade: websocket" \
    -H "Sec-WebSocket-Version: 13" -H "Sec-WebSocket-Key: $(openssl rand -base64 16)" \
    -H "Origin: https://evil.example" \
    "https://meandyoutube-server.fly.dev/socket.io/?EIO=4&transport=websocket"
  ```
  → expect **HTTP 400** with a plain-text/html body `Origin not allowed.` — the websocket-
  upgrade path hardcodes 400 for every rejection code (polling-handshake rejects, by
  contrast, return 403). Repeat with `-H "Origin: https://<your-vercel-app>.vercel.app"` →
  expect 101. (If both give 400 → ALLOWED_ORIGINS is wrong; if the evil one gives 101 →
  the gate isn't deployed.) Server-side reason for a rejection: a `socket:error` log line
  (code + message only — never the Origin value) in `fly logs`.
- [ ] **Rate limit:** from one machine, create 4 rooms in under a minute → the 4th gets the
  polite "Too many attempts — slow down." (room:create is 3/min per IP, step 5.) Optional —
  already verified locally in step 14.
- [ ] Room codes are the widened ~23-bit shape (not the old short format) — visible in any
  fresh room URL.

### E. Lifecycle / state behavior

- [ ] **Deploy/restart resets rooms** (in-memory, single machine — doc 01 §4): after a
  `fly deploy`, an open room gets the fatal-branch UX on the client ([code]/page.jsx
  fatal state, verified step 14). Deploy at low-traffic times; this is expected, not a bug.
- [ ] **Rejoin after restart:** server restarted → old client tries to act → gets
  `ok:false` and can re-create/re-join fresh (step 14 SIGTERM test parity; run
  `fly machine restart <id>` once to confirm in prod).
- [ ] **60 s TTL:** an empty room deletes 60 s after the last client leaves (keep one client
  connected while probing to observe; not strictly required in prod).
- [ ] `fly machine list` after ~1 h: still exactly one machine, no restarts/OOM (checks
  CACHE_MB=128 + 512 MB sizing).

### F. Real-browser light/mobile (deferred locked-UI check — HANDOFF step 14)

The sandbox headless browser can't do http navigation (CONTEXT.md), so these were never run:

- [ ] Light mode toggle (◐ AUTO) renders correctly on the lobby + room.
- [ ] Mobile viewport ~390 px (phone or DevTools): lobby, create/join flow, player controls
  usable; no horizontal overflow.
- [ ] One real Plex stream on a phone on cellular (the true end-to-end path).

---

## Part 5 — Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Fly build fails on `npm ci` | Wrong build context | Deploy from repo root with the exact command in §2.4 |
| Vercel build fails: no package.json / missing workspace deps | Root Directory wrong | Must be `apps/web`; lockfile at repo root is handled by Vercel |
| Lobby loads, socket never connects | `NEXT_PUBLIC_SOCKET_URL` missing/wrong scope, or not `https://` | Set in all 3 scopes, `https://`, then **redeploy** (build-time inlined) |
| Console: CSP violation on connect-src | Fly app name ≠ CSP hostname | Update `apps/web/next.config.mjs:17` + redeploy, or rename env to match |
| Socket rejected from browsers (400 on WS upgrade / 403 on polling handshake) | `ALLOWED_ORIGINS` unset or mismatched on Fly | Exact Vercel origin (scheme+host, no slash), `fly secrets set`, redeploy; check `fly logs` for the `socket:error` line (code+message) |
| Plex title resolves but no video | PLEX_URL unreachable from Fly (CGNAT/port-forward/dynamic DNS) | Part 0 cellular test; check `fly logs` for upstream errors |
| Plex: "That ID isn't available…" / input rejected | STREAM_CODE unset or mismatched (case-insensitive but must match) | `fly secrets set STREAM_CODE=…`, redeploy |
| Machine OOM / crash loops | Size not 512 MB (no `[[vm]]` pin) | §2.1 pin, verify `fly machines list` shows 512 MB |
| Anonymous visitors hit a Vercel login wall | Deployment Protection not disabled | Part 3; if Hobby won't allow → BLOCKER path (doc 02 §6) |
| Vercel project paused | Hobby quota exceeded (30-day wait) | Usage alert (Part 3); reduce/monitor |
| Rooms vanish after a deploy | Expected — in-memory state, single machine | Deploy at low-traffic times; client shows fatal branch |
| Fly.io website build fails: `next: not found` / exit 127 at `RUN npm run build` | Build used a Fly-launch-generated root Dockerfile (generic single-app template) — website builds read ONLY root Dockerfile/fly.toml | Root Dockerfile/fly.toml now carry the server config (this fix); if fly.io regenerates them, restore them |

---

## Part 6 — After it's live

- [ ] Tell the main session the results (which checks passed/failed, final Fly app name,
  whether the Vercel build branch is main or feat/robust) so HANDOFF.md step 13 can be marked
  done and any notes committed (`docs:` commit is the plan-sanctioned outcome for step 13).
- [ ] Optional: merge `feat/robust` → `main` on GitHub if you haven't (Part 1).
- [ ] Revisit the 4 informational npm vulns from the step-12 sim only if policy demands
  (HANDOFF gotchas).

*Cite convention: doc 01 = hardening-research/01-flyio-server.md, doc 02 =
02-vercel-frontend.md, steps = PLAN-robust.md.*
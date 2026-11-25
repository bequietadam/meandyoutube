# PLAN: meandyoutube — Plex shared streaming

> Model budget: ~28 steps. Each step touches at most 1 file (plus the PLAN.md status update)
> and 1 logical unit (one module, one handler, one component).
> Context rule: each step may read **only** the files listed under "Reads" (≤2 files, ≤~300 lines
> each) plus the cited spec section.
> Spec: `PLEX_IMPLEMENTATION_SPEC.md` (delivered attachment, 424 lines) — cited as "spec §x".
> Commit style: one commit per step on branch `feat/plex-cc`, message `step N: <title>`,
> including that step's PLAN.md status update. `CONTEXT.md` is committed in step 28.
> Stage 1 (steps 2–24) does not depend on the gate; Stage 2 (steps 25–27) runs only after
> step 1 records GATE B.

Status legend: `TODO` / `IN_PROGRESS` / `DONE` / `BLOCKED` / `SKIPPED`

## Assumptions
- Gate: the blocking pre-flight checks (spec 3.1–3.3) are run by the user from OUTSIDE the home
  network; step 1 records their results. GATE A (Plex serves far-ahead segments itself) → steps
  25–27 are SKIPPED, `stream` stays `{epoch:0, offset:0}`, no `seekTo`/`stream:restart`, the player
  keeps native controls. GATE B (Plex cannot) → Stage 2 is built exactly as spec §7 writes it.
- Credentials: `PLEX_URL`, `PLEX_TOKEN`, `HOST_PASSWORD` live in a local `.env` (gitignored in step 4);
  never in code, URLs, or logs. The server reads env at call time (not import); client code never sees them.
- `components/HlsSyncedPlayer.jsx` is the delivered reference file, copied verbatim in step 17; Stage 1
  never modifies it (only Stage 2 step 27, if it runs).
- Stage 1 idle-stop policy (spec §6.6 simple branch): never idle-stop while the room has users; the
  transcode stops only on room deletion (60 s timer). Idle-stop recovery is built only with Stage 2.
- `npm install` in step 2 updates `package-lock.json` as a side effect (the ≤1-file rule covers the
  file being edited).

## Preflight / gate (filled in by step 1)
- GATE: A  (A = Plex serves far-ahead segments itself → skip Stage 2 | B = Plex cannot → build Stage 2)
- Run: 2026-11-23, Plex 1.43.5.11079, via the public plex.direct relay — the exact URL the deployed app will use.
- 3.1 reachability/token: relay reachable over HTTPS; token works as `X-Plex-Token` header for metadata and transcode.
  `/status/health` is 404 on this version — use `/ping` for health checks. Token validity NOT verifiable via API —
  user must confirm it is a long-lived account token, not a transient one (≤48 h).
- 3.2 playlist anatomy: `start.m3u8` is a MASTER playlist (single 720p variant, relative `session/<id>/base/index.m3u8`).
  Media playlist is a FULL VOD playlist (`#EXT-X-ENDLIST`), `.ts` segments (8 s one title, 5 s another), relative names,
  NO token anywhere in playlists. `offset=1800` → `#EXT-X-START:TIME-OFFSET=1800`, first segment at movie position 1800 s.
  `ping` → 200; `stop` → 200 live / 404 dead (best-effort, never throw).
- 3.3 far-ahead segment: t≈3600 s and t≈5000 s, plus backward t≈50 s, all served in <1 s → Plex seeks itself behind the
  full playlist → GATE A: SKIP Stage 2. `stream` stays `{epoch:0, offset:0}`; no `seekTo`/`stream:restart`; native controls
  (full VOD playlist makes the native bar span the whole movie).
- REQUIRED for `lib/plex.js` (step 6): `directStream=1` is BROKEN on this server (segment requests 404, no transcode
  session created) — the transcode start URL must use `directStream=0` (full transcode). Identity
  `X-Plex-Client-Identifier=meandyoutube` + `X-Plex-Product=meandyoutube` + `X-Plex-Platform=Web` works; a UUID
  identifier with `X-Plex-Product: Plex for Web` gets 400 — keep the simple string identity.

## Step 1 — Record pre-flight results and gate decision (spec §3)
- **Goal:** Record the user's external pre-flight results (3.1–3.3) in this plan and fix the gate before any Stage 2 step.
- **Reads:** spec §3 (attachment), this file
- **Writes:** `PLAN.md`
- **Acceptance:** The "Preflight / gate" section above is filled in: 3.1 (HTTPS reachability, token validity, header vs query param), 3.2 (master vs media playlist, token in URLs?, advertised duration, segment format), the 3.3 result row, and an explicit `GATE: A` or `GATE: B`. No token value appears anywhere.
- **Status:** DONE
- **Summary:** Pre-flight (2026-11-23, Plex 1.43.5.11079, via the public plex.direct relay) recorded in the block above:
  relay reachable, token works as `X-Plex-Token` header, master + full-VOD media playlists, far-ahead segments served in <1 s.
  GATE A: Stage 2 (steps 25–27) SKIPPED; step 6 must use `directStream=0` and the simple `meandyoutube` client identity.

## Step 2 — Add `hls.js` to `package.json` (spec §6.1)
- **Goal:** Add `hls.js` as the only new dependency.
- **Reads:** `package.json`
- **Writes:** `package.json`
- **Acceptance:** `dependencies` includes `hls.js` (latest stable); `npm install` exits 0 (lockfile updated as a side effect).
- **Status:** DONE
- **Summary:** Added `hls.js@^1.7.4` to `dependencies` via `npm install hls.js`; `package-lock.json` updated as the allowed side effect.
  `npm ls hls.js` resolves `hls.js@1.7.4`.

## Step 3 — Add `.env.example` (spec §6.2)
- **Goal:** Document the server env vars with safe defaults and no real values.
- **Reads:** spec §6.2 (attachment)
- **Writes:** `.env.example`
- **Acceptance:** File contains exactly: `PLEX_URL=https://your-plex-host:32400` (comment: no trailing slash, must be HTTPS), `PLEX_TOKEN=`, `HOST_PASSWORD=`, `MAX_BITRATE_KBPS=3000`, `CACHE_MB=256`, optional `MAX_RESOLUTION=1280x720`.
- **Status:** DONE
- **Summary:** Created `.env.example` with the six vars from spec §6.2 (safe defaults, no real values); committed as
  `step 3: add .env.example`. Local `.env` left untracked and absent from git status.

## Step 4 — Gitignore `.env` (spec §5)
- **Goal:** Ensure local Plex credentials are never committed.
- **Reads:** `.gitignore`
- **Writes:** `.gitignore`
- **Acceptance:** `.gitignore` lists `.env`; `git status --ignored -- .env` shows it ignored; `git ls-files .env` is empty.
- **Status:** DONE
- **Summary:** Verified `.gitignore` ends with `# local plex credentials (never commit)` + `.env` (line 37); `git check-ignore -v .env`
  matches that rule and `git status` shows no `.env` entry. Committed `.gitignore` only as `step 4: gitignore .env`
  (HANDOFF.md left uncommitted).

## Step 5 — `lib/plex-parse.js` (spec §6.3)
- **Goal:** New shared pure function `parsePlexItem(input)`: bare number, Plex Web link (URL-encoded `key`), or direct `/library/metadata/<id>` path → numeric id as string; anything else → `null`; trims whitespace; no imports.
- **Reads:** `lib/youtube.js` (style reference, 28 lines)
- **Writes:** `lib/plex-parse.js`
- **Acceptance:** `node --check lib/plex-parse.js` passes; `node -e` smoke test: `"12345"` → `"12345"`; `https://app.plex.tv/desktop/#!/server/abc/details?key=%2Flibrary%2Fmetadata%2F12345` → `"12345"`; `/library/metadata/12345` → `"12345"`; `"https://youtu.be/dQw4w9WgXcQ"` → `null`.
- **Status:** DONE
- **Summary:** Created `lib/plex-parse.js`: `parsePlexItem` returns the numeric id as a string for a bare number,
  a URL-encoded Plex Web link (`decodeURIComponent`, fragment-safe), or a `/library/metadata/<id>` path; trims
  whitespace and returns `null` for everything else (non-strings, empty, other URLs). `node --check` + all 7 smoke cases pass.

## Step 6 — `lib/plex.js` (spec §6.4)
- **Goal:** New server-only Plex API client: env read at call time; `isConfigured()`; `getItem(id)` (episode → `"Show: Episode"` title; typed errors for not-found/unplayable); `search(q)` (movies+episodes, capped); `transcodeUrl({id, session, offset})`; `fetchUpstream(url)`; `stopTranscode`/`pingTranscode` (best-effort, never throw); every request carries `X-Plex-Token`, fixed `X-Plex-Client-Identifier`/`X-Plex-Product`, `Accept: application/json` where JSON is wanted, `AbortSignal.timeout(10s)` (longer for transcode start).
- **Reads:** spec §6.4 (attachment)
- **Writes:** `lib/plex.js`
- **Acceptance:** `node --check lib/plex.js` passes; with no `PLEX_*` env: importing does not crash, `isConfigured()` is `false`, `getItem` throws the typed "not configured" error.
- **Status:** DONE
- **Summary:** Created `lib/plex.js`: env read at call time; `isConfigured`, `getItem` (episode → "Show: Episode"; typed
  PLEX_NOT_CONFIGURED/PLEX_NOT_FOUND/PLEX_NOT_PLAYABLE errors), `search` (movies+episodes, capped at 8), `transcodeUrl`
  with the verified `directStream=0` shape, `fetchUpstream` (30 s), best-effort `stopTranscode`/`pingTranscode`.
  Live smoke: `getItem("13526")` → Final Prayer 5559 s; 404 → typed not-found; `search("fear")` includes Fear Street.

## Step 7 — `lib/segment-cache.js` (spec §6.5)
- **Goal:** New byte-budgeted cache: insertion-ordered, evicts oldest first over `CACHE_MB`; key `${room}:${epoch}:${upstreamPathWithoutToken}`; `getOrFetch(key, fetcher)` with in-flight de-dup (failed fetches are not cached and clear the in-flight entry); `clear(room)`.
- **Reads:** spec §6.5 (attachment)
- **Writes:** `lib/segment-cache.js`
- **Acceptance:** `node --check` passes; `node -e` smoke test: two concurrent `getOrFetch` for the same key run the fetcher once; over budget the oldest key is evicted first.
- **Status:** DONE
- **Summary:** Created `lib/segment-cache.js`: insertion-ordered `Map` cache, budget from `CACHE_MB` (default 256 MB) with optional
  byte-override constructor arg; `getOrFetch` returns a Promise<Buffer>, de-dups in-flight fetches, never caches failures and
  clears the in-flight entry on reject; evicts oldest first over budget; `clear(room)` drops `${room}:` keys; `stats()` reports
  bytes/entries. `node --check` + smoke test (dedup, retry-after-failure, eviction order, per-room clear) all pass.

## Step 8 — `lib/stream-session.js`, Stage 1 part (spec §6.6)
- **Goal:** One transcode session per room on `globalThis.__plexSessions`: lazy start on first `index.m3u8`; `getEntryPlaylist(code)` (fetch + rewrite); `getSubPlaylist`/`getSegment` (opaque id lookup; segments through the segment cache); line-by-line rewriting of every URI (non-`#` lines + `URI="…"` in `#EXT-X-MEDIA`/`#EXT-X-KEY`/`#EXT-X-MAP`) resolved against the playlist's own upstream URL, origin-checked, registered in `ids`, replaced with `/plex/<room>/<epoch>/pl?id=N` or `/seg?id=N`, all other lines preserved; `stopRoom(code)` (stopTranscode + clear cache + delete; safe no-op for YouTube/unknown); `touch(code)`; keep-alive pings every ~10 s while active; **no idle-stop while the room has users** (stop only on room deletion, per Assumption 4).
- **Reads:** spec §6.6 (attachment)
- **Writes:** `lib/stream-session.js`
- **Acceptance:** `node --check` passes; `node -e` test: a sample master + media playlist is rewritten so every URI becomes `/plex/<room>/<epoch>/pl|seg?id=N` (sequential ids) with all other tags/lines preserved in order; `stopRoom` on an unknown code does not throw.
- **Status:** DONE
- **Summary:** Created `lib/stream-session.js`: sessions on `globalThis.__plexSessions`, lazy start on first `getEntryPlaylist`,
  line-by-line URI rewrite (origin-checked, token-stripped, opaque `pl`/`seg` ids), segments via one shared `SegmentCache`,
  `touch`/`stopRoom` (safe no-op). `node --check` + live smoke (entry → sub → segment >1 MB, stopRoom leaves no session) pass.
  Fix: module-level keep-alive pinger on `globalThis.__plexKeepAlive` — a 10 s `setInterval` that best-effort pings every
  active session via `plex.pingTranscode` while it exists, so an idle room's transcode survives Plex's ~15–30 s auto-kill
  (Stage 1 has no recovery path: no idle-stop, epoch stays 0); `stopRoom` still owns deletion.

## Step 9 — `lib/plex-http.js` (spec §6.7)
- **Goal:** New synchronous `handlePlexRequest(req, res)` (returns true for `/plex/*`, does async work inside, `.catch` → 502 if headers not sent): `GET /plex/search?q=` (header `x-host-password`; 401 bad password, 503 unconfigured, `no-store`); `GET /plex/<room>/<epoch>/index.m3u8|pl?id=|seg?id=` with checks in order: room exists and is Plex (404), epoch equals current (else 410), id exists (404); playlists `application/vnd.apple.mpegurl` + `no-store`; segments use the upstream type + `public, max-age=60`; `nosniff`; strict validation (`room` `^[a-z0-9-]+$`, id digits); aborts the upstream fetch if the client disconnects.
- **Reads:** spec §6.7 (attachment)
- **Writes:** `lib/plex-http.js`
- **Acceptance:** `node --check` passes; `curl /plex/<room>/0/index.m3u8` for a non-Plex room → 404; non-numeric `id` → 400/404; a request never reaches an arbitrary upstream URL.
- **Status:** DONE
- **Summary:** Created `lib/plex-http.js`: synchronous `handlePlexRequest` (true for `/plex/*`), search with SHA-256
  digest password check (401/503), stream routes 404/410/400/404 with correct headers, `nosniff`, `.catch` → 502,
  disconnect abort via `AbortController` (optional `signal` param on `plex.fetchUpstream`, joined via `AbortSignal.any`).

## Step 10 — `server.js`: intercept `/plex/` (spec §6.8)
- **Goal:** Serve `/plex/*` from `handlePlexRequest` before Next.
- **Reads:** `server.js` (30 lines)
- **Writes:** `server.js`
- **Acceptance:** `node --check server.js` passes; the handler is `createServer((req, res) => { if (handlePlexRequest(req, res)) return; handle(req, res); })`; `npm run dev` boots and `/plex/…` requests are answered by the handler, not a Next page.
- **Status:** DONE
- **Summary:** Added `import { handlePlexRequest } from "./lib/plex-http.js"` and changed the `createServer` handler to
  `if (handlePlexRequest(req, res)) return; handle(req, res);`. Live smoke: `/plex/search?q=x` → 401, `/` → 200,
  `/plex/nope/0/index.m3u8` → 404.

## Step 11 — `lib/chat.js` (9a-1): imports + `buildVideo` helpers (spec §6.9)
- **Goal:** Additive only: import `createHash`/`timingSafeEqual` + `./plex.js`, `./plex-parse.js`, `./stream-session.js`; add `safeEqualPassword(candidate)` (compare SHA-256 digests with `timingSafeEqual`; never log/echo) and async `buildVideo(source, hostPassword)` → `{ video, stream }` (youtube: `{kind:"youtube", id}` + `null`; plex: configured check, "Wrong host password.", `parsePlexItem`, `await getItem(id)`, `{kind:"plex", id, title, durationSec}` + `{epoch: 0, offset: 0}`; unknown kind → clean ack error).
- **Reads:** `lib/chat.js` (181 lines), spec §6.9 (attachment)
- **Writes:** `lib/chat.js`
- **Acceptance:** `node --check` passes; the diff is additive (no existing handler changed); with no Plex env, `buildVideo({kind:"plex", …})` yields "Plex isn’t configured on this server."
- **Status:** DONE
- **Summary:** Added `createHash`/`timingSafeEqual` to the crypto import plus `./plex.js`, `./plex-parse.js`, `./stream-session.js` imports;
  `safeEqualPassword` compares SHA-256 digests via `timingSafeEqual` (env read at call time, false when missing/empty);
  exported async `buildVideo(source, hostPassword)` → `{video, stream}`: youtube → id + `null`; plex → configured check, "Wrong host password.", `parsePlexItem`, `await plex.getItem(id)` → `{epoch: 0, offset: 0}`; unknown kind → "Unknown source kind." All 6 acceptance tests pass (live `getItem("13526")` → Final Prayer 5559 s); no handler changed.

## Step 12 — `lib/chat.js` (9a-2): `room:create` async (spec §6.9)
- **Goal:** `room:create` accepts `{ name, color, source, hostPassword? }`, `await buildVideo(...)`, creates the room with `video: { …built, rev: 0, playing: false, time: 0, at: Date.now() }` and `stream: built.stream`, then `enter(...)`; on error → `reply(ack, { ok:false, error })` and no room is created.
- **Reads:** `lib/chat.js` (after step 11), spec §6.9
- **Writes:** `lib/chat.js`
- **Acceptance:** `node --check` passes; with no Plex env a YouTube create still works; a Plex create with no env → `{ok:false, error:"Plex isn’t configured on this server."}`.
- **Status:** DONE
- **Summary:** `room:create` is now async: `await buildVideo(p.source, p.hostPassword)`, then the room is created with
  `video: { …built.video, rev: 0, playing: false, time: 0, at: Date.now() }` and `stream: built.stream`, then `enter(...)`;
  on throw → `reply(ack, {ok:false, error})` and no room is created. `node --check` passes; mock-socket scratch test:
  YouTube create works with no Plex env (ack video has `kind`/`rev:0`, room `stream: null`); Plex create with no env →
  `{ok:false, error:"Plex isn't configured on this server."}`; unknown kind → clean error, no room. `enter()` untouched (step 14 adds `stream` to its ack).

## Step 13 — `lib/chat.js` (9a-3): `video:change` async (spec §6.9)
- **Goal:** `video:change` keeps the user check + `sent` limit, `await buildVideo(source, hostPassword)`, re-checks room+user after the await; if the old video was Plex → `stopRoom(code)`; sets `room.video = { …built, rev: prev.rev+1, playing: false, time: 0, at: Date.now() }` and `room.stream` (epoch continues: old stream epoch + 1 if both Plex, else 0); emits `io.to(code).emit("video:changed", { video, stream, by: user.name })`.
- **Reads:** `lib/chat.js` (after step 12), spec §6.9
- **Writes:** `lib/chat.js`
- **Acceptance:** `node --check` passes; YouTube→YouTube bumps `rev` by 1; Plex→YouTube stops the Plex session; the `video:changed` payload includes `stream` and `by`.
- **Status:** DONE
- **Summary:** `video:change` is now async: keeps the user check + `sent` limit, captures `prev`/`prevStream` before `await buildVideo(p.source, p.hostPassword)`,
  re-checks room+user after the await, calls `stopRoom(code)` when the old video was Plex, sets `room.video = { ...built.video, rev: prev.rev+1, playing:false, time:0, at:now }`
  and `room.stream` (old epoch+1 only when both old and new are Plex, else `built.stream`), emits `video:changed {video, stream, by}`. All 16 mock-socket checks pass.

## Step 14 — `lib/chat.js` (9a-4): `player:update` fields + `stream` in ack (spec §6.9)
- **Goal:** `player:update` stops dropping fields: `room.video = { ...prev, playing: p.playing, time, at: now }`; clamps Plex `time` to `[0, durationSec]`; the join/create ack in `enter()` gains `stream: room.stream`.
- **Reads:** `lib/chat.js` (after step 13)
- **Writes:** `lib/chat.js`
- **Acceptance:** `node --check` passes; a `player:update` on a Plex room preserves `kind`/`rev`/`title`/`durationSec`; the join ack includes `stream: null` (YouTube) / `{epoch, offset}` (Plex).
- **Status:** DONE
- **Summary:** `player:update` now spreads `prev` (`{...prev, playing, time, at}`) so `kind`/`rev`/`title`/`durationSec` survive; Plex
  `time` clamps to `[0, durationSec]` (YouTube keeps the 24 h cap); `enter()` ack gains `stream: room.stream`. `node --check` passes;
  mock-socket scratch test 11/11: YouTube create ack `stream: null`, Plex join ack `{epoch:0, offset:0}`, Plex update preserves fields,
  clamps 999999→5559 and −5→0, YouTube 999999→86400.

## Step 15 — `lib/chat.js` (9a-5): delete timer + protocol comment (spec §6.9)
- **Goal:** The empty-room delete timer also calls `stopRoom(code)` when it deletes (not on the last leave, so a refresh does not kill the transcode); update the protocol header comment for the new payloads/events.
- **Reads:** `lib/chat.js` (after step 14)
- **Writes:** `lib/chat.js`
- **Acceptance:** `node --check` passes; the timer callback is `if (room.users.size === 0 && rooms.get(code) === room) { rooms.delete(code); stopRoom(code); }`; the header comment lists `source`, `hostPassword?`, `stream`, and `stream:restart` (Stage 2).
- **Status:** DONE
- **Summary:** Delete timer now runs `rooms.delete(code); stopRoom(code)` together (transcode stops on deletion,
  not on the last leave, so a refresh keeps it alive); protocol header comment updated for `source`/`hostPassword?`,
  `stream` in the create/join acks and `video:changed`, and `stream:restart` (Stage 2). `node --check` passes.

## Step 16 — `lib/roomClient.js` (spec §6.10)
- **Goal:** `createRoom(me, source, hostPassword)` and `changeVideo(source, hostPassword)` send the new payload shapes (replacing the old `video` field); `store.hostPassword` kept in memory only (set when a Plex create/change succeeds, cleared in `leaveRoom()`, never localStorage); the `video:changed` listener caches `video` + `stream` into `store.joined`; new `searchPlex(q)` → `GET /plex/search?q=` with the `x-host-password` header. (The Stage 2 `stream:restart` listener comes in step 26.)
- **Reads:** `lib/roomClient.js` (130 lines)
- **Writes:** `lib/roomClient.js`
- **Acceptance:** No `localStorage` reference near `hostPassword`; the `changeVideo` payload is `{ source, hostPassword }`; the `video:changed` refresh stores both `video` and `stream`.
- **Status:** DONE
- **Summary:** `createRoom(me, source, hostPassword)` / `changeVideo(source, hostPassword)` now send `{ source, hostPassword }`; `store.hostPassword`
  is memory-only (set on a successful Plex create/change, cleared in `leaveRoom()`, no localStorage); the `video:changed` listener caches `video` +
  `stream` into `store.joined`; new `searchPlex(q)` → `GET /plex/search?q=` with the `x-host-password` header (flat item array; server error strings on 401/503).

## Step 17 — Copy `components/HlsSyncedPlayer.jsx` (spec §6.11)
- **Goal:** Copy the delivered `HlsSyncedPlayer.jsx` verbatim into `components/` (props `{ room, initial, initialStream, socket, clockRef, apiRef, onRemote }`; `room` = the lowercase room code).
- **Reads:** the delivered attachment file (copy source)
- **Writes:** `components/HlsSyncedPlayer.jsx`
- **Acceptance:** `diff` against the delivered file exits 0; the component lazily imports `hls.js` and builds source URL `/plex/<room>/<epoch>/index.m3u8`.
- **Status:** DONE
- **Summary:** Copied the delivered `HlsSyncedPlayer.jsx` (238 lines) verbatim into `components/`; `diff` against the source exits 0.
  The component lazily imports `hls.js` (line 201) and builds the source URL `/plex/<room>/<epoch>/index.m3u8` (line 82).
  No other file touched.

## Step 18 — `components/SourcePicker.jsx` (spec §6.12)
- **Goal:** New picker with props `{ onSubmit({ source, hostPassword }), busy, submitLabel, defaultHostPassword }`: YouTube/Plex toggle; YouTube mode = one link input (`parseVideoId`); Plex mode = host-password field + link/ID input (`parsePlexItem`) or a 300 ms-debounced search box (`searchPlex`, click selects); search errors (401, 503) shown inline.
- **Reads:** `app/page.jsx` (70 lines, field markup), `lib/plex-parse.js`
- **Writes:** `components/SourcePicker.jsx`
- **Acceptance:** File is valid JSX (builds in step 24); the toggle renders both modes; YouTube validation via `parseVideoId`, Plex via `parsePlexItem` + `searchPlex`; `onSubmit` receives `{ source, hostPassword }`.
- **Status:** DONE
- **Summary:** Created `components/SourcePicker.jsx`: YouTube/Plex toggle, `parseVideoId`/`parsePlexItem` validation, 300 ms-debounced
  `searchPlex` (click selects; 401/503 errors inline) that syncs `store.hostPassword` with the typed password first — the exported
  `store` suffices, so `lib/roomClient.js` is untouched (no setter). Emits `{ source: { kind, input }, hostPassword }` with the raw
  user text in `input`; the server's `buildVideo` parses `src.input` via `parseVideoId`/`parsePlexItem`.

## Step 19 — `app/page.jsx` lobby (spec §6.13)
- **Goal:** Replace the YouTube input + Create button with `<SourcePicker>`; on submit `createRoom(me, source, hostPassword)` then `router.push(...)`; keep the join form, `leaveRoom()` on mount, and the `?room=` redirect; update the lede.
- **Reads:** `app/page.jsx` (70 lines), `components/SourcePicker.jsx`
- **Writes:** `app/page.jsx`
- **Acceptance:** `parseVideoId` is no longer imported here (it lives in the picker); the create flow calls `createRoom(me, source, hostPassword)`; the join form is unchanged.
- **Status:** DONE
- **Summary:** Lobby now renders `<SourcePicker onSubmit={create} busy>`; `create` calls `createRoom(me, source, hostPassword)`
  then `router.push(\/<room>)`. `parseVideoId` import removed; join form, `leaveRoom()` on mount, and the `?room=` redirect
  are unchanged; lede updated to "Pick a YouTube link or a Plex title…".

## Step 20 — `app/[code]/page.jsx` (14a): room state + player render (spec §6.14)
- **Goal:** Room state becomes `{ code, you, video, stream }` (`applyJoined` and `onVideoChanged` update both); render by `video.kind`, keyed on `${video.id}:${video.rev}`: `HlsSyncedPlayer` for plex (`room={room.code}`, `initial={v}`, `initialStream={room.stream}`), `SyncedPlayer` for youtube; `store.onRejoined` calls `playerApiRef.current?.applyState(res.video, res.stream)`.
- **Reads:** `app/[code]/page.jsx` (267 lines)
- **Writes:** `app/[code]/page.jsx`
- **Acceptance:** No `room.videoId`/`room.initial` references remain; both player elements are keyed `${v.id}:${v.rev}`; `HlsSyncedPlayer` receives `room={room.code}` (lowercase).
- **Status:** DONE
- **Summary:** Room state is now `{ code, you, video, stream }` — `applyJoined` and `onVideoChanged` both store `video` and `stream`.
  Player renders by `v.kind`, keyed `${v.id}:${v.rev}`: `HlsSyncedPlayer` (`room={room.code}`, `initial={v}`, `initialStream={room.stream}`) for plex,
  `SyncedPlayer` for youtube, both sharing socket/clockRef/apiRef/onRemote; `store.onRejoined` now calls `applyState(res.video, res.stream)`.

## Step 21 — `app/[code]/page.jsx` (14b): change form + title (spec §6.14)
- **Goal:** Replace the top bar's inline change-video input with `<SourcePicker>` (`submitVideo` → `changeVideo(source, hostPassword)`); show `room.video.title` next to the room code for Plex rooms; log line "X changed the video" (optionally with the title).
- **Reads:** `app/[code]/page.jsx` (after step 20)
- **Writes:** `app/[code]/page.jsx`
- **Acceptance:** The change form is a `SourcePicker` with `submitLabel="Switch"`; the top bar shows the Plex title; `changeVideo` is called with `(source, hostPassword)`.
- **Status:** DONE
- **Summary:** Topbar change form is now `<SourcePicker submitLabel="Switch" busy={switching} defaultHostPassword={plex ? store.hostPassword : null}>`
  (`parseVideoId`/`newVideo` removed); Plex title shows next to the room code; `submitVideo({source, hostPassword})` awaits
  `changeVideo(source, hostPassword)`; log line appends "to <title>" when present. `npm run build` exits 0.

## Step 22 — `app/globals.css` (spec §6.15)
- **Goal:** Add `.host video { width:100%; height:100%; background:#000; }` and `.stage-loading { position:absolute; inset:0; display:grid; place-items:center; background:rgb(0 0 0/.55); color:#fff; pointer-events:none; }`; `.stage` is already `position:relative` (verify only); add styles for the source toggle, host-password field, and search-results list matching the existing field/card look.
- **Reads:** `app/globals.css` (65 lines)
- **Writes:** `app/globals.css`
- **Acceptance:** Both spec rules are present; `.stage{position:relative}` is intact; the classes used by `SourcePicker` are styled.
- **Status:** DONE
- **Summary:** Added `.host video` (100%/100%/black) and `.stage-loading` (absolute inset overlay, 55% black, no pointer events);
  verified `.stage{position:relative}` intact. New `/* Source picker */` section styles `.source-toggle` (flex row,
  `.active` = accent fill) and `.search-results` (bordered list, full-width left-aligned buttons); `.title` styled muted.
  Host-password input is a standard `.field` (already styled).

## Step 23 — `README.md` (spec §6.16)
- **Goal:** Rewrite the README: Render setup (always-on, exactly one instance), env var table, Plex reachability/token notes (3.1), bandwidth + memory arithmetic (3.4, 6.5: 256 MB ≈ 6 min at 3 Mbps; ~1.35 GB per viewer-hour at 3 Mbps), and the known limits of spec §9.
- **Reads:** `README.md` (45 lines)
- **Writes:** `README.md`
- **Acceptance:** README has an env table (all 6 vars), the bandwidth/memory arithmetic, the single-instance rule, and the §9 limits list; no token values.
- **Status:** DONE
- **Summary:** Rewrote `README.md`: render rule (always-on, exactly one instance), 6-var env table, §3.1 reachability/token
  notes (HTTPS, header-only token, `/ping` health, long-lived token), §3.4/6.5 arithmetic (256 MB ≈ 6 min; ~1.35 GB per
  viewer-hour at 3 Mbps), and the spec §9 known-limits list. No token values present.

## Step 24 — Verify Stage 1: build + acceptance checklist (spec §10)
- **Goal:** Verify the Stage 1 build and run the Stage 1 acceptance checklist.
- **Reads:** —
- **Writes:** `PLAN.md` (statuses)
- **Acceptance:** `npm run build` exits 0; checklist: (1) with no Plex env, YouTube behaves exactly as before and Plex attempts show a clear error; (2) wrong host password rejected for create/change/search, right one works, never in logs; (3) Plex room from bare ID / link / search shows the title; (4) two browsers sync play/pause with chat log lines; (5) a mid-playback join lands at the right position; (6) server logs show ONE upstream request per segment regardless of viewer count; (7) refresh as the only user → same room, same position, transcode not restarted; (8) Plex↔YouTube switching works, old transcode stopped, no leaked timers; (9) everyone leaves → after 60 s room deleted + transcode stopped; (10) no `X-Plex-Token` in browser traffic, playlists, or console; (11) manipulated `/plex/` requests → 404/400/410, never arbitrary fetches.
- **Status:** DONE
- **Summary:** `npm run build` exits 0. All 11 checklist items verified server-side (mock-socket + curl + fetch-counting harnesses in /tmp, real .env):
  password 401/200, bare-ID Plex create with title + `{epoch:0,offset:0}`, play/pause/seek sync, late-join position, refresh keeps room + same transcode session,
  Plex→YouTube switch stops the session (1 upstream stop), capped-timer test proves delete + stop, ONE upstream segment fetch for two requests, no token in playlists/logs,
  manipulated paths 404/400/410. Two-real-browser items (live 60 s wait, in-browser UI) left user-confirmed.

## Step 25 — Stage 2: `lib/stream-session.js` 6b — **conditional: GATE B** (spec §7)
- **Goal:** Add `availableUntil` (offset + sum of listed segment durations from the latest media playlist); `seekTo(code, seconds)` → `{restarted, epoch, offset}` (no restart if `offset ≤ t ≤ availableUntil − 10 s`; otherwise stop the old session, start one at `floor(t)`, `epoch+1`, clear the room's segment cache, invalidate the id map → old epochs 410); collapse concurrent seeks (one in-flight restart per room, `pendingTarget` last-wins); ~2 s per-room cooldown; `setRestartNotifier(fn)`; idle-stop recovery (restart at the room's current position via the notifier, bump epoch, notify, answer the in-flight request with 410).
- **Conditional:** runs only if step 1 recorded GATE B; otherwise mark SKIPPED.
- **Reads:** `lib/stream-session.js` (after step 8), spec §7 (attachment)
- **Writes:** `lib/stream-session.js`
- **Acceptance:** `node --check` passes; a seek inside the window → `{restarted:false}`; a far seek → `restarted:true`, epoch+1, room cache cleared; ten rapid seeks → at most two restarts, final target wins.
- **Status:** SKIPPED
- **Summary:** Skipped: GATE A — Plex serves far-ahead segments itself.

## Step 26 — Stage 2: `lib/chat.js` 9b — **conditional: GATE B** (spec §7)
- **Goal:** In `player:update`, when the video is Plex and `action === "seek"`: update `room.video` before any await; `await seekTo(code, time)`; re-check room+user; if restarted → `room.stream = {epoch, offset}` + two emits of `stream:restart` (`socket.to(code)` with `state: {…state, action:"seek", by: user.name}`, `socket.emit` to the sender without `by`), and NO `player:state` for that seek; if not restarted → `player:state` as today; register the restart notifier (set `room.stream`, update the position, broadcast `stream:restart` with no `by`); clamp seek targets to `[0, durationSec]`.
- **Conditional:** runs only if step 1 recorded GATE B; otherwise mark SKIPPED.
- **Reads:** `lib/chat.js` (after step 15), spec §7 (attachment)
- **Writes:** `lib/chat.js`
- **Acceptance:** `node --check` passes; a seek inside the window emits only `player:state`; a far seek emits `stream:restart` to all (others with `by`) and no `player:state` for that seek.
- **Status:** SKIPPED
- **Summary:** Skipped: GATE A — Plex serves far-ahead segments itself.

## Step 27 — Stage 2: `HlsSyncedPlayer.jsx` custom control bar — **conditional: GATE B** (spec §8)
- **Goal:** Replace the native controls with a custom bar: play/pause through the same guarded paths (events still emit), a range slider over `0..durationSec` in movie time with elapsed/total labels (updated from `position()` while not dragging), on release `emit(shared.playing, t)` (+ immediate local `apply()` if `t` is inside the current window, else show Loading and wait for `stream:restart`), volume/mute, fullscreen on `.stage`, keep the 0.75 s dedupe.
- **Conditional:** runs only if step 1 recorded GATE B; otherwise mark SKIPPED.
- **Reads:** `components/HlsSyncedPlayer.jsx` (after step 17), spec §8 (attachment)
- **Writes:** `components/HlsSyncedPlayer.jsx`
- **Acceptance:** `video.controls` is removed; the slider spans the whole movie before and after restarts; a release outside the window shows Loading and lands at the target after `stream:restart`.
- **Status:** SKIPPED
- **Summary:** Skipped: GATE A — Plex serves far-ahead segments itself.

## Step 28 — Final verification + closeout (spec §10)
- **Goal:** Final build and closeout: `npm run build` exits 0; run the Stage 2 acceptance checklist if GATE B (seek in-window instant; far seek → all clients Loading → same position, "X skipped to …" in chat; ten rapid seeks → ≤2 restarts; stale epoch gets 410 → recovers without refresh; idle stop → recovery; scrub bar spans the whole movie), else confirm the GATE A branch (offset stays 0, no `seekTo`/`stream:restart`, native controls).
- **Reads:** —
- **Writes:** `PLAN.md` (final statuses), `CONTEXT.md` (Plex decisions, committed here)
- **Acceptance:** Build exits 0; the applicable checklist is complete; every step is DONE (or 25–27 SKIPPED under GATE A); the git log on `feat/plex-cc` shows one `step N: <title>` commit per step.
- **Status:** DONE
- **Summary:** `npm run build` exits 0. GATE A branch verified in code: no `seekTo`/`stream:restart` in
  `lib/stream-session.js`/`lib/chat.js` (comments only), fresh Plex rooms get `{epoch:0, offset:0}` with epoch
  continuing only via `video:change`, and `HlsSyncedPlayer.jsx` uses native controls (`video.controls = true`).
  Steps 1–24 DONE, 25–27 SKIPPED (GATE A); one `step N` commit each on `feat/plex-cc` (+ step 8 fix, handoff); CONTEXT.md pruned to 100 lines and committed here.

## Step 29 — `components/SourcePicker.jsx`: remove search + host password
- **Goal:** Simplify the picker: props `{ onSubmit, busy, submitLabel }` (drop `defaultHostPassword`); Plex mode renders a single link/ID input (keep `parsePlexItem`); `onSubmit` emits only `{ source }` (no `hostPassword`); drop the `searchPlex`/`store` imports, all search state + JSX, and the host-password field.
- **Reads:** `components/SourcePicker.jsx`
- **Writes:** `components/SourcePicker.jsx`
- **Acceptance:** No `searchPlex`/`store`/`password`/`results`/`searching`/`defaultHostPassword` references remain; `npm run build` exits 0.
- **Status:** DONE
- **Summary:** Rewrote `SourcePicker.jsx` (129 → 55 lines): props now `{ onSubmit, busy, submitLabel }`; Plex mode is a single link/ID input with
  `parsePlexItem` validation; `onSubmit` emits only `{ source: { kind, input } }`. Dropped the `searchPlex`/`store` import, all search
  state/JSX (`q`/`results`/`searching`/`searchSeq`/debounce/`select`), and the host-password field. `npm run build` exits 0.

## Step 30 — client: remove `hostPassword` + `searchPlex` (roomClient + call sites)
- **Goal:** `lib/roomClient.js`: drop `store.hostPassword`, `searchPlex()`, and the `hostPassword` param from `createRoom(me, source)` / `changeVideo(source)` (payloads `{ name, color, source }` / `{ source }`). `app/page.jsx`: `create({ source })` → `createRoom(me, source)`. `app/[code]/page.jsx`: `submitVideo({ source })` → `changeVideo(source)`; drop the `defaultHostPassword` prop. Client code no longer knows the host password or the search endpoint.
- **Reads:** `lib/roomClient.js`, `app/page.jsx`, `app/[code]/page.jsx`
- **Writes:** `lib/roomClient.js`, `app/page.jsx`, `app/[code]/page.jsx`
- **Acceptance:** No `hostPassword`/`searchPlex` references in client code (grep over `app/`, `components/`, `lib/roomClient.js`); `npm run build` exits 0.
- **Status:** DONE
- **Summary:** `roomClient.js`: dropped `store.hostPassword`, `searchPlex()`, and the `hostPassword` param — `createRoom(me, source)` /
  `changeVideo(source)` send `{ name, color, source }` / `{ source }`; `leaveRoom()` no longer clears the password. Call sites updated
  (`create({ source })`, `submitVideo({ source })`, `defaultHostPassword` prop removed; `store` import kept). Grep clean; `npm run build` exits 0.

## Step 31 — `lib/chat.js`: no host password for create/change
- **Goal:** `buildVideo(source)` — drop the `hostPassword` param and the `safeEqualPassword` check ("Wrong host password."), remove `safeEqualPassword` and the now-unused `createHash`/`timingSafeEqual` imports, update the protocol header comment (drop `hostPassword?` from `room:create`/`video:change`). `lib/plex-http.js` is UNTOUCHED: `HOST_PASSWORD` stays in use server-side only for the `x-host-password` check on `GET /plex/search`.
- **Reads:** `lib/chat.js`
- **Writes:** `lib/chat.js`
- **Acceptance:** `node --check lib/chat.js` passes; no `hostPassword`/`safeEqualPassword` in `lib/chat.js`; grep for `hostPassword` across `app/`, `components/`, `lib/roomClient.js` is empty; `npm run build` exits 0.
- **Status:** DONE
- **Summary:** `buildVideo(source)` — dropped the `hostPassword` param and the `safeEqualPassword` check ("Wrong host
  password."), deleted `safeEqualPassword` and the `createHash`/`timingSafeEqual` imports, updated both call sites
  (`room:create`, `video:change`) and the protocol header comment (no `hostPassword?`). `node --check` passes, no
  password references remain in the file, `npm run build` exits 0.

## Step 32 — Docs: README + CONTEXT + BROWSER_TEST (post search/password removal)
- **Goal:** `README.md`: env table `HOST_PASSWORD` → "server-only: required as the `x-host-password` header for `GET /plex/search`; never sent to the browser"; files list: picker = "YouTube link / Plex link or ID" (no search). `CONTEXT.md`: drop `searchPlex` from exports, `hostPassword` from the store shape and socket events; security line: `HOST_PASSWORD` gates only `/plex/search`. `BROWSER_TEST.md`: T1 → no password/search step.
- **Reads:** `README.md`, `CONTEXT.md`
- **Writes:** `README.md`, `CONTEXT.md`, `BROWSER_TEST.md`
- **Acceptance:** No client-side host-password or search-UI mentions remain in the three files; `HOST_PASSWORD` documented as server-only.
- **Status:** DONE
- **Summary:** `README.md`: env table `HOST_PASSWORD` now "Server-only: required as the `x-host-password` header for `GET /plex/search`;
  never sent to the browser"; picker line now "YouTube link / Plex link or ID". `CONTEXT.md`: home-page bullet fixed to
  `createRoom(me, source)` (exports/store/socket-event lines were already clean); security bullet kept — `HOST_PASSWORD` gates only
  `/plex/search`. `BROWSER_TEST.md`: T1 step now "toggle **Plex**, enter a Plex ID or link". Grep clean; CONTEXT.md 99 lines.

## Cross-step notes
- GATE A = Plex serves far-ahead segments itself (spec 3.3 row 1) → skip Stage 2: no `seekTo`/`stream:restart`, `epoch` stays 0, native controls. GATE B = build Stage 2 exactly as spec §7 writes it.
- `epoch` starts at 0 and only increases; it continues across `video:change` (Plex→Plex: old epoch + 1) and never resets within a room's lifetime.
- `rev` starts at 0, +1 on every `video:change`; the player key is `${video.id}:${video.rev}` (replaces the old `key={videoId}`).
- `room.stream` is `{epoch, offset}` for Plex, `null` for YouTube; the join/create ack and `video:changed` both carry it.
- `stopRoom(code)` must be a no-op for YouTube rooms and unknown codes (it is called from the 60 s delete timer and from `video:change`).
- `player:update` must spread `room.video` (`{...prev, …}`) — the old rebuild dropped `kind`/`rev`/`title`/`durationSec`.
- 410 contract: a request with a stale epoch gets 410 Gone; the player stops retrying and waits up to 8 s for `stream:restart` (Stage 2).
- Token hygiene: `X-Plex-Token` is header-only on upstream requests, stripped from rewritten playlists, redacted in all logs; rewritten URLs are opaque ids only (no open proxy).
- Async handlers (`room:create`, `video:change`, Stage 2 seeks) re-check that the room exists and the socket's user is still in it after every await.

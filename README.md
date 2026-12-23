# Watch Together (Next.js + Socket.IO + YouTube + Plex)

Create a room from a YouTube link **or a Plex title**, share the code (or invite
link), and everyone watches in sync. Play, pause and seeking are shared, and
anyone who joins mid-video starts at the right moment. A text chat sits beside
the player. Plex titles are transcoded by *your* Plex server and relayed through
this app — one shared transcode per room, never a per-viewer stream.

## Run

```bash
npm install
```

Development — two terminals:

```bash
npm run dev:server               # Socket.IO + /plex/* on http://localhost:3001
npm run dev:web                  # http://localhost:3000
```

`dev:web` needs a gitignored `apps/web/.env.local` containing
`NEXT_PUBLIC_SOCKET_URL=http://localhost:3001`.

Production: `npm run build` (web) and `npm run start` (server). Open the app in
two windows to try it.

### Render setup: always-on, exactly one instance

All state lives in server memory: rooms, chat, playback state, Plex transcode
sessions and the segment cache. Therefore:

- Run **exactly one instance** — a second instance would see none of the rooms
  (and would double-transcode).
- Keep it **always-on**: it must be a long-lived Node process on a host that
  allows WebSocket upgrades and TLS (not a serverless platform such as Vercel).
- Scaling out is out of scope; it would need `@socket.io/redis-adapter` plus
  room state in Redis.

## Environment

The server reads these from `.env` (see `.env.example`) **at call time** — never
hard-coded, never sent to the browser.

| Variable | Default | Description |
|---|---|---|
| `PLEX_URL` | — | Base URL of the Plex server. **No trailing slash, must be HTTPS** (a public relay URL is fine). |
| `PLEX_TOKEN` | — | Plex account token. Sent only as the `X-Plex-Token` header on upstream requests; must be a long-lived account token. |
| `HOST_PASSWORD` | — | Server-only: required as the `x-host-password` header for `GET /plex/search`; never sent to the browser. |
| `MAX_BITRATE_KBPS` | `3000` | Target transcode bitrate in kbps. |
| `CACHE_MB` | `256` | Segment cache budget in MB; oldest segments evicted first over budget. |
| `MAX_RESOLUTION` | *(optional)* | Cap the transcode resolution, e.g. `1280x720`. |

With no `PLEX_URL`/`PLEX_TOKEN` set, the app behaves exactly as the
YouTube-only version: Plex attempts fail with a clear "not configured" error.

## Plex: reachability and token (spec §3.1)

- The server must reach `PLEX_URL` over **HTTPS** (verified against the public
  `plex.direct` relay, Plex 1.43.5.11079). The relay is the exact URL the
  deployed app will use.
- The token works as the **`X-Plex-Token` header** for both metadata and
  transcode requests. It is header-only: stripped from every rewritten playlist
  and redacted in logs; rewritten URLs carry opaque ids, so the token never
  reaches the browser.
- `/status/health` returns 404 on Plex 1.43.5 — use **`/ping`** for health
  checks.
- **Token validity is not verifiable via any Plex API.** You must confirm the
  token is a *long-lived account token*; a transient token (≤48 h) will work at
  first and then break the room after it expires.

## Bandwidth and memory (spec §3.4, §6.5)

One room = one transcode: the server fetches each segment **once** from Plex
and serves it to every viewer, so upstream traffic scales with rooms, not
viewers. At 3 Mbps the arithmetic is:

- **256 MB ≈ 6 min** at 3 Mbps — so the default `CACHE_MB=256` cache holds a
  few minutes of the current stream, and re-fetches of recent segments are
  served from cache instead of Plex.
- **~1.35 GB per viewer-hour** at 3 Mbps — budget egress from this number per
  room in use.

## Known limits

**General / YouTube**
- **Autoplay:** browsers (Safari especially) may refuse to autoplay for someone
  who joins mid-video. They get a "Tap to join the shared playback" overlay.
- **Ads:** a YouTube ad playing for one viewer can briefly throw their position
  off. They are pulled back to the group afterward, but a scrub during an ad is
  indistinguishable from a real one.
- **Playback speed** isn't synced, and drift correction is skipped while speed
  isn't 1x.
- **Embedding:** videos with embedding disabled show an error in place of the
  player.
- Everyone has equal control.

**Plex (v1 scope, spec §9)**
- The token must be a **long-lived account token**: validity is not verifiable
  via API, and a transient token (≤48 h) breaks the room after it expires.
- Plex auto-kills **idle transcodes after ~15–30 s**, so the server pings the
  session every 10 s while a room exists.
- A **client disconnect does not abort** the in-flight segment fetch (v1: the
  fetch finishes and the result is discarded).
- Rooms are **deleted 60 s after the last user leaves**, and the transcode
  stops at that point (a refresh within 60 s keeps the room alive).
- **No per-user identity persistence** beyond the tab — this is an anonymous
  app with no accounts.

## How the sync works

The server stores one playback state per room: *"at server time `at`, the video
was at `time` seconds, and is/isn't playing"*. While playing, the current
position is `time + (now - at)`, so a late joiner just computes it.

- **Play / pause / seek:** the client that did it sends `player:update`; the
  server stores it and forwards it to everyone else, who move their player to
  match.
- **Clocks:** each client measures its offset from the server clock (4 pings,
  best round trip) so "now" means the same thing everywhere, regardless of
  device clock errors.
- **Detecting the user (YouTube):** the YouTube API reports play/pause but not
  seeks, so `app/SyncedPlayer.jsx` polls the player twice a second and treats a
  jump in `currentTime` as a seek. Events caused by the app's own
  `seekTo/playVideo` calls are ignored for ~1 s.
- **Plex rooms:** the player (`components/HlsSyncedPlayer.jsx`) loads
  `/plex/<room>/<epoch>/index.m3u8`; the server rewrites every URI to an opaque
  id and serves segments from the shared transcode.
- **Drift:** if a viewer falls more than 2 s behind (buffering, throttled
  tab), they are nudged back to the group's position.

## Files

- `server.js` custom Next server with Socket.IO on the same port; intercepts `/plex/*`
- `lib/chat.js` rooms, chat and playback state (events are documented at the top)
- `lib/youtube.js` link/ID parsing, shared by client and server
- `lib/plex.js` server-only Plex API client (env read at call time)
- `lib/plex-parse.js` Plex link/ID parsing, shared by client and server
- `lib/plex-http.js` the `/plex/*` HTTP handler (search, playlists, segments)
- `lib/segment-cache.js` byte-budgeted segment cache with in-flight de-dup
- `lib/stream-session.js` one transcode session per room, playlist rewriting, 10 s keep-alive pings
- `lib/roomClient.js` client-side room API wrapper
- `components/HlsSyncedPlayer.jsx` the synced Plex (HLS) player
- `components/SourcePicker.jsx` YouTube/Plex source picker (YouTube link / Plex link or ID)
- `app/page.jsx` lobby; `app/[code]/page.jsx` room layout, chat, reconnect handling
- `app/SyncedPlayer.jsx` the synced YouTube player

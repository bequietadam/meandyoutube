# PLAN: meandyoutube — single source input (drop the YouTube/Plex switch)

> Model budget: ~8 steps. Each step touches at most 1–2 files and 1 logical unit
> (one function, one component, one page).
> Context rule: each step may read **only** the files listed under "Reads".
> Commit style: one commit per step on `feat/plex-cc`, message `step N: <title>`.

Status legend: `TODO` / `IN_PROGRESS` / `DONE` / `BLOCKED`

## Assumptions
1. Detection order: a bare numeric string is ALWAYS a Plex ID attempt first (via `parsePlexItem`),
   even an 11-digit string that could look like a YouTube ID — numeric-only YouTube IDs can no
   longer be entered.
2. Page-facing error text never mentions Plex. Exactly two user-facing wordings:
   `That doesn't look like a valid link or ID.` (empty/unparseable input) and
   `That ID isn't available on this server.` (Plex unconfigured on the server, or the ID unknown
   to Plex).
3. The socket `source` payload becomes a plain string with no `kind` field; `lib/roomClient.js`
   already passes `source` through verbatim and needs no edit.
4. Removing `GET /plex/search` also removes the now-unused `HOST_PASSWORD` gate code
   (`hostPasswordOk` + the `createHash`/`timingSafeEqual` imports in `lib/plex-http.js`); the env
   var may stay in `.env`.
5. Internal Plex machinery is untouched: `plex.js` `getItem`/`isConfigured`, `stream-session`,
   `segment-cache`, `HlsSyncedPlayer`, the `room.video {kind,id,...}` model (kind-based player
   selection and title display stay), `stopRoom`, epoch logic, rate limits, and the
   `/plex/<room>/<epoch>/index.m3u8|pl|seg` stream routes. Repo docs (`README.md`,
   `BROWSER_TEST.md`) keep their Plex mentions.

## Step 1 — `parsePlexItem`: bare numeric ID only
- **Goal:** Reduce `parsePlexItem` in `lib/plex-parse.js` to accept only a bare numeric ID, dropping the app.plex.tv link and `/library/metadata/<id>` branches.
- **Reads:** `lib/plex-parse.js`
- **Writes:** `lib/plex-parse.js`
- **Acceptance:** `node --check lib/plex-parse.js` passes and `node --input-type=module -e "import { parsePlexItem } from './lib/plex-parse.js'; console.log(parsePlexItem('12345'), parsePlexItem('/library/metadata/123'), parsePlexItem('https://app.plex.tv/desktop/plexwatch?x=1'))"` prints `12345 null null`.
- **Status:** DONE
- **Summary:** `parsePlexItem` reduced to bare numeric ID only; app.plex.tv link and
  `/library/metadata/<id>` branches dropped, `METADATA` regex and `decodeURIComponent`
  removed. Acceptance prints `12345 null null`; committed on `feat/plex-cc`.

## Step 2 — `buildVideo`: resolve raw text server-side
- **Goal:** Rework `buildVideo` in `lib/chat.js` to take the client's raw string — try a bare Plex ID first (configured check, `parsePlexItem`, `plex.getItem`), then the YouTube link/ID parser — with Plex-free error messages, and update the file header to document `source` as a plain string.
- **Reads:** `lib/chat.js`, `lib/plex-parse.js`
- **Writes:** `lib/chat.js`
- **Acceptance:** `node --check lib/chat.js` passes; with no `PLEX_URL`/`PLEX_TOKEN` set, `node --input-type=module -e "import { buildVideo } from './lib/chat.js'; buildVideo('dQw4w9WgXcQ').then(v=>console.log(v.video.kind)); buildVideo('999').catch(e=>console.log(e.message)); buildVideo('nonsense').catch(e=>console.log(e.message))"` prints `youtube`, `That ID isn't available on this server.`, `That doesn't look like a valid link or ID.`; no `new Error(...)` string in the file contains "Plex".
- **Status:** DONE
- **Summary:** `buildVideo(source)` now takes the client's raw string: bare numeric → Plex attempt
  first (`isConfigured`, `parsePlexItem`, `getItem`), else the YouTube parser; header documents
  `source` as a plain string. Clean-env acceptance prints `youtube` / `That ID isn't available on this server.` /
  `That doesn't look like a valid link or ID.`; no `new Error` string mentions Plex. Committed on `feat/plex-cc`.

## Step 3 — `SourcePicker`: one field, plain string
- **Goal:** Replace the YouTube/Plex toggle and its two inputs in `components/SourcePicker.jsx` with a single text field that emits the raw string (drop the `parseVideoId`/`parsePlexItem` client validation and the `kind` field).
- **Reads:** `components/SourcePicker.jsx`
- **Writes:** `components/SourcePicker.jsx`
- **Acceptance:** The file has exactly one `<input`, no `parseVideoId`/`parsePlexItem` imports, no `kind` in the emitted payload, and `grep -in plex components/SourcePicker.jsx` returns nothing; `npm run build` exits 0.
- **Status:** DONE
- **Summary:** Toggle and both inputs replaced by one text field labeled "YouTube link or video ID"
  that emits the raw string via `onSubmit` (empty input is a no-op; no client validation, no
  `kind`, no Plex mention anywhere in the file). `npm run build` exits 0; committed on `feat/plex-cc`.

## Step 4 — Lobby page: single source field
- **Goal:** Point the lobby create form in `app/page.jsx` at the new single-field picker, pass its plain string as `source` to `createRoom`, and remove the Plex mention from the lede text.
- **Reads:** `app/page.jsx`, `components/SourcePicker.jsx`
- **Writes:** `app/page.jsx`
- **Acceptance:** `grep -in plex app/page.jsx` returns nothing; the create handler sends `room:create` with `source` as the raw string; the lobby renders exactly one source input; `npm run build` exits 0.
- **Status:** DONE
- **Summary:** Lobby `create` now takes the picker's raw string (no object destructure) and passes it
  to `createRoom`; lede no longer mentions Plex (now "Pick a YouTube link or video ID"). Lobby
  renders exactly one source input; `grep -in plex app/page.jsx` empty; `npm run build` exits 0.

## Step 5 — Room page: single source field
- **Goal:** Point the room's change-video form in `app/[code]/page.jsx` at the new single-field picker and pass its plain string to `changeVideo`, keeping the server-driven `kind`-based player render and title display.
- **Reads:** `app/[code]/page.jsx`, `components/SourcePicker.jsx`
- **Writes:** `app/[code]/page.jsx`
- **Acceptance:** The change form renders exactly one source input; `changeVideo` is called with a plain string; no user-visible string literal contains "Plex" (the `kind === "plex"` branch and the `HlsSyncedPlayer` wiring stay); `npm run build` exits 0.
- **Status:** DONE
- **Summary:** `submitVideo(source)` now takes the picker's raw string directly (no object
  destructure) and passes it verbatim to `changeVideo`; the `kind === "plex"` title branch and
  `HlsSyncedPlayer` wiring are untouched. Change form renders one input; `npm run build` exits 0.

## Step 6 — Remove `GET /plex/search` and the host-password gate
- **Goal:** Delete the `GET /plex/search` branch from `handlePlexRequest` in `lib/plex-http.js` along with `hostPasswordOk` and the now-unused crypto imports, leaving the stream routes unchanged.
- **Reads:** `lib/plex-http.js`
- **Writes:** `lib/plex-http.js`
- **Acceptance:** `node --check lib/plex-http.js` passes; `grep -n "search\|HOST_PASSWORD\|hostPasswordOk\|createHash\|timingSafeEqual" lib/plex-http.js` returns nothing; with the server running, `curl -s http://localhost:3001/plex/search?q=test` returns 404 and `curl -s -o /dev/null -w '%{http_code}' http://localhost:3001/plex/no-such-room/0/index.m3u8` returns 404 (stream routing intact).
- **Status:** DONE
- **Summary:** Dropped the `GET /plex/search` branch, `hostPasswordOk`, the `createHash`/`timingSafeEqual` imports (plus the
  now-unused `./plex.js` import) and the host-password header note. Stream routes unchanged: both curls 404,
  `node --check` OK; grep clean except one `url.searchParams` false positive in the untouched stream routes.

## Step 7 — Remove `search` from `lib/plex.js`
- **Goal:** Delete the `search` function (and any helper it uniquely used) from `lib/plex.js`, keeping `getItem`, `isConfigured`, and the rest of the API client.
- **Reads:** `lib/plex.js`
- **Writes:** `lib/plex.js`
- **Acceptance:** `node --check lib/plex.js` passes; `grep -n "search" lib/plex.js` returns nothing; `node --input-type=module -e "import * as p from './lib/plex.js'; console.log(typeof p.getItem, p.isConfigured())"` prints `function false` (or `true` when configured).
- **Status:** DONE
- **Summary:** Deleted `search` plus its unique helpers (`playableItems`, `SEARCH_LIMIT`,
  `SEARCH_CAP`); `getItem`, `isConfigured`, `transcodeUrl`, `fetchUpstream`, `stopTranscode`,
  `pingTranscode` untouched. `node --check` OK, `grep -n "search"` empty, clean-env import
  prints `function false`; committed on `feat/plex-cc`.

## Step 8 — `globals.css`: drop dead picker styles
- **Goal:** Remove the now-unused source-toggle and search-results styles (`.source-toggle`, `.search-results`) from `app/globals.css`, leaving every other rule (including `.title`) untouched.
- **Reads:** `app/globals.css`
- **Writes:** `app/globals.css`
- **Acceptance:** `grep -n "source-toggle\|search-results" app/globals.css` returns nothing; no other CSS rule changed; `npm run build` exits 0.
- **Status:** DONE
- **Summary:** Dropped the whole `/* Source picker */` block (`.source-toggle`,
  `.source-toggle button/.active`, `.search-results`, `.search-results button/:hover`)
  from `app/globals.css`; no other rule touched. Grep clean; `npm run build` exits 0.

## Cross-step notes
- `lib/roomClient.js` needs no edit: `createRoom(me, source)` / `changeVideo(source)` pass
  `source` through verbatim, so it becomes a plain string automatically (verify when wiring the
  pages in steps 4–5).
- The server→client acks keep the `{kind, id, ...}` video shape: players are selected by
  `room.video.kind` (server-decided), never by what the user typed.
- `server.js` keeps intercepting `/plex/*` before Next for the stream routes; only the `search`
  branch goes away.
- `lib/plex-parse.js` stays (now bare-ID only) because `buildVideo` uses it server-side; nothing
  on the client imports it anymore.
- Repo docs (`README.md`, `BROWSER_TEST.md`) keep their Plex mentions — do not edit them in this
  plan.

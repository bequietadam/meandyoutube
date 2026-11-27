# HANDOFF — meandyoutube

Anonymous watch-party app (Next.js 15 + Socket.IO, no accounts).
State: SINGLE SOURCE INPUT COMPLETE — the YouTube/Plex switch is gone. Branch `feat/plex-cc`.
PLAN closed: 8 DONE (steps 1–8), final review subagent passed all acceptance criteria.

## DONE
- SourcePicker is one field ("YouTube link or video ID") emitting a plain string (lobby + change-video).
- Server-side resolution in `buildVideo` (lib/chat.js): bare Plex ID first (isConfigured → parsePlexItem → getItem), then the YouTube parser; exactly two Plex-free error wordings.
- `parsePlexItem` is bare numeric ID only (app.plex.tv / metadata-path branches removed).
- `GET /plex/search` + `hostPasswordOk` + crypto imports removed (plex-http.js); `search` + `playableItems` removed (plex.js); stream routes untouched.
- Dead `.source-toggle` / `.search-results` styles removed (globals.css).
- Lobby lede + room page carry no user-visible Plex; the `kind === "plex"` player branch and title display stay (server-driven).
- One commit per step on `feat/plex-cc`; `npm run build` exits 0; tree clean.
- Browser test PASSED (user, 2026-11-27): create + change-video through the single-field picker works end-to-end.

## NEXT
- None in PLAN.md.

## REMAINING
- None.

## Key decisions & gotchas
- A bare numeric string is ALWAYS tried as a Plex ID first — all-digit YouTube IDs can no longer be entered (accepted trade-off).
- Page-facing errors never say "Plex": "That doesn't look like a valid link or ID." / "That ID isn't available on this server." (misconfiguration and unknown ID are deliberately conflated).
- Socket `source` payload is a plain string with no `kind`; `roomClient.js` needed no edit (passes it verbatim).
- `HOST_PASSWORD` may stay in `.env` but is no longer read by any code.
- Internal Plex machinery untouched: `getItem`/`isConfigured`, stream-session, segment-cache, HlsSyncedPlayer, stopRoom, epoch logic, rate limits, `/plex/<room>/<epoch>/*` stream routes.
- Repo docs (README.md, BROWSER_TEST.md) keep their Plex mentions — user decided web pages only.
- `node -e` import tests on the chat.js/plex.js chain can hang on open handles — capture output, then kill.
- Commit style: `step N: <title>`, one commit per step. Dev: `npm run dev` (3001). Build: `npm run build`.

## Open BLOCKED items
- None.

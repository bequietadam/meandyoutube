# BROWSER TEST — Plex shared streaming (Stage 1, GATE A)

Two real browsers (A = host, B = guest) + the real Plex server.
Server: `npm run dev` (port 3001) on the machine with the local `.env` (PLEX_URL / PLEX_TOKEN / HOST_PASSWORD).
Tick as you go. Items marked (done) were already verified server-side in step 24.

## Setup
- [ ] `npm run dev` running on :3001
- [ ] Browser A (e.g. Chrome) → http://localhost:3001
- [ ] Browser B (a *different* browser, e.g. Firefox/Safari) → http://localhost:3001
- [ ] DevTools Network tab open in both (for T7)

## T1 — Create a Plex room (A)
- [ ] Lobby → toggle **Plex**, enter host password + a Plex ID/link (or search, click a result)
- [ ] Create → lands on `/<code>`
- [ ] **Title shows** next to the room code
- [ ] Press play; video starts

## T2 — Sync (B joins)
- [ ] B joins via the join form → lands at the **current position**, not 0:00
- [ ] Play/pause in A → B follows within ~1 s; chat log line "X played/paused"
- [ ] Play/pause in B → A follows; log line appears

## T3 — Mid-playback join
- [ ] B leaves, re-joins after ~1–2 min of playback → lands at the right movie position

## T4 — Refresh keeps the transcode
- [ ] B leaves; A is the only user → refresh A's tab
- [ ] Same room, same position — **no restart from 0:00**
- [ ] Server log: no new transcode start (same session continues)

## T5 — Plex ↔ YouTube switch (A)
- [ ] Top bar **Switch** → YouTube link → player swaps to YouTube
- [ ] Server log: old Plex transcode stopped (one upstream stop)
- [ ] Switch back to a Plex title → new transcode, title shows
- [ ] (optional) Plex → different Plex title

## T6 — 60 s delete
- [ ] All browsers leave the room (navigate away)
- [ ] After ~60 s: joining the code fails; server log shows room delete + transcode stop

## T7 — Token hygiene (watch during all of the above)
- [ ] No `X-Plex-Token` header in any browser request
- [ ] No token in any request URL (only `/plex/…/…?id=N` opaque ids)
- [ ] Player-fetched playlists contain no token
- [ ] Server console: no token in any log line

## T8 — Token validity (user-side, outside the app)
- [ ] Confirm `PLEX_TOKEN` in `.env` is a **long-lived account token**, not a ≤48 h transient one

## Known v1 limits (no need to test)
- Client-disconnect abort is plumbed but ignored: an upstream fetch finishes and is discarded.
- Stage 2 (seek restarts, custom scrub bar) intentionally absent — GATE A: native controls, `stream` stays `{epoch:0, offset:0}`.

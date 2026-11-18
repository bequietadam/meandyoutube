# PLAN: meandyoutube — anonymous generated usernames with palette colors

> Model budget: ~4 steps. Each step touches at most 1–2 files and 1 logical unit
> (one function, one component, one test file).
> Context rule: each step may read **only** the files listed under "Reads".

Status legend: `TODO` / `IN_PROGRESS` / `DONE` / `BLOCKED`

## Assumptions
- The identity `{ id, name, color }` is generated once per browser and persisted in localStorage under `meandyoutube-identity`; a returning visitor keeps the same username and color.
- The client-generated `id` (8 random chars) is sent as the user id, so reconnects reuse it via `sessionRef`; the server's `randomUUID` is only the fallback when no valid id is supplied.
- `color` is optional end-to-end: the server accepts only `/^#[0-9a-f]{6}$/i` and otherwise derives a deterministic color from the user id, keeping the API backward compatible with old clients.
- The existing hue-from-id tint in `page.jsx` stays as the rendering fallback for any user object that lacks a stored color.
- The single commit on `feat/mvp` bundles the pre-existing logo tweaks in `page.jsx`/`globals.css` together with the new identity changes.

## Step 1 — Add client identity module `lib/identity.js`
- **Goal:** Provide a client-side module that generates an anonymous identity and persists it in localStorage with SSR-safe guards.
- **Reads:** `app/page.jsx`
- **Writes:** `lib/identity.js`
- **Acceptance:** `node --check lib/identity.js` passes; module exports `generateIdentity()` -> `{ id (8 chars), name ("adjective animal"), color }` and `loadOrCreateIdentity()` (no `window` -> generate; corrupt JSON -> regenerate; storage error -> keep in-memory), using exactly 16 adjectives, 20 animals, and the 10-hex palette.
- **Status:** DONE
- **Summary:** Added `lib/identity.js` with named exports `generateIdentity()` and `loadOrCreateIdentity()` (16 adjectives, 20 animals, 10-hex palette).
  `id` = 8 chars a-z0-9 via `crypto.getRandomValues` (Math.random fallback); storage guarded: no `window` -> in-memory, corrupt entry -> regenerate + save, storage throw -> keep in-memory.
  Verified with `node --check` and a `node -e` smoke test (id length/charset, name regex, palette membership).

## Step 2 — Extend server `lib/chat.js` with user color
- **Goal:** Accept an optional `color` in `room:create`/`room:join`, sanitize it, and store it in the user object broadcast in roster/presence.
- **Reads:** `lib/chat.js`
- **Writes:** `lib/chat.js`
- **Acceptance:** `node --check server.js` passes; user objects are `{ id, name, color }`; malformed/absent color derives deterministically from the user id; ADJ/NOUN room-code lists and the "Guest" fallback are untouched.
- **Status:** DONE
- **Summary:** `room:create`/`room:join` now accept optional `color`; `cleanColor(c, id)` accepts only `/^#[0-9a-f]{6}$/i`,
  else `colorFor(id)` derives deterministically (31-char hash mod 10) into the shared 10-color palette.
  Stored user is `{ id, name, color }`, flowing unchanged through roster/presence/chat; ADJ/NOUN and "Guest" untouched. `node --check` passes for both files.

## Step 3 — Rework `app/page.jsx` lobby to auto-identity
- **Goal:** Replace the typed Display-name input with a read-only auto-generated identity and send name plus color in every room payload.
- **Reads:** `app/page.jsx`, `lib/identity.js`
- **Writes:** `app/page.jsx`
- **Acceptance:** Name input and name state are removed; identity loads in a mount-only (client-only) `useEffect`; lobby shows read-only "You are: <name>" in the user's color; `room:create`, `room:join`, and the reconnect path send name AND color; user chips and chat sender names render with the user's color (fallback: existing hue-from-id tint).
- **Status:** DONE
- **Summary:** Removed the Display-name input and `name` state; identity loads in a mount-only client-only `useEffect` (`me` state).
  Lobby shows read-only "You are: <name>" in `me.color`; Create disabled until `me` loads; chips/chats prefer stored color over `tint(id)`.
  `room:create`, `room:join`, and the reconnect path (via extended `sessionRef`/`applyJoined` color) all send name + color. `npm run build` passes.

## Step 4 — Verify and commit
- **Goal:** Run the build and syntax checks, then make one git commit on branch `feat/mvp` of all working-tree changes.
- **Reads:** — (none)
- **Writes:** — (no file; a single git commit)
- **Acceptance:** `npm run build` succeeds, `node --check server.js` passes, and exactly one new commit on `feat/mvp` with message "feat: anonymous generated usernames with palette colors" includes `lib/identity.js`, `lib/chat.js`, `app/page.jsx`, and `globals.css`.
- **Status:** DONE
- **Summary:** `npm run build` and `node --check` for `server.js`, `lib/chat.js`, `lib/identity.js` all pass on branch `feat/mvp`.
  One commit "feat: anonymous generated usernames with palette colors" contains exactly the six expected files
  (`lib/identity.js`, `lib/chat.js`, `app/page.jsx`, `app/globals.css`, `PLAN.md`, `CONTEXT.md`); verified via `git show --stat HEAD`.

## Cross-step notes
- Identity shape: `{ id: <8 random chars>, name: "<adjective> <animal>", color: "#rrggbb" }`.
- localStorage key: `meandyoutube-identity`.
- Server color rule: accept only `/^#[0-9a-f]{6}$/i`; on mismatch derive deterministically from the user id.
- Palette (10): #ef4444 #f97316 #eab308 #22c55e #14b8a6 #3b82f6 #8b5cf6 #ec4899 #f59e0b #6b7280.
- The client identity `id` is the user id sent to the server; the server's `randomUUID` is only the fallback when no valid id arrives.
- Post-review fix: the Join button is disabled until `me` loads and the `join` handler also guards on `me`, so a form submit before the identity effect fires can't throw on `me.name`.

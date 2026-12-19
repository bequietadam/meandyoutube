# HANDOFF-ui — meandyoutube UI redesign

Anonymous watch-party app (Next.js 15 App Router + custom server.js, port 3001).
Dir: meandyoutube/. Branch: **feat/ui** (created from release/plex, tree clean).
Scope: full pass — design + contrast P0 fix + fonts + hover/active/ARIA + light/dark theme system + mobile bottom sheet. Scope set by user, 2026-12-18.

## DONE
- Research topics 1–4 (all docs in ui-research/ outside the repo):
  - 01-current-ui-audit.md — P0 dark-mode contrast failures (user colors 2.1–4.3:1; error red 3.0:1); phantom "Atkinson Hyperlegible" (never loaded); 420px fixed sidebar (mobile); zero hover states; aria gaps.
  - 02-visual-language.md — 3 directions: A Cleanroom / B Observatory / C Signal Deck. B = deep blue-black + cyan, Space Grotesk + IBM Plex Mono, corner brackets, 2–3% scanlines, one glow recipe. C = comms-terminal: JetBrains Mono + Atkinson Hyperlegible, teal #2DD4BF/#0F766E, status dots, "›" prompts, status strip, transponder room code.
  - 03-theming-implementation.md — data-theme architecture (explicit vs system; :not([data-theme]) :not([data-theme="light"]) fallback; zero-JS FOUC); inline head script; viewport export theme-color pair; 45% color-mix contrast recipe (audit's 65% proposal FAILED — verified ≥ 4.74:1); bottom-sheet mobile layout (48px peek / 62dvh) + dvh + safe areas + sticky composer; pitfalls.
  - 04-visual-baseline.md — DOM-level: /DEMO ships EMPTY p[role=alert]; lobby Join disabled until code typed; .lobby.card reused on room.
- Direction chosen by user (2026-12-18, from the mockup showcase): **B + C mix** — "cleaner version of the gradient and more marked shadow of B, with the font and color of C, also the logo should be in mono".
- Font showcase (4 versions × dark/light/mobile). Verified v5 dark desktop:Cousine wordmark with teal dot, C-style palette, corner brackets, status strip, scanlines.
- **v5 PICKED + REFINED (locked 2026-12-19, user pick = A "restrained")** — full spec in ui-research/05-refinement-variants.md (final adjustments section):
  - Fonts: Cousine 400/700 (mono — wordmark, room code, status strip, buttons, inputs, any data) + Atkinson Hyperlegible 400/700 (body).
  - Mono wordmark `<b>me&you</b><i>tube</i>` (Cousine 700 bold / 400 light, 1.7rem, letter-spacing -.02em) + teal caret dot (9px, 2.4s fade pulse).
  - Palette: C — teal accent #2DD4BF dark / #0F766E light; bg #0B0F11 dark / #F5F6F4 light; surface #10161A dark / #FFFFFF light.
  - Effects: B — cleaner radial accent vignette on body, marked card/CTA shadows, corner brackets (12px ticks, 2px borders, accent 66%, top-left + bottom-right) on lobby card + topbar + stage only (NEVER sidebar), 2–3% scanlines on topbar + stage, one glow recipe (`.glow` 420×260px at 50% 46%, accent 16% → transparent 74%, z-index 1), one livedot.
  - Motifs: status strip (livedot + transponder room-code button + `MEM 3 · SYNC LOCK · T+1:23` mono tabular + 5-bar sig cluster, 5th bar opacity .3), "›" section labels on the LOBBY only (People/Chat labels have NO chevrons), 28-tick strip under the scrub bar (`.ticks` inside `.stagebody` after `.scrub`, aria-hidden, bars 2px, accent 55%, `--h` 4–12px, 74% width, 14px tall).
- Mockup locked: `ui-research/mockups/v5-refined-a.html` (dark verified 1280×900 via `#dark` hash; captures need `--virtual-time-budget=4000` or the .msg rise animation shows mid-transition).
- PLAN-ui.md WRITTEN (2026-12-19, planning subagent): 12 steps, concrete values, no image recognition at implementation time, deferred light/mobile check. Reads/writes per step; Assumptions section (incl. 45% contrast recipe override, local-font copies, sandbox caveats).
- CONTEXT.md refreshed (UI section appended 2026-12-19, existing Plex content kept).
- git: `M CONTEXT.md`, `?? PLAN-ui.md`, `?? HANDOFF-ui.md` — nothing committed (zero-commit planning session).

## EXECUTION COMPLETE (2026-12-19) — all 12 steps DONE + review fix
- Commits on `feat/ui` (off release/plex): 8019da0 (1 tokens), 5f8fcdd (2 fonts), 1531aec (3 FOUC guard), 355c443 (4 ThemeToggle), 0dabc89 (5 lobby), 6ba86e2 (6 topbar), 9aff572 (7 stage), 1596545 (8 sidebar), 28bdf6a (9 danger token), 63b3221 (10 mobile sheet), 8c34cb7 (11 hover/focus/reduced-motion), 59aa3b1 (12 final build + deferred verification), **fdde864 (fix: synchronous inline FOUC head script — final-review defect)**.
- Step 8 (1596545): sidebar rebuilt — roster `<ul role="list">` chips (45% mix / full-alpha border / 10% bg / raw dot+20% ring); chat `<ol aria-live="polite">` + `CHAT <cnt>` header; scroll anchor OUTSIDE the `<ol>`; `.mine` hardcoded #dbe7fb/#1a2c42; author `<b>` carries `--c` var; composer `aria-label="Message"`. Judgment calls (PLAN silent): cnt = log entry count; non-own bubbles = `--color-raise`.
- Step 10 (63b3221): bottom sheet in room page's 900px media query — fixed 62dvh, 48px peek via translateY(calc(100% - 48px)), `[data-open="true"]` → 0, grabber button (aria-expanded/controls) + sheetOpen state, sticky composer, ≥44px targets, safe-area padding, `min-height:0` override so 62dvh isn't clamped.
- Step 11 (8c34cb7): global focus-visible ring + reduced-motion blanket reset in globals.css; grabber hover + fatal-branch "Back to home" styling added; smooth-scroll gated via matchMedia. NOTE: ring uses `var(--color-accent)` (PLAN's `var(--accent)` was shorthand — `--accent` is undefined in this repo).
- Step 12 (59aa3b1): build clean; dev-server check — zero 404s (4 woff2 fonts + all chunks + layout.css), FOUC script in head, `/` + `/DEMO` 200. Light/mobile verification DEFERRED to real browser on :3001.
- FINAL REVIEW subagent: 9/10 invariants PASS. One MEDIUM defect found + FIXED (fdde864): FOUC script was `next/script beforeInteractive` (async `__next_s` queue, not guaranteed pre-paint) → replaced with raw synchronous `<script id="theme-init" dangerouslySetInnerHTML>` in `<head>`; prerendered HTML now contains the real inline script (verified). Ambiguity noted, NOT changed: playbtn focus ring is accent 60% (PLAN step 7 silent on %; step 11 preserves page-level rules).
- Final sanity (real dev server, sandbox Chromium, dark desktop 1280×900, `--virtual-time-budget=15000` for room join): lobby DOM matches locked design (wordmark `<b>me&you</b><i>tube</i>` + caret, tagline, `◐ AUTO` toggle, `› You are: … ready`); live room DOM (created via socket.io-client websocket-only transport — server is `transports:["websocket"]`, polling gets "Transport unknown") shows strip + `MEM 3 · SYNC LOCK · T+1:23` + 28 tick bars `--h` 4–12px + `role="list"` + `aria-live` + grabber/data-open + playbtn/glow/livedot. Shots: `../.chrome-tmp/shots/final-dark-{lobby,room,room-live}.png`.

## Known caveats (honest, recorded — do not flatten light or mobile)
- LIGHT-mode screenshots render DARK: this sandbox's Chromium ignores --force-prefers-color-scheme=light and reports system as dark. Light shots in .chrome-tmp/shots are NOT trustworthy. Light mode is UNVERIFIED in-image.
- MOBILE (390px) screenshots are NOT trustworthy either: this Chromium's CSS viewport cannot go below ~500px CSS (user confirmed "browser can't go below 500px wide"). The 390x844 PNGs are rendered at >=500px CSS then cropped; right-edge text clipping in light/mobile shots is an artifact, NOT a layout bug. Mobile layout will be verified in a real browser at real device size (user's localhost dev server, :3001) — NOT via in-sandbox screenshots.
- Light mode and mobile/responsive are DEFERRED to the real dev server (:3001) as the FINAL check.
- web_search is DOWN (HTTP 402 — user-side plugin config). Fallbacks used for research. Google Fonts unreachable from headless Chromium in sandbox — mockups/fonts are local woff2 files.

## USER FEEDBACK (2026-12-19, first live look) → PLAN Step 13
User reviewed the redesign in a real browser and asked for 4 fixes (recorded with exact values in PLAN-ui.md Step 13):
1. Reduce the Create-room CTA glow (`--cta-shadow`/`--cta-shadow-lg` alphas cut ~in half, blur reduced; token used only by the SourcePicker CTA).
2. No space between "me&you" and "tube" — root cause: `.logo` inline-flex `gap:8px` applies between ALL children; fix = drop gap, `margin-left:8px` on the caret only.
3. "Mono font didn't load" — DIAGNOSED, not an app bug: CDP proof on live :3001 shows Cousine loaded + applied (computed family `cousine`, faces `loaded`, glyph pixel-hashes ≠ fallbacks); the earlier lobby screenshot was captured mid `font-display:swap`. Side effect of the same investigation: REAL bug found — `body` used a literal `'Atkinson Hyperlegible',system-ui,…` stack while next/font generates family `atkinson`, so `var(--font-body)` was referenced nowhere and Atkinson never loaded. Step 13 fixes the body rule to `var(--font-body),…`.
4. Caret dot beside the wordmark: teal → red "between red and raspberry" → chosen **crimson `#DC143C`** (background + glow; livedot stays green; hex user-vetoable).
Gotcha learned: running `npm run build` while `npm run dev` is live corrupts the dev server's static-asset serving (fonts/JS 404 until restart). Step 13 restarts the dev server clean before verifying. Also: headless screenshots with `--virtual-time-budget` can capture mid font-swap — capture only after `document.fonts.ready` (CDP).
**STATUS: ALL 4 FIXES DONE — commit `84277d0`** (`step 13: user feedback fixes`): cta-shadow `0 6px 20px` 20%/24% + lg `0 10px 30px` 34%/42% (all 3 blocks); `.logo` gap removed + caret `margin-left:8px`; body font → `var(--font-body),…` (CDP: atkinson now `loaded` — was NEVER loading before); caret dot `#DC143C` bg+glow. Build clean; dev server restarted clean and LEFT RUNNING on :3001; swap-safe screenshot at `../.chrome-tmp/shots/step13-lobby-dark.png`.

## USER FEEDBACK ROUND 2 (2026-12-19, second live look) → PLAN Step 14
Four items (exact values recorded in PLAN-ui.md Step 14):
1. Join-field caret bar looks ~1px off-center vertically (more space above). Diagnosed with CDP + pixel measurement at dpr 1 AND 2 on live :3001: the caret box IS geometrically centered (12.00/12.00 CSS px); `translateZ(0)` layer-snap tested — no effect (rejected). Real asymmetries: optical (caret ink center 1.5px BELOW the uppercase text's optical center — unused descent space in the line box) + edge rasterization at the fractional field position (bottom edge inks a ~94% row, top edge a ~6% row → reads as ~1px extra space above). Fix: 1px upward nudge (`position:relative;top:-1px`), NOT a negative margin (flex re-centering would halve it).
2. One text line of space between "› You are:" and the "› YOUTUBE LINK OR VIDEO ID" label → `.you{margin:0 0 13px}` (24px total with the 11px grid gap ≈ one body line).
3. Corner brackets green → white (`#FFFFFF`) on lobby card + topbar + stage (2 rules, one per page file). Caveat flagged for the user: white brackets are invisible on the light-mode #FFFFFF surface — theme-aware neutral offered as a follow-up option.
4. Wordmark off mono → `var(--font-body)` (Atkinson Hyperlegible 700/400, size/spacing/crimson caret unchanged). Room-page h1s already body font — untouched.
**STATUS: ALL 4 FIXES DONE — commit `496383b`** (`step 14: user feedback fixes (round 2)`, exactly 2 files: `app/page.jsx` + `app/[code]/page.jsx` brackets rule). Build PASS ("✓ Compiled successfully in 736ms"); all acceptance greps verified; dev server killed before build, restarted clean and LEFT RUNNING on :3001. Live CDP verification (dark, dpr 2): caret computed `position:relative;top:-1px` + A/B pixel proof (ink rows 92→88 dev px at 4× = exactly 1 CSS px up, ink height = caret's 22px); `.you` computed margin-bottom 13px (24px total with the 11px grid gap); brackets computed `rgb(255,255,255)` + pure-white pixel clusters at both lobby-card corners; `.logo` computed family `atkinson`. Shots: `../.chrome-tmp/shots/s14-verify-{full,caret,you}.png`, `s14-ab-{fix,prefix}.png`. OPEN CAVEAT awaiting user decision: white brackets are invisible on the light-mode #FFFFFF surface — theme-aware neutral (e.g. a dark-ink or accent-tinted bracket per theme) offered as a follow-up option.

## REMAINING (user-side only)
- Light-mode + mobile verification in a REAL browser on the dev server (`npm run dev`, :3001) — the one deferred item; sandbox cannot do it (ignores --force-prefers-color-scheme; ≥500px CSS floor). Checklist: light palette renders (#F5F6F4 bg / teal #0F766E), ThemeToggle cycles AUTO→LIGHT→DARK with no flash, mobile ≤900px bottom sheet (48px peek → tap grabber → 62dvh), 44px targets, sticky composer.
- Optional: merge feat/ui when satisfied (branch discipline: never mixed with feat/plex-cc / feat/room-page).

## Key decisions & gotchas
- Direction: v5 refined pick = A "restrained" — LOCKED. Do NOT "improve" the palette or effects beyond this without approval.
- Contrast recipe LOCKED + verified: user-colored text = 45% toward `var(--color-text)` (5.78/5.02/5.76/4.74 both themes). Mockup's 60% and audit's 65% are BOTH rejected. Chip borders keep `1px solid var(--c)` full-alpha. Own chat bubble = hardcoded #1a2c42 dark / #dbe7fb light (not a mix).
- Fonts: `next/font/local` only (local woff2 in ui-research/mockups/fonts/ → meandyoutube/app/fonts/). Never next/font/google.
- web_search is DOWN (HTTP 402 — user-side). Chromium headless works only with: `--user-data-dir=<workspace>/.chrome-tmp --no-sandbox --disable-gpu --use-mock-keychain=true --headless=new`; dark forced via `#dark` hash; `--virtual-time-budget=4000` for rise-animation captures. --force-prefers-color-scheme is IGNORED by this build.
- Repo constraints: no accounts, single source input; Page-facing text must never mention Plex. PLAN.md (plex streaming plan) NEVER touched; feat/ui only; one commit per step (execution complete — see EXECUTION COMPLETE).

## Open BLOCKED items
- None (web_search down remains a config issue). Light/mobile verification requires a real browser/viewport — sandbox cannot do it.

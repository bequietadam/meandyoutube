# HANDOFF-ui — meandyoutube UI redesign

Anonymous watch-party app (Next.js 15 App Router + custom server.js, port 3001).
Dir: meandyoutube/. Branch: **feat/ui** (created from release/plex, tree clean).
Scope: full pass — design + contrast P0 fix + fonts + hover/active/ARIA + light/dark theme system + mobile bottom sheet. Scope set by user, 2026-12-18.

> **⏩ CURRENT STATE (2026-12-21):** UI redesign is COMPLETE + LOCKED (steps 1–17 done — see below; nothing more to do there). Step 18 (bug fix, room-closed screen: full-height shell + roomCss on fatal/join branches) is DONE + committed `4c16168` — see "BUG FIX ROUND" section. The **palette generator** side task is **DONE + USER-APPROVED (2026-12-21)**: v2 composition = 11 colors (2 true-value accents + triad + analogous ±36°, light=VIVID / dark=MUTED), Adobe artistic↔scientific mapping replicated, 5/5 ground-truth self-checks PASS, `accent-harmonies.html` + `.png` verified current (PNG re-captured 2026-12-21 at exact content height). Full state, verified findings, ground truth, and next steps live in **"ACTIVE SIDE TASK — palette generator"** at the END of this file. (Palette work is under `ui-research/`, OUTSIDE the meandyoutube repo; user-directed exploration of `lib/identity.js` palette candidates — nothing is wired in.) Post-lock user request (2026-12-20, committed `42c585b`): the 5-bar sig cluster was REMOVED from the room topbar strip (markup + `.sig` CSS in `app/[code]/page.jsx`); ThemeToggle keeps its right-edge position via `margin-left:auto` on `.theme-toggle`. The "5-bar sig cluster" motif in the locked spec below is superseded by this removal. Post-lock user request #2 (2026-12-20, committed `1357bc3`): the strip's `SYNC LOCK` is now dynamic — `SYNC LOCK` / `SYNC DRIFT` (player corrected >2s drift, 3s settle window) / `SYNC OFF` (socket disconnected), via an additive `onDrift` prop on both players + socket-event listeners in `app/[code]/page.jsx` (lib/ untouched); `MEM 3` and `T+1:23` remain static decorative data.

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
**STATUS: ALL 4 FIXES DONE — commit `496383b`** (`step 14: user feedback fixes (round 2)`, exactly 2 files: `app/page.jsx` + `app/[code]/page.jsx` brackets rule). Build PASS ("✓ Compiled successfully in 736ms"); all acceptance greps verified; dev server killed before build, restarted clean and LEFT RUNNING on :3001. Live CDP verification (dark, dpr 2): caret computed `position:relative;top:-1px` + A/B pixel proof (ink rows 92→88 dev px at 4× = exactly 1 CSS px up, ink height = caret's 22px); `.you` computed margin-bottom 13px (24px total with the 11px grid gap); brackets computed `rgb(255,255,255)` + pure-white pixel clusters at both lobby-card corners; `.logo` computed family `atkinson`. Shots: `../.chrome-tmp/shots/s14-verify-{full,caret,you}.png`, `s14-ab-{fix,prefix}.png`. Caveat (white brackets invisible on light #FFFFFF) raised at the checkpoint → **RESOLVED by user decision 2026-12-19: "accent tinted in light mode, white in dark mode" → PLAN Step 15, commit `198285d`**: base rule = locked v5 `color-mix(in srgb,var(--color-accent) 66%,transparent)`, white via `[data-theme="dark"]` + system-dark media-query overrides (mirrors the globals.css theme contract). CDP-verified both themes: dark/AUTO → `rgb(255,255,255)`; explicit light → `#0F766E @ 66%`; bracket ink pixel count identical (832) in both themes. Shots: `../.chrome-tmp/shots/s15-{dark,light}-topleft.png`.

## USER FEEDBACK ROUND 3 (2026-12-20, theme-switch feel) → step 16
User reviewed the live theme switch on :3001: *"the theme transition, can you delay the shadow transition from half the duration time, and make it everything slightly slower, it's a little aggressive visually"*. (Interpretation: "from" = "by" — shadow delay = duration/2.)
**STATUS: DONE — commit `2646c95`** (`step 16: theme transition — slower fade (.15s→.25s), shadow trails by half (.125s delay)`), exactly 3 files: `app/globals.css` (body fade `.15s`→`.25s`), `app/page.jsx` + `app/[code]/page.jsx` (`.card`: bg/border fade `.25s` + `box-shadow .25s linear .125s` — the shadow trails by exactly half the duration; room `.stage`: border + delayed shadow; brackets `.25s` border-color fade on both pages so the accent→white switch stops snapping mid-fade). Before: only the body faded — card surface/border/shadow all snapped. Hover/press transitions deliberately UNCHANGED (`.14s`, shared with hover feel — slowing them dulls controls; the CTA glow's theme change keeps its pre-existing `.14s`). Build PASS; dev server killed before build, restarted clean and LEFT RUNNING on :3001. Verified: served `/` HTML contains the new `.card`/brackets transitions; `[code]` chunk contains the stage transition; `layout.css` contains the `.25s` body fade; `/DEMO` → 200 (fatal-branch baseline unchanged). User to eyeball the toggle on :3001.

## USER FEEDBACK ROUND 4 (2026-12-20, light accent) → step 17 — RESOLVED
User: *"can you try a version with the same teal from the dark version, in the light version?"* → EXPERIMENT commit `7c0073d` (light accent `#0F766E` → `#2DD4BF`, ink → `#0B0F11`). User then: *"revert this, and just make the light color this one: rgb(1, 100, 108)"* → **FINAL commit `96c9073`**: light `:root` `--color-accent: #01646C` (= rgb(1,100,108)), `--color-accent-ink` back to locked `#FFFFFF` (white on #01646C ≈ 6.9:1; accent-as-text on light bg ≈ 6.4:1 — BETTER than the old #0F766E ~5:1). Dark theme + system fallback untouched (#2DD4BF/#0B0F11). The #0F766E locked value is REPLACED by user decision (this supersedes the "do not improve the palette" lock for the light accent only). HMR-verified on :3001; build not re-run (token-only change, dev server left running).

## BUG FIX ROUND — room-closed screen (2026-12-20) → step 18 — DONE
User report: (1) "if the room closed while we were away, the screen (html body and main elements) isn't full height"; (2) "the button on that page isn't styled". One root cause for (2): `roomCss` was mounted ONLY in the normal-room branch — the fatal + joining branches returned early WITHOUT the `<style>`, so `.lobby .primary`/`.card`/`.error` never applied there (and `roomCss` never defined `.lobby` at all — the card recipe lived only in the lobby page's lobbyCss, which the room route never receives). (1): `.shell` had no height rule (`html,body{height:auto}`).
**COMMIT `4c16168`** (`step 18: room-closed screen fixes — full-height shell + roomCss mounted on fatal/join branches`), exactly 1 file `app/[code]/page.jsx` (+14/−2): `const roomStyle = <style>{roomCss}</style>` hoisted + mounted in ALL THREE branches; locked `.lobby` card recipe added to roomCss; `.shell` gets `min-height:100vh;min-height:100dvh` (vh fallback first).
Verification (subagent, CDP only, no image viewing): build clean after dev-server restart; fatal screen on live :3001 (/ZZZZ99 → "No room called"): 14/14 checks — style mounted, button 48px/8px/1px solid/cousine, card 560px + surface bg + shadow, main minHeight 900px + html/body scrollHeight ≥ 900 @1280×900, error color = dark danger rgb(242,184,176). Regression: live room created via socket.io-client (websocket-only), /swift-heron-40 → topbar styled, 3/3. Joining branch not exercised live (transient; shares the identical mount). Notes: Chrome 159 ignores /json/new?url= (use Page.navigate); headless=new clamps --window-size to the 800×600 screen (use Emulation.setDeviceMetricsOverride for height assertions).
Caveats: lobby page (/) `.shell` still has no min-height — NOT reported, NOT touched (one-line follow-up if wanted). Fatal-branch h1 wordmark still lacks the `.logo` class (pre-existing markup, out of scope). Dev server LEFT RUNNING on :3001 (main-session background job bash-f4f8aa2a467f458c — the subagent's own job died with its crashed session).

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

---

## ACTIVE SIDE TASK — palette generator → match Adobe Color wheel (2026-12-20 v2 DONE — USER-APPROVED 2026-12-21)

**Not part of the locked UI.** User-directed exploration under `ui-research/` (OUTSIDE the meandyoutube repo). Goal: make the harmony modes of `ui-research/palettes/generate.mjs` resemble https://color.adobe.com/create/color-wheel. Continues the pending "Adobe split-complementary" request. Output = identity-palette candidates for `lib/identity.js`'s 10 Tailwind-500 hues — **nothing is wired in yet**. Base colors: light accent `#01646C` (user pick 2026-12-20, supersedes locked `#0F766E` for the generator); dark `#2DD4BF` (reference only). Current output: `ui-research/palettes/accent-harmonies.html` (+`.png`).

### What was done this session
- Located Adobe's harmony math. The landing HTML is static marketing; the interactive wheel is a hydrated app. Rendered the page in headless Chromium and enumerated `performance.getEntriesByType('resource')` to find the **unminified ES modules**:
  - `HarmonyEngineExpress.js` → region-based harmony engine (fork of libs HarmonyEngine) → `/tmp/harmony-engine.js` (79,725 B).
  - `colorwheel.js` → artistic↔scientific hue remap → `/tmp/colorwheel.js`.
  - Deps: `ColorConversions.js` (`hsvToAllSpacesDenormalized`, `valuesToAllSpaces`), `util.js` (`isUndefinedOrNull`).
  - Source URLs (Adobe-proprietary, "ADOBE CONFIDENTIAL" headers — do NOT commit the source): `color.adobe.com/express/code/scripts/color-shared/utils/harmony/HarmonyEngineExpress.js`, `/express/code/libs/color-components/utils/harmony/{colorwheel,ColorConversions}.js`, `/express/code/libs/color-components/utils/util.js`.
- **Built a standalone Node harness that runs Adobe's real engine** (default export `HarmonyAdapter`): `/tmp/ae/` = `he.mjs` (harmony-engine with the 3 `import` paths rewritten to local deps) + `dep_util.js` + `colorwheel.js` + `dep_ColorConversions.js` + `run.mjs` + `package.json` `{"type":"module"}`. Engine is pure computation (no browser globals). `/tmp` is EPHEMERAL — recreate from the URLs above if needed.
- Ran the engine for all 9 rules, base `#01646C` (hsv 184.5/99.1/42.4), count=5. **Full ground-truth output saved to `ui-research/palettes/adobe-ground-truth.txt`** (durable).

### Verified harmony region angles (artistic wheel space, offset from base)
From `Rule.*.addDependentRegions` in HarmonyEngineExpress.js:
| rule | hue offsets (°) | notes |
|---|---|---|
| ANALOGOUS | 0, ±18, ±36 | radius starts 0 per angle; region order −18, +18, −36, +36, 0 |
| COMPLEMENTARY | 0, 180 | |
| TRIAD | 0, +120, −120 | |
| SQUARE | 0, +90, 180, −90 | |
| COMPOUND | 0, 180, −30, −150 | base + complement + ±30 of each |
| SPLIT_COMPLEMENTARY | 0, **162, 198** | = complement **∓18** — NOT ±30 |
| DOUBLE_SPLIT_COMPLEMENTARY | 30, 150, −150, −30 | fixed regions |
| MONOCHROMATIC | 0 | radius/value spread |
| SHADES | 0 | height/value spread; delta=0.80/len, height cap 0.9, floor 0.1 unless showTints |

- `MIN_SWATCHES_FOR_EACH_HARMONY`: ANALOGOUS 3, COMPLEMENTARY 2, TRIAD 3, SQUARE 4, MONOCHROMATIC 2, SPLIT_COMPL 3, DOUBLE_SPLIT 4, COMPOUND 4, SHADES 2, CUSTOM 2. `MAX_NUMBER_OF_SWATCHES = 10`.
- Saturation/value: region `radius`(0–1)→saturation %, `height`(0–1)→value %. Per-rule radius math, e.g. `zeroRadius=−1/(n+1)`, angle radii start 0 and step `−1/n`.

### CRITICAL — artistic ↔ scientific hue mapping
Adobe computes harmony offsets in **"artistic" wheel space**, then maps to scientific HSV:
1. base artistic angle = `scientificToArtisticSmooth(base_hsv.h)`
2. each region angle is an **offset added to the base artistic angle**
3. output scientific hue = `artisticToScientificSmooth(derived.artistic_angle)`
- `artisticToScientificSmooth` piecewise-linear: [0,60]→[0,35], [60,122]→[35,60], [122,165]→[60,120], [165,218]→[120,180], [218,275]→[180,240], [275,330]→[240,300], [330,360]→[300,360]. Inverse in `scientificToArtisticSmooth`.
- **CONSEQUENCE: output hue offsets ≠ literal region angles; they depend on the base hue.** E.g. base 184.5° → Adobe "complementary" outputs ≈ **24.7°** (NOT 4.5°); analogous outputs ≈ base −20.5/+18.5/−40.5/+37.5. Any "resemble Adobe" rework must either replicate this mapping or accept approximate offsets.

### Current generate.mjs vs Adobe (the gap)
- Current (HSL-based): triad `{H, H+120, H+240}`; per triad parent T → split `{T+150, T+180, T+210}` and analogous `{T−45, T+45}`; 3 presets (DEEP/VIVID/MUTED) = same 18 hues, different S/L.
- Adobe: split-complementary = complement **∓18** (not ±30); analogous = **±18/±36** (not ±45); works in **HSV** + artistic mapping; per-rule swatch sets (not a combined 18-color layout).
- **Design decision needed:** (a) replicate the artistic↔scientific mapping in generate.mjs for exact fidelity, vs (b) use region angles as approximate HSL offsets (simpler). Also decide whether to keep the 18-color triad-parent layout or switch to Adobe's per-rule sets.

### User decisions (2026-12-20, turn 1)
- **Exact fidelity**: replicate the artistic↔scientific mapping (not approximate HSL offsets).
- **Keep the 18-color triad-parent layout** (not Adobe per-rule sets).
- **HSV internally, HSL output**: hues via Adobe's HSV/artistic math; S/L treatments stay HSL (DEEP/VIVID/MUTED unchanged).

### REWORK DONE (2026-12-20) — what changed in `generate.mjs`
- Added `artisticToScientific`/`scientificToArtistic` piecewise-linear remap (ART2SCI breakpoint table from colorwheel.js).
- Harmony now: base artistic angle = `scientificToArtistic(184.5)` ≈ 222.3°; triad = artistic {0, −120, +120} (order matches ground truth); per triad parent T: split = artistic {+162, +180, +198} (complement ∓18, center kept for 3-per-parent), analogous = artistic {−36, +36} (Adobe's widest analogous step; was ±45). Each offset added in artistic space, mapped back to scientific.
- **Ground-truth self-check baked into the script** (runs every generation, exits 1 on FAIL): 7 expected hues from `adobe-ground-truth.txt` compared as `floor(computed) == printed integer` (the ground truth prints truncated degrees). Result: **7/7 PASS** — triad 52.04/324.52, complementary 24.65, split 14.15/35.11, analogous(±36) 144.07/222.38.
- HTML updated: formula box (artistic offsets + remap), row labels (∓18° split, ±36° analogous), notes (remap explanation, changes vs previous sheet, ground-truth cross-reference); swatch angles now 1-decimal.
- `accent-harmonies.html` regenerated; `accent-harmonies.png` re-captured via headless Chromium at 1240×1750 (content height measured 1725px — no clipping). Stale `.chrome-tmp/SingletonLock` removed to make the capture run.
- New palette output (DEEP preset example): triad `#01646c #6c5e01 #6c0140` (teal / olive / magenta — note the triad parents MOVED vs the old sheet: 52.0°/324.5° instead of 64.5°/304.5°, because the artistic remap is non-uniform).

### v2 (2026-12-20, user-directed, done via subagent) — USER-APPROVED 2026-12-21
- User: remove split-complementaries; palette = **2 accents + triad + analogous contrasts**; **VIVID for light theme, MUTED for dark theme**.
- New composition (11 colors, single hue family from base #01646C): ACCENTS row = #01646C + #2DD4BF at TRUE values (no treatment, both views); TRIAD ×3 = artistic {0,−120,+120} → 184.5/52.0/324.5°; ANALOGOUS = per triad parent artistic ±36 → 6 hues grouped "of X°". Split-complementaries fully removed (code, EXPECTED, HTML).
- Two theme views replace the 3 presets: **Light theme — VIVID** (S85/L52): triad #1ddded #edd11d #ed1d98, analogous #1ded70 #1d5aed #ed9f1d #9eed1d #931ded #ed421d. **Dark theme — MUTED** (S50/L48): triad #3daeb8 #b8a73d #b83d86, analogous #3db86e #3d61b8 #b88a3d #89b83d #833db8 #b8533d.
- Self-check kept (triad/analog/complementary sanity), exit 0, all PASS — independently re-run in main session.
- `accent-harmonies.html` regenerated; PNG re-captured 1240×1247 (content 1222px). CSS: preset classes → `.theme`, refs column dropped (accents now a row), accent left-border on theme h2.

### Final verification + approval (2026-12-21) — checkpoint PASSED
- Fresh-session verification: `generate.mjs` re-run on disk — **5/5 ground-truth self-checks PASS** (v2 check set — the split-complementary check went with the removed mode), exit 0.
- `accent-harmonies.html` confirmed **byte-identical** to the generator output (deterministic; nothing stale on disk).
- `accent-harmonies.png` **re-captured** from the current HTML via headless CDP (the old PNG predated the last HTML write by 1 min): exactly **1240×1222 @ dpr 1** = measured content height (the old 1247px capture carried 25px of extra background). Chromium exited, port 9445 free, SingletonLock cleaned.
- **USER APPROVED the checkpoint (2026-12-21):** palette v2 stands as-is. No optional follow-ups chosen — per-rule Adobe sections, ±18° analogous variant, HSV S/V treatments (Adobe radius/height math), and re-deriving dark hues from #2DD4BF are all declined/deferred (available later if wanted).
- Repo note: `meandyoutube/` is checked out on `feat/robust` (cut from feat/ui @ e64879a — see HANDOFF.md); feat/ui is intact. The palette work lives OUTSIDE the repo (`ui-research/`) and commits nothing there; this handoff note is the repo-side record.

### Remaining
1. ~~User reviews `ui-research/palettes/accent-harmonies.html` (+`.png`) — the checkpoint.~~ **DONE — approved 2026-12-21** (see "Final verification + approval" above).
2. Optional follow-ups — **not chosen at approval (2026-12-21)**, still available if wanted later: per-rule Adobe-style sections; analogous ±18° variant; HSV S/V treatments per Adobe's per-rule radius/height math; dark-theme hues re-derived from the dark accent #2DD4BF instead of the light accent (currently one family from #01646C, accents true-value in both views).
3. Cleanup done: pid 61953 gone, no `.adobe-probe/`, port 9444 free. `/tmp/ae` harness remains ephemeral (Adobe-proprietary; findings + ground truth are the durable artifacts).

### Gotchas (this task)
- `web_search` DOWN (HTTP 402, user-side). Use `web_fetch`/`curl` + headless Chromium CDP for web content.
- Adobe landing HTML is static; the wheel is a hydrated app — must render headlessly to discover the JS bundles.
- Harness files are Adobe-proprietary; the durable artifact is the findings + `adobe-ground-truth.txt`, not the source.

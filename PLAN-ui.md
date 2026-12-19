# PLAN: meandyoutube UI redesign (v5 "restrained")

> Model budget: ~12 steps. Each step touches at most 1–2 files and 1 logical unit
> (one component, one file, one component set).
> Context rule: each step may read **only** the files listed under "Reads".
> No images are ever opened or inspected at implementation time — every visual
> value is encoded concretely below (hex, px, opacity, font-size). Visual
> verification (real browser, :3001) is allowed at the VERY END only.

Status legend: `TODO` / `IN_PROGRESS` / `DONE` / `BLOCKED`

## Assumptions

1. Mockup `ui-research/mockups/v5-refined-a.html` is the visual source of truth, EXCEPT where the locked direction overrides it: user-colored text = **45%** mix toward `var(--color-text)` (mockup uses 60% — do NOT use); chip borders stay `1px solid var(--c)` full-alpha (mockup mixes 45% toward line — do NOT use); own chat bubble = hardcoded dark `#1a2c42` / light `#dbe7fb` (mockup uses accent-tint mix — do NOT use); the audit's 65% contrast proposal is rejected (FAILED) — 45% mix is the verified recipe.
2. Fonts are copied (not re-hosted): `ui-research/mockups/fonts/` → `meandyoutube/app/fonts/`; Cousine 400/700 (mono — wordmark, room code, status strip, buttons, inputs, any data) + Atkinson Hyperlegible 400/700 (body) via `next/font/local`. Google Fonts is unreachable — never use `next/font/google`.
3. Light mode and mobile viewport are NOT verifiable in this sandbox (Chromium ignores `--force-prefers-color-scheme` and won't go below ~500px CSS — 390px shots are untrustworthy). Code-level CSS review only; deferred to the real dev server (:3001) as the final check.
4. No tests exist; acceptance = build + grep + code-review checks. Scope is UI-only: never touch plex streaming code, room client, socket wiring, or `PLAN.md` (plex streaming plan — complete and untouchable). Branch: `feat/ui` only; nothing is committed in this planning session.
5. Theme system: light = default (`:root`, no attr); dark = `[data-theme="dark"]`; system fallback = `@media prefers-color-scheme: dark { :root:not([data-theme]) { ... } }`; zero-JS FOUC via synchronous inline head script in `app/layout.jsx` (reads `localStorage meandyoutube-theme` ∈ {light,dark}, sets `data-theme`; absent = system, attr left unset); ThemeToggle cycles system → light → dark → system.

## Step 1 — Token system + base styles
- **Goal:** Define the full v5 token system (light/dark/system) in `app/globals.css` and lay down base styles (body vignette, selection, font smoothing, reset).
- **Reads:** `meandyoutube/app/globals.css`, `ui-research/mockups/v5-refined-a.html` (visual values only)
- **Writes:** `meandyoutube/app/globals.css`
- **Acceptance:** `grep -E '\-\-color-bg' app/globals.css` matches in `:root`, `[data-theme="dark"]`, and the `prefers-color-scheme` fallback block; light + dark + system triplets all present (bg/surface/raise/text/muted/line/accent/accent-ink/ok + derived card-shadow/cta-shadow/cta-shadow-lg/scan/vignette); `npm run build` passes.
- **Status:** DONE
- **Summary:** globals.css replaced with the locked v5 token system (`--color-*` palette + card-shadow/cta-shadow/cta-shadow-lg/scan/vignette) in all three theme blocks, plus base reset/vignette/selection/smoothing. Commit 8019da0; build passes; no font tokens or component styles added (deferred to steps 2+).

## Step 2 — Fonts via next/font/local
- **Goal:** Wire Cousine 400/700 and Atkinson Hyperlegible 400/700 from local woff2 files so the phantom @font-face is actually loaded.
- **Reads:** `meandyoutube/app/layout.jsx`, `ui-research/mockups/fonts/` (list 4 locked files)
- **Writes:** `meandyoutube/app/fonts/` (new, 4 woff2) + `meandyoutube/app/layout.jsx` (font wiring only)
- **Acceptance:** `app/fonts/` contains exactly `cousine-400.woff2`, `cousine-700.woff2`, `atkinson-hyperlegible-400.woff2`, `atkinson-hyperlegible-700.woff2`; `layout.jsx` imports `next/font/local` with `weight: "400"`/`"700"` per file and exposes CSS vars (e.g. `--font-mono`, `--font-body`); `grep -r "next/font/google"` returns nothing; `npm run build` passes.
- **Status:** DONE
- **Summary:** Copied the 4 locked woff2 files verbatim to `app/fonts/` and wired them via `next/font/local` (default import — named `{ localFont }` fails this build) with `display: "swap"`; `--font-mono` (Cousine 400/700) + `--font-body` (Atkinson 400/700) classes applied on `<html>`. Commit 5f8fcdd; build passes; no `next/font/google`; globals.css/pages untouched.

## Step 3 — FOUC guard + viewport export
- **Goal:** Make first paint theme-correct with zero JS flash and ship correct viewport metadata.
- **Reads:** `meandyoutube/app/layout.jsx`
- **Writes:** `meandyoutube/app/layout.jsx` (inline head script + viewport export + `suppressHydrationWarning` on `<html>`)
- **Acceptance:** Synchronous inline `<script>` in `<head>` sets `data-theme` from `localStorage meandyoutube-theme` (∈ {light,dark}, absent = system → leave attr unset); `<html suppressHydrationWarning>`; `export const viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#F5F6F4" }, { media: "(prefers-color-scheme: dark)", color: "#0B0F11" }], viewportFit: "cover", interactiveWidget: "resizes-content", colorScheme: "light dark" }`; `npm run build` passes.
- **Status:** DONE
- **Summary:** Inline IIFE reads `localStorage meandyoutube-theme` (dark/light → set `data-theme`; else unset), try/catch-wrapped, shipped via `next/script` `beforeInteractive` in `<head>`; `suppressHydrationWarning` on `<html>` + exact locked `viewport` export. Commit 1531aec; build passes; head placement verified in prerendered `index.html`.

## Step 4 — ThemeToggle component + mounts
- **Goal:** Add a zero-FOUC-safe theme switcher and mount it in the lobby and the room topbar.
- **Reads:** `meandyoutube/app/page.jsx`, `meandyoutube/app/[code]/page.jsx`
- **Writes:** `meandyoutube/components/ThemeToggle.jsx` (new) + `meandyoutube/app/page.jsx` + `meandyoutube/app/[code]/page.jsx` (mount only)
- **Acceptance:** Component cycles system → light → dark → system; `useState(null)` mount guard (never renders until hydrated); sets `data-theme` on `<html>`, updates `meta[name="theme-color"]`, writes `localStorage meandyoutube-theme` (absent = system); `aria-label` + `aria-pressed` on the button; visible label shows current/next (e.g. `◐ DARK` / `◐ LIGHT` / `◐ AUTO`); `npm run build` passes.
- **Status:** DONE
- **Summary:** New `components/ThemeToggle.jsx` ("use client"): `useState(null)` mount guard (never renders until hydrated), cycles auto→light→dark→auto, sets/removes `data-theme`, writes/removes `localStorage meandyoutube-theme`, updates `meta[name="theme-color"]` (explicit = content + media removed; auto = restores the layout.jsx media pair); `aria-label`/`aria-pressed` + `◐ <MODE>` label, class `theme-toggle`, no other styling. Mounted in lobby (after wordmark) and as first child of room `.topbar`. Commit 355c443; build passes.

## Step 5 — Lobby redesign
- **Goal:** Rebuild the lobby with the restrained v5 look: card + corner brackets, stacked grid, wordmark, identity line, SourcePicker flow, hairline divider, join row, error text.
- **Reads:** `meandyoutube/app/page.jsx`, `meandyoutube/components/SourcePicker.jsx`
- **Writes:** `meandyoutube/app/page.jsx` (+ `meandyoutube/components/SourcePicker.jsx` if needed)
- **Acceptance:** `.lobby.card` 560px stacked grid (1 col <900px); wordmark `<b>me&you</b><i>tube</i>` Cousine 700/400, 1.7rem, letter-spacing -.02em, teal caret dot 9px (2.4s fade pulse) after it; tagline "WATCH TOGETHER · IN SYNC" mono .68rem letter-spacing .34em muted uppercase; lede muted 1.06rem; identity line `› You are: <b class="name">amber fox</b> ● ready` mono .88rem (accent caret `›`; name = `color-mix(in srgb, var(--user-color) 45%, var(--color-text))`; livedot before "ready"); SourcePicker label "› YOUTUBE LINK OR VIDEO ID" mono .72rem uppercase .1em with `::before` `›`; teal input (mono .9rem, radius 8px, min-height 48px); primary CTA mono 700 1.02rem letter-spacing .03em (accent bg, accent-ink text, radius 7px, padding 16px, marked cta-shadow, hover translateY(-1px) + lg shadow + 88% accent tint, focus-visible ring); hairline "or join one" divider mono .7rem uppercase muted; join row: caret-blink input (mono 600, 1.05rem, letter-spacing .12em, uppercase, tabular-nums) + Join button (mono 700 .9rem, border line, min-height 48px, hover tint + translateY(-1px)); error text `var(--color-danger)`; every interactive control has hover/active/focus-visible (translateY(-1px) + tint, ring 0 0 0 3px accent 35%); `npm run build` passes.
- **Status:** DONE
- **Summary:** Lobby rebuilt in `app/page.jsx` (inline `<style>`: 560px stacked grid, card+brackets, wordmark+caret dot, tagline, lede, 45%-mix identity line + livedot, hairline divider, caret-blink join row, `var(--color-danger)` error) + SourcePicker label/input/CTA restyled in-component; all logic/props intact. Build passes.

## Step 6 — Room topbar + status strip
- **Goal:** Build the topbar with the C-motif status strip and the three action buttons.
- **Reads:** `meandyoutube/app/[code]/page.jsx`
- **Writes:** `meandyoutube/app/[code]/page.jsx` (topbar section only)
- **Acceptance:** `.topbar` corner brackets (topbar-level, NOT sidebar) + 2–3% scanlines (`repeating-linear-gradient(0deg, transparent 0 2px, var(--scan) 2px 3px)`); strip: livedot (8px #22C55E dark / #15803D light, 2px ring, 2s pulse) + mono transponder code button (`AMBER-FOX-42`, weight 700, letter-spacing .1em, hover accent; click = Copy invite link with awaited clipboard write + caught fallback) + `MEM 3 · SYNC LOCK · T+1:23` mono tabular-nums letter-spacing .05em muted + 5-bar accent signal cluster (`aria-hidden`; 5 <i>; heights 5/7/9/11/13px, width 3px, gap 2px, container margin-left auto + 1px --line border-left + 14px tall + padding-left 10px; 5th bar 30% opacity); buttons row mono .84rem (`Change video` — **aria-expanded + aria-controls**; `Copy invite link` — clipboard write awaited, caught, visible fallback text; `Leave`); hover/focus/active states on all three; `npm run build` passes.
- **Status:** DONE
- **Summary:** Topbar rebuilt in `app/[code]/page.jsx` (self-contained inline `<style>`: `.card`/`.brackets` copied from lobby mechanics, scanlines over surface, livedot 8px ok + 2px ring + 2s pulse, transponder code button 700/.1em/uppercase→copies invite link with awaited+caught clipboard and visible "Copy failed" fallback, literal `MEM 3 · SYNC LOCK · T+1:23`, 5-bar sig cluster, `.actions` mono .84rem with hover/active/focus-visible, ThemeToggle after sig, always-mounted `#change-video-panel` for aria-expanded/aria-controls). Commit 6ba86e2; build passes; stage/sidebar untouched.

## Step 7 — Stage + signature effects
- **Goal:** Rebuild the video stage with corner brackets, scanlines, glow, scrub bar, tick strip, play button and footer.
- **Reads:** `meandyoutube/app/[code]/page.jsx`
- **Writes:** `meandyoutube/app/[code]/page.jsx` (stage section only)
- **Acceptance:** `.stage` `#000` bg + 2–3% scanlines (`repeating-linear-gradient(0deg, transparent 0 2px, rgba(255,255,255,.028) 2px 3px)`), corner brackets (NOT sidebar), `aspect-ratio: 16/9` (`16/10` <900px), radius 10px, overflow hidden, box-shadow card-shadow, z-index stack: `.glow` (z-index 1, `420px × 260px` at 50% 46%, `radial-gradient(420px 260px at 50% 46%, color-mix(in srgb, var(--accent) 16%, transparent), transparent 74%)`, `pointer-events:none`) → `.stagebody` (z-index 2: play button + scrub bar + `.ticks` **after** the scrub bar) → `.stagefoot` (z-index 3, bottom gradient `linear-gradient(0deg, rgba(0,0,0,.72), transparent)`); `.ticks`: `aria-hidden`, 28 `<i>`, inline `--h:Npx` (heights 4–12px, pattern from mockup: 5,7,4,9,6,11,7,5,10,4,8,6,12,5,9,7,4,8,10,6,5,11,7,9,4,8,6,10), flex align-end gap 3px, 74% width, 14px tall; bars 2px × var height, radius 1px, `color-mix(in srgb, var(--accent) 55%, transparent)`; scrub bar 74% × 4px radius 2px, accent fill, knob dot; play button 64px, border `rgba(255,255,255,.26)`, hover 30% accent tint + scale(1.05), focus-visible ring; `.stagefoot` shows title + `T+1:23 / 3:32` mono tabular-nums; `npm run build` passes.
- **Status:** DONE
- **Summary:** Stage rebuilt in `app/[code]/page.jsx` roomCss (`.stage` #000+scanlines+brackets+16/9→16/10, glow(1)→stagebody(2)→stagefoot(3) stack, 64px unwired playbtn, scrub+28-tick strip, title+literal `T+1:23 / 3:32` footer; `.host` sizing restored). Commit 9aff572; build passes; sidebar untouched.

## Step 8 — Sidebar: roster + chat contrast + ARIA
- **Goal:** Rebuild roster and chat with the verified 45% contrast recipe, fixed chips, proper roles and own-bubble styling.
- **Reads:** `meandyoutube/app/[code]/page.jsx`
- **Writes:** `meandyoutube/app/[code]/page.jsx` (sidebar section only)
- **Acceptance:** `aria-label` on the sidebar; `role="list"` on the people list (`ul`/`li` or `role="list"` on a div); chips: name = `color-mix(in srgb, var(--c) 45%, var(--color-text))`, border `1px solid var(--c)` (full-alpha, NOT a mix), bg `color-mix(in srgb, var(--c) 10%, var(--surface))`, dot = raw `var(--c)` with 20% ring, radius 4px, padding 6px 10px, font mono .74rem weight 500; chat log `<ol aria-live="polite">` with header `CHAT <span cnt>3</span>`; chat author names = 45% mix, `<time>` muted tabular-nums; own bubble (`.mine`) bg dark `#1a2c42` / light `#dbe7fb`, align-self flex-end; scroll anchor OUTSIDE the `<ol>` (no auto-scroll inside the list); chat input `aria-label="Message"`; monofont meta row; `npm run build` passes.
- **Status:** DONE
- **Summary:** Sidebar rebuilt in `app/[code]/page.jsx` roomCss + markup: `aria-label="Sidebar"` on the aside; roster is now `<ul role="list">`/`<li>` chips with the locked recipe (name = `color-mix(in srgb, var(--c) 45%, var(--color-text))`, full-alpha `1px solid var(--c)` border, bg = 10% `var(--c)` over `--color-surface`, raw `var(--c)` dot with 20% ring, radius 4px, padding 6px 10px, mono .74rem/500) under a chevron-free "People" label; chat keeps `<ol aria-live="polite">` under a `Chat <span className="cnt">` header (count = log entries), author names via 45% mix on a `--c` var, mono meta row with muted tabular-nums `<time>`; own bubble `.mine` = hardcoded `#dbe7fb` light / `#1a2c42` dark+system with `align-self:flex-end` (all other bubbles `--color-raise`); scroll anchor `<div ref={endRef}>` moved OUTSIDE the `<ol>` (existing smooth-scrollIntoView effect unchanged); input `aria-label="Message"`; composer input + Send button styled with hover/active/focus-visible (translateY(-1px) + accent tint + 35% ring, disabled state). No brackets/scanlines on the sidebar, no mobile media queries added, all socket/chat/roster logic untouched. Build passes; no `next/font/google`, no `#c0392b`, no `--color-danger` (step 9).

## Step 9 — Danger token + error states
- **Goal:** Replace the hardcoded error red with a theme-aware danger token.
- **Reads:** `meandyoutube/app/globals.css`, `meandyoutube/app/page.jsx`
- **Writes:** `meandyoutube/app/globals.css` (+ `--color-danger`) / `meandyoutube/app/page.jsx` (+ `meandyoutube/app/[code]/page.jsx`)
- **Acceptance:** `--color-danger` defined in all three theme blocks (light `#b3261e`, dark `#f2b8b0`); `grep -ri "#c0392b" meandyoutube/app meandyoutube/components` returns NO matches; lobby/room error messages render `color: var(--color-danger)`; `npm run build` passes.
- **Status:** DONE
- **Summary:** `--color-danger` added to all three theme blocks in `app/globals.css` (light `#B3261E`, dark + system fallback `#F2B8B0`, matching the locked hex values); room page `.error` (used by both the fatal-error `<p role="alert">` and the composer error line) now renders `color: var(--color-danger)` — it was intentionally color-less until this step; lobby already used the token (only its stale "token lands in step 9" comment was corrected). `grep -ri "#c0392b" app components` returns zero matches; `npm run build` passes. No lib/, components, socket, or PLAN.md changes.

## Step 10 — Mobile bottom sheet
- **Goal:** Turn the desktop sidebar into a bottom sheet on mobile while keeping the desktop grid intact.
- **Reads:** `meandyoutube/app/globals.css`, `meandyoutube/app/[code]/page.jsx`
- **Writes:** `meandyoutube/app/globals.css` (+ mobile media query in `app/[code]/page.jsx` if markup needs `data-open`)
- **Acceptance:** `@media (max-width: 900px)`: `.room` → `grid-template-columns: 1fr`; `.sidebar` `position: fixed; bottom: 0; left: 0; right: 0; height: 62dvh; transform: translateY(calc(100% - 48px)); z-index: 10; border-radius: 16px 16px 0 0; padding-bottom: env(safe-area-inset-bottom)`; grabber 36px × 4px pill centered (`min-height: 44px`) on the peek; `[data-open="true"]` → `transform: translateY(0)`; sticky composer (message input) inside the sheet; touch targets ≥ 44px; `dvh` everywhere (never `vh`); no hardcoded 420px sidebar width; stage `aspect-ratio: 16/10`; `npm run build` passes.
- **Status:** DONE
- **Summary:** Sidebar becomes a bottom sheet under `@media (max-width:900px)` — placed in the room page's inline `roomCss` block (all room styles are self-contained there and the 900px query already existed, so no `globals.css` change was needed; the markup needed `data-open`, exactly the PLAN's page.jsx condition). `.room` → `grid-template-columns:1fr`; `.sidebar` → `position:fixed;bottom:0;left:0;right:0;height:62dvh;min-height:0` (overrides the desktop `min(640px,calc(100vh - 100px))`/360px base only inside the query — desktop untouched), `transform:translateY(calc(100% - 48px))`, `z-index:10`, `border-radius:16px 16px 0 0`, `padding-bottom:env(safe-area-inset-bottom)`; `.sidebar[data-open="true"]` → `translateY(0)`. New grabber: base rule `display:none` (hidden/non-interactive on desktop), `display:flex` in the query — a full-width 48px-tall (`min-height:44px`) button with a 36px × 4px rounded pill (`::before`, `var(--color-muted)`), `aria-label`/`aria-expanded`/`aria-controls="room-sidebar"` wired to `sheetOpen` state (`useState(false)`) on the already-"use client" page; `data-open="true"/"false"` on the aside. Composer gets `position:sticky;bottom:0` in the query (the `.log` flex child is the real scroll container, so the composer stays reachable while the log scrolls); safe-area respected via the sidebar's `padding-bottom`. Mobile touch targets bumped to ≥44px: `.composer input`/`.composer .primary`, `.actions button`, `.theme-toggle`, `.strip .code`. Only `dvh` in the sheet (grep-verified: no standalone `vh` in the new block); no 420px sidebar width anywhere (the lone `420px` is step 7's `.glow` gradient). No lib/, components, socket, or PLAN.md changes. `npm run build` passes.

## Step 11 — Hover / focus / reduced-motion pass
- **Goal:** Sweep every control for the locked interactive states and gate all animation on `prefers-reduced-motion`.
- **Reads:** `meandyoutube/app/globals.css`, `meandyoutube/app/page.jsx`, `meandyoutube/app/[code]/page.jsx`
- **Writes:** `meandyoutube/app/globals.css` (+ inline fixes in the two pages)
- **Acceptance:** `grep -i "focus-visible" app/globals.css` matches control states (ring `0 0 0 3px color-mix(in srgb, var(--accent) 35%, transparent)`); `grep -i "prefers-reduced-motion" app/globals.css` matches a block containing `*, *::before, *::after { transition: none!important; animation: none!important }`; hover = `background/translateY(-1px)` + accent tint (10%–12%); active = `translateY(0)`; `scrollIntoView({ behavior: "smooth" })` gated by `!matchMedia("(prefers-reduced-motion: reduce)").matches`; caret-blink/livedot/pulse all gated; NO control lacks `:hover` + `:focus-visible` (review check); `npm run build` passes.
- **Status:** DONE
- **Summary:** `app/globals.css` gained a global `focus-visible` rule for `button, a, input, textarea, select, [tabindex]` (locked ring `0 0 0 3px color-mix(in srgb, var(--color-accent) 35%, transparent)` — the repo's accent token; page-level step 5–10 rules are more specific and unchanged) plus the blanket `@media (prefers-reduced-motion: reduce){ *, *::before, *::after { transition: none !important; animation: none !important; } }` block that neutralizes every keyframe animation (wordmark caret pulse, livedot pulse ×2, join-input blink caret) and all decorative transitions (none affect layout/state correctness). The room's chat auto-scroll is gated: `scrollIntoView({ behavior: reduce ? "auto" : "smooth" })` via `matchMedia("(prefers-reduced-motion: reduce)")` — the only smooth-scroll/JS animation in the app (grep-verified). Hover/focus sweep fixed three gaps: `.grabber` got a `:hover` pill tint (+ transition, gated) next to its existing ring; the fatal-branch "Back to home" `.primary` button (previously unstyled) got the locked join-button recipe (hover 12% accent tint + translateY(-1px), active translateY(0), 35% ring); everything else already had locked hover/active/focus-visible (lobby CTA, join input wrapper focus-within ring, Join button, ThemeToggle ×2 pages, topbar buttons, transponder code button, composer input + Send, play button, `.tap`). `npm run build` passes; both acceptance greps match (committed on `feat/ui` as the step-11 commit).

## Step 12 — Final build + deferred verification
- **Goal:** Prove the redesign builds and record the deferred light/mobile verification honestly.
- **Reads:** `meandyoutube/app/layout.jsx`, `meandyoutube/app/page.jsx`, `meandyoutube/app/[code]/page.jsx`
- **Writes:** none beyond fixes implied by build errors
- **Acceptance:** `npm run build` passes; `npm run dev` starts on :3001 with no console 404s for fonts; checklist recorded in this step's Summary (fonts wired, FOUC script, ThemeToggle, token system, contrast recipe, mobile sheet, reduced-motion gating, danger token, ARIA); light/mobile verification listed as DEFERRED to real dev server (NOT in this pass, NOT via sandbox screenshots).
- **Status:** TODO
- **Summary:** —

## Cross-step notes

- Contrast recipe is locked and verified: user colors **45%** toward `var(--color-text)` for text (5.78/5.02/5.76/4.74 in both themes). The mockup's 60% mix and the audit's 65% proposal are both rejected — do not "improve" them.
- Own chat bubble + `dark --color-surface-accent` = `#1a2c42`; light = `#dbe7fb`. Keep these hardcoded hex values (not derived mixes).
- All visual values come from `ui-research/mockups/v5-refined-a.html`; gap or conflict → locked direction in the task prompt wins. No image files are ever opened in this pass.
- Never touch `meandyoutube/PLAN.md` (plex streaming plan, already complete). Never touch other branches (`feat/plex-cc`, `feat/room-page`). `feat/ui` only.
- The HANDOFF notes "one commit per step" as repo convention; THIS planning session commits nothing — zero changes outside `meandyoutube/PLAN-ui.md` (new) and `meandyoutube/CONTEXT.md` (append).
- Light/mobile verification is deferred until the very end, in the real dev server with a real browser (:3001) — never in this sandbox (no `--force-prefers-color-scheme`, no sub-500px CSS viewport, no 390px shots).
- No test harness; all acceptance checks are `npm run build`, `grep`, and code review (do NOT add tests).

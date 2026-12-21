# New-session prompt — meandyoutube robustness pass

Paste everything between the lines into a fresh session. Edit nothing except the
"next step" hint if the agent lost track.

---

```
Choombah! Can you continue that:

Project: meandyoutube robustness pass — split the app into an npm-workspaces
monorepo (apps/server + apps/web), harden the Socket.IO server, deploy the
server to Fly.io (cheapest viable plan) and the frontend to Vercel (Hobby).
Dir: meandyoutube/ (relative to the workspace root).
Model: 35B local (IQ3_XXS via llama.cpp) — plan for small steps.
Follow the loop in dsh-loop/prompts.md (v2). NEVER run multiple subagents at
once — always stop running after launching a subagent and only wait for its
answer. One subagent per step, checkpoint with the user after each step.

Read FIRST, in this order:
1. PLAN-robust.md — the live plan (14 steps, committed 210e94e on feat/robust).
   Pick up the first step whose work is not yet committed; each step ends with
   a commit "step N: <title>".
2. CONTEXT.md — repo conventions.
3. ../hardening-research/01-flyio-server.md, 02-vercel-frontend.md,
   03-monorepo-hardening.md — the research the plan is built on (cite, don't
   re-derive).

State: branch feat/robust (cut from feat/ui @ e64879a). Steps 1–12 are DONE
and committed (latest: ddbc207 "step 12: Fly deploy config", docs 83717dc).
Progress lives in HANDOFF.md "DONE/NEXT" and in the commits — read HANDOFF.md
first for the exact current position. feat/robust is UNPUSHED (97 ahead of
origin/main, no upstream). The UI redesign is COMPLETE + LOCKED on feat/ui —
do NOT re-open PLAN-ui.md, HANDOFF-ui.md's design spec, or mockups; the plan
allows only two non-design client edits (step 4 join placeholder string, step
11 HLS base URL). Nothing commits outside meandyoutube/ except
HANDOFF/CONTEXT/NEW-SESSION-PROMPT files. Never touch lib/plex.js config
semantics or PLAN.md (plex plan).

Locked decisions (do not re-litigate): non-commercial app → Vercel Hobby for
the frontend; Fly shared-cpu-1x 512MB, region cdg/ams, always-on (--ha=false),
CACHE_MB=128–192; restructure first (pure git mv), then P0, P1, deployment
configs, final verification.

Gotchas: web_search is DOWN (HTTP 402) — use web_fetch on direct URLs only.
No next/font/google. Final verification happens on the real dev server
(npm run dev, :3001) — light/mobile checks there only, never via sandbox
screenshots; the sandbox headless browser can't complete http navigation
(see CONTEXT.md). Fly deploy + Vercel project wiring are USER actions (no
fly/docker/vercel CLIs here). One subagent at a time; if the runtime reports
a subagent "failed" AFTER it sent a complete report, verify git log/status
before re-running.

Next up: step 13 (Vercel wiring — user-action) then step 14 (final
verification, incl. the approved roomClient.js:86 emitWithTimeout null-ack
guard). Read HANDOFF.md "NEXT" for the exact scope.

Start with the next uncommitted step of PLAN-robust.md (or tell me where we
are and continue).

Thanks!
```
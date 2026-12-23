"use client";

import { useState } from "react";

// Shared by the lobby (create) and the room page (change video).
// Emits the raw user string as-is — the server's buildVideo resolves it.
// v5 "restrained" picker styles (PLAN-ui.md step 5) live here so they travel
// with the component; values from ui-research/mockups/v5-refined-a.html with
// the locked overrides (CTA 1.02rem/.03em/radius 7px/padding 16px).
const pickerCss = `
.field{display:grid;gap:8px}
.lbl{display:flex;align-items:center;gap:6px;font-family:var(--font-mono);font-weight:600;font-size:.72rem;
  line-height:1;letter-spacing:.1em;text-transform:uppercase;color:var(--color-muted);cursor:pointer}
.lbl::before{content:"›";color:var(--color-accent);font-size:.95rem;line-height:1}
/* the input sits INSIDE the bordered .srcrow wrapper (mirrors the room-code
   field's .xpnd pattern) so it carries no chrome of its own */
.field input{font-family:var(--font-mono);font-size:.9rem;color:var(--color-text);background:none;
  border:0;padding:10px;width:100%;min-width:0;min-height:0}
.field input::placeholder{color:color-mix(in srgb,var(--color-muted) 70%,transparent);text-transform:uppercase;
  letter-spacing:.1em;font-size:.78rem}
.field input:focus,.field input:focus-visible{outline:none;box-shadow:none}
/* blinking caret bar moved here from the lobby room-code field (step: caret nudge).
   Duplicated @keyframes blink because this component also renders on the room page,
   where page.jsx's lobbyCss (the original definition site) is not mounted. */
/* the bordered box is the wrapper, exactly like .xpnd in page.jsx — the caret
   sits inside it, first child */
.srcrow{display:flex;align-items:center;gap:0;border:1px solid var(--color-line);border-radius:8px;
  background:var(--color-bg);padding:0 10px;min-height:48px;transition:border-color .14s,box-shadow .14s}
.srcrow:hover{border-color:color-mix(in srgb,var(--color-accent) 40%,var(--color-line))}
.srcrow:focus-within{border-color:var(--color-accent);
  box-shadow:0 0 0 3px color-mix(in srgb,var(--color-accent) 35%,transparent)}
.field .caret{width:2px;height:22px;background:var(--color-accent);flex:none;position:relative;top:-1px;animation:blink 1s steps(2,start) infinite}
@keyframes blink{to{visibility:hidden}}
.cta{justify-self:stretch;font-family:var(--font-mono);font-weight:700;font-size:1.02rem;line-height:1;
  letter-spacing:.03em;cursor:pointer;border:0;border-radius:7px;padding:16px;color:var(--color-accent-ink);
  background:var(--color-accent);box-shadow:var(--cta-shadow);
  transition:transform .14s ease,box-shadow .14s ease,background-color .14s ease}
.cta:hover:not(:disabled){transform:translateY(-1px);box-shadow:var(--cta-shadow-lg);
  background:color-mix(in srgb,var(--color-accent) 88%,var(--color-text))}
.cta:active:not(:disabled){transform:translateY(0)}
.cta:focus-visible{outline:none;
  box-shadow:0 0 0 3px color-mix(in srgb,var(--color-accent) 35%,transparent),var(--cta-shadow-lg)}
.cta:disabled{opacity:.6;cursor:default}
`;

export default function SourcePicker({ onSubmit, busy = false, submitLabel = "Create a room" }) {
  const [source, setSource] = useState("");

  const submit = () => {
    const value = source.trim();
    if (!value) return;
    onSubmit(value);
  };

  return (
    <>
      <style>{pickerCss}</style>
      <div className="field">
        <label className="lbl" htmlFor="src">YouTube link or video ID</label>
        <div className="srcrow">
          <i className="caret" aria-hidden="true" />
          <input id="src" value={source} onChange={(e) => setSource(e.target.value)} placeholder="https://youtu.be/dQw4w9WgXcQ" autoComplete="off" spellCheck={false} />
        </div>
      </div>

      <button className="cta" type="button" onClick={submit} disabled={busy}>{submitLabel}</button>
    </>
  );
}
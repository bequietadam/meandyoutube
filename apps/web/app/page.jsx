"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { loadOrCreateIdentity } from "../lib/identity.js";
import { createRoom, leaveRoom } from "../lib/roomClient.js";
import SourcePicker from "../components/SourcePicker.jsx";
import ThemeToggle from "../components/ThemeToggle.jsx";

// v5 "restrained" lobby styles — PLAN-ui.md step 5. Values extracted from
// ui-research/mockups/v5-refined-a.html (lobby section only), with the locked
// overrides applied: 45% user-color mix on the identity name, CTA 1.02rem/.03em/
// radius 7px/padding 16px, lede 1.06rem, brackets on the lobby card only, and
// error text on var(--color-danger) (token defined in step 9).
const lobbyCss = `
.shell{max-width:1060px;margin:0 auto;padding:20px 20px 30px;display:flex;flex-direction:column;gap:12px}

/* step 16: theme transition — surface/border fade at .25s, shadow trails by half (.125s) */
.card{background:var(--color-surface);border:1px solid var(--color-line);border-radius:10px;box-shadow:var(--card-shadow);
  transition:background-color .25s linear,border-color .25s linear,box-shadow .25s linear .125s}
.brackets{position:relative}
/* step 15: theme-aware brackets — accent tint in light, white in dark (user decision on step-14 caveat) */
.brackets::before,.brackets::after{content:"";position:absolute;width:12px;height:12px;
  border-color:color-mix(in srgb,var(--color-accent) 66%,transparent);border-style:solid;pointer-events:none;z-index:6;
  transition:border-color .25s linear}
[data-theme="dark"] .brackets::before,[data-theme="dark"] .brackets::after{border-color:#FFFFFF}
@media (prefers-color-scheme: dark){:root:not([data-theme]) .brackets::before,:root:not([data-theme]) .brackets::after{border-color:#FFFFFF}}
.brackets::before{top:9px;left:9px;border-width:2px 0 0 2px}
.brackets::after{bottom:9px;right:9px;border-width:0 2px 2px 0}

/* ---- lobby ---- */
.lobby{width:min(560px,100%);margin:0 auto;padding:20px 24px;display:grid;grid-template-columns:1fr;gap:11px}

.logoblock{text-align:center;display:flex;flex-direction:column;gap:8px;align-items:center}
/* step 14: wordmark must not use the mono font — Atkinson Hyperlegible body font instead */
.logo{margin:0;font-family:var(--font-body);font-weight:700;font-size:1.7rem;line-height:1.15;letter-spacing:-.02em;
  display:inline-flex;align-items:baseline}
.logo b{font-weight:700}
.logo i{font-weight:400;font-style:normal}
.logo .caret{width:9px;height:9px;border-radius:50%;background:#DC143C;align-self:center;margin-left:8px;
  box-shadow:0 0 10px color-mix(in srgb,#DC143C 70%,transparent);animation:caret 2.4s ease-in-out infinite}
@keyframes caret{0%,100%{opacity:1}50%{opacity:.35}}
.tag{margin:0;font-family:var(--font-mono);font-weight:600;font-size:.68rem;line-height:1;letter-spacing:.34em;
  color:var(--color-muted);text-transform:uppercase}

.lede{margin:0;color:var(--color-muted);font-size:1.06rem}

/* step 14: 13px bottom margin adds one text line of space between the "› You are:" identity
   line and the SourcePicker label (11px grid gap + 13px = 24px ≈ one body-text line) */
.you{margin:0 0 13px;font-family:var(--font-mono);font-weight:500;font-size:.88rem;line-height:1.4;color:var(--color-muted);
  letter-spacing:.02em;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.you .pfx{color:var(--color-accent);font-size:.95rem;line-height:1}
.you .name{font-weight:700;color:color-mix(in srgb,var(--user-color) 45%,var(--color-text))}
.ready{display:inline-flex;align-items:center;gap:6px;color:var(--color-muted)}

.livedot{width:8px;height:8px;border-radius:50%;background:var(--color-ok);flex:none;
  box-shadow:0 0 8px color-mix(in srgb,var(--color-ok) 70%,transparent);
  animation:pulse 2s ease-in-out infinite}
@keyframes pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.55;transform:scale(.72)}}

.or{display:flex;align-items:center;gap:12px;color:var(--color-muted);font-family:var(--font-mono);font-weight:600;
  font-size:.7rem;line-height:1;letter-spacing:.14em;text-transform:uppercase}
.or::before,.or::after{content:"";flex:1;height:1px;background:var(--color-line)}

.joinrow{display:flex;gap:8px;align-items:stretch}
.xpnd{display:flex;align-items:center;gap:0;border:1px solid var(--color-line);border-radius:8px;
  background:var(--color-bg);padding:0 12px;flex:1;min-height:48px;transition:border-color .14s,box-shadow .14s}
.xpnd:hover{border-color:color-mix(in srgb,var(--color-accent) 40%,var(--color-line))}
.xpnd:focus-within{border-color:var(--color-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--color-accent) 35%,transparent)}
/* step 14: nudge the blinking caret bar 1px up (position, not margin — flex re-centering
   would halve the shift) so it reads optically centered; its ink center sat 1.5px below the
   uppercase text's optical center and edge rasterization read as ~1px extra space above */
.xpnd .caret{width:2px;height:22px;background:var(--color-accent);flex:none;position:relative;top:-1px;animation:blink 1s steps(2,start) infinite}
@keyframes blink{to{visibility:hidden}}
.xpnd input{border:0;background:none;padding:10px;width:100%;min-width:0;color:var(--color-text);
  font-family:var(--font-mono);font-weight:600;font-size:1.05rem;letter-spacing:.12em;text-transform:uppercase;
  font-variant-numeric:tabular-nums;min-height:0}
.xpnd input::placeholder{color:color-mix(in srgb,var(--color-muted) 70%,transparent);letter-spacing:.12em}
.xpnd input:focus,.xpnd input:focus-visible{outline:none;box-shadow:none}
.joinbtn{font-family:var(--font-mono);font-weight:700;font-size:.9rem;line-height:1;letter-spacing:.06em;cursor:pointer;
  min-height:48px;padding:0 22px;border-radius:8px;border:1px solid var(--color-line);background:transparent;
  color:var(--color-text);transition:background .14s,border-color .14s,color .14s,transform .14s}
.joinbtn:hover:not(:disabled){background:color-mix(in srgb,var(--color-accent) 12%,transparent);
  border-color:color-mix(in srgb,var(--color-accent) 45%,var(--color-line));color:var(--color-accent);transform:translateY(-1px)}
.joinbtn:active:not(:disabled){transform:translateY(0)}
.joinbtn:focus-visible{outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--color-accent) 35%,transparent)}
.joinbtn:disabled{opacity:.45;cursor:default}

/* theme toggle (mockup .tt, inline in the lobby flow — brackets never go on it) */
.theme-toggle{font-family:var(--font-mono);font-weight:600;font-size:.72rem;line-height:1;letter-spacing:.08em;
  padding:9px 12px;border-radius:5px;border:1px solid var(--color-line);background:var(--color-surface);
  color:var(--color-muted);cursor:pointer;justify-self:center;transition:color .14s,border-color .14s,transform .14s}
.theme-toggle:hover{color:var(--color-accent);border-color:color-mix(in srgb,var(--color-accent) 45%,var(--color-line));transform:translateY(-1px)}
.theme-toggle:active{transform:translateY(0)}
.theme-toggle:focus-visible{outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--color-accent) 35%,transparent)}

.error{margin:0;font-family:var(--font-mono);font-size:.84rem;color:var(--color-danger)}

@media (max-width:900px){
  .shell{padding:14px 12px 24px}
  .lobby{padding:18px 16px}
}
`;

export default function Home() {
  const router = useRouter();
  const [me, setMe] = useState(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setMe(loadOrCreateIdentity());
    leaveRoom(); // coming back to the lobby (e.g. browser back button) means leaving any room
    // Old-style invite links (/?room=amber-fox-42) still work
    const r = new URLSearchParams(window.location.search).get("room");
    if (r) router.replace(`/${encodeURIComponent(r)}`);
  }, [router]);

  const create = async (source) => {
    setError("");
    setBusy(true);
    try {
      const res = await createRoom(me, source);
      router.push(`/${encodeURIComponent(res.room)}`); // socket + room state are kept in lib/roomClient
    } catch (err) {
      setBusy(false);
      setError(err.message);
    }
  };

  const join = (e) => {
    e.preventDefault();
    if (code.trim() && me) router.push(`/${encodeURIComponent(code.trim())}`);
  };

  return (
    <main className="shell">
      <style>{lobbyCss}</style>
      <section className="lobby card brackets" aria-label="Lobby">
        <header className="logoblock">
          <h1 className="logo"><b>me&you</b><i>tube</i><span className="caret" aria-hidden="true" /></h1>
          <p className="tag">Watch together · in sync</p>
        </header>

        <ThemeToggle />

        <p className="lede">Pick a YouTube link or video ID, share the room code, and watch in sync. No accounts. Rooms disappear when everyone leaves.</p>

        {me && (
          <p className="you" style={{ "--user-color": me.color }}>
            <span className="pfx" aria-hidden="true">›</span> You are: <b className="name">{me.name}</b>
            <span className="ready"><span className="livedot" aria-hidden="true" />ready</span>
          </p>
        )}

        <SourcePicker onSubmit={create} busy={busy} />

        <div className="or">or join one</div>

        <form onSubmit={join} className="joinrow">
          <div className="xpnd">
            <i className="caret" aria-hidden="true" />
            <input aria-label="Room code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="amber-fox-12345" autoComplete="off" spellCheck={false} />
          </div>
          <button className="joinbtn" disabled={busy || !code.trim() || !me}>Join</button>
        </form>

        {error && <p role="alert" className="error">{error}</p>}
      </section>
    </main>
  );
}
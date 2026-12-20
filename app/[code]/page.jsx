"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import SyncedPlayer from "../../components/SyncedPlayer.jsx";
import HlsSyncedPlayer from "../../components/HlsSyncedPlayer.jsx";
import SourcePicker from "../../components/SourcePicker.jsx";
import ThemeToggle from "../../components/ThemeToggle.jsx";
import { loadOrCreateIdentity } from "../../lib/identity.js";
import { getSocket, joinRoom, leaveRoom, changeVideo, store } from "../../lib/roomClient.js";

// Stable hue per user id, used as a fallback when a user has no colour.
const hue = (id) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const tint = (id) => `hsl(${hue(id)} 55% 38%)`;
const time = (ts) => new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const fmt = (t) => {
  t = Math.max(0, Math.floor(t));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s).padStart(2, "0")}`;
};

// Stage tick strip — locked height pattern (mockup v5-refined-a, PLAN-ui.md step 7).
const TICK_HEIGHTS = [5, 7, 4, 9, 6, 11, 7, 5, 10, 4, 8, 6, 12, 5, 9, 7, 4, 8, 10, 6, 5, 11, 7, 9, 4, 8, 6, 10];

// Sync strip state labels: "lock" = connected and in sync, "drift" = a player
// just corrected real playback drift, "off" = socket disconnected/not synced.
// Only the state word is dynamic; "MEM 3" and "T+1:23" stay decorative.
const SYNC_LABEL = { lock: "LOCK", drift: "DRIFT", off: "OFF" };

// v5 "restrained" room styles — PLAN-ui.md step 6 (topbar) + step 7 (stage) +
// step 8 (sidebar) + step 10 (mobile bottom sheet). Values extracted from ui-research/mockups/v5-refined-a.html
// (topbar/strip + stage + sidebar sections) plus the lobby's bracket +
// theme-toggle mechanics from app/page.jsx. The room route never receives the
// lobby <style>, so everything the topbar/stage/sidebar render is self-contained
// here. The sidebar deliberately gets NO corner brackets and NO scanlines.
const roomCss = `
/* full-height screens on short-content branches (fatal/joining); vh first as fallback, dvh for mobile */
.shell{max-width:1060px;margin:0 auto;padding:20px 20px 30px;display:flex;flex-direction:column;gap:12px;
  min-height:100vh;min-height:100dvh}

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

.room{display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:12px;align-items:start}

/* ---- room topbar (step 6) ---- */
.topbar{grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;
  padding:12px 16px;background-image:repeating-linear-gradient(0deg,transparent 0 2px,var(--scan) 2px 3px)}

.strip{display:flex;align-items:center;gap:11px;flex-wrap:wrap;flex:1;min-width:240px;
  font-family:var(--font-mono);font-size:.82rem;letter-spacing:.05em;font-variant-numeric:tabular-nums}

.livedot{width:8px;height:8px;border-radius:50%;background:var(--color-ok);flex:none;
  box-shadow:0 0 0 2px color-mix(in srgb,var(--color-ok) 20%,transparent),
    0 0 8px color-mix(in srgb,var(--color-ok) 70%,transparent);
  animation:pulse 2s ease-in-out infinite}
@keyframes pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.55;transform:scale(.72)}}

/* transponder code button — uppercase via CSS only; the real value is what gets copied */
.strip .code{font-family:var(--font-mono);font-weight:700;font-size:.98rem;line-height:1;letter-spacing:.1em;
  text-transform:uppercase;color:var(--color-text);background:none;border:0;padding:2px 0;cursor:pointer;
  transition:color .14s}
.strip .code:hover{color:var(--color-accent)}
.strip .code:focus-visible{outline:none;border-radius:3px;
  box-shadow:0 0 0 3px color-mix(in srgb,var(--color-accent) 35%,transparent)}

.strip .data{color:var(--color-muted);white-space:nowrap}

.actions{display:flex;gap:6px;flex-wrap:wrap}
.actions button{font-family:var(--font-mono);font-weight:600;font-size:.84rem;line-height:1;letter-spacing:.03em;
  cursor:pointer;min-height:40px;padding:0 13px;border-radius:6px;border:1px solid var(--color-line);
  background:transparent;color:var(--color-text);
  transition:background .14s,border-color .14s,color .14s,transform .14s}
.actions button:hover{background:color-mix(in srgb,var(--color-accent) 10%,transparent);
  border-color:color-mix(in srgb,var(--color-accent) 45%,var(--color-line));color:var(--color-accent);
  transform:translateY(-1px)}
.actions button:active{transform:translateY(0)}
.actions button:focus-visible{outline:none;
  box-shadow:0 0 0 3px color-mix(in srgb,var(--color-accent) 35%,transparent)}

/* collapsible "change video" source region — always in the DOM (empty when
   collapsed) so aria-controls="change-video-panel" is never a dangling ref */
.sourcepanel{flex-basis:100%;display:grid;gap:10px}

/* theme toggle — same styling as the lobby's (app/page.jsx); margin-left:auto keeps it
   right-aligned (the removed .sig cluster used to carry that auto margin) */
.theme-toggle{font-family:var(--font-mono);font-weight:600;font-size:.72rem;line-height:1;letter-spacing:.08em;margin-left:auto;
  padding:9px 12px;border-radius:5px;border:1px solid var(--color-line);background:var(--color-surface);
  color:var(--color-muted);cursor:pointer;transition:color .14s,border-color .14s,transform .14s}
.theme-toggle:hover{color:var(--color-accent);
  border-color:color-mix(in srgb,var(--color-accent) 45%,var(--color-line));transform:translateY(-1px)}
.theme-toggle:active{transform:translateY(0)}
.theme-toggle:focus-visible{outline:none;
  box-shadow:0 0 0 3px color-mix(in srgb,var(--color-accent) 35%,transparent)}

/* ---- video stage (step 7) ---- */
.stage{position:relative;aspect-ratio:16/9;background:#000;
  background-image:repeating-linear-gradient(0deg,transparent 0 2px,rgba(255,255,255,.028) 2px 3px);
  border:1px solid var(--color-line);border-radius:10px;overflow:hidden;box-shadow:var(--card-shadow);
  transition:border-color .25s linear,box-shadow .25s linear .125s}

/* the synced players render a .host (+ conditional .tap/.stage-loading/.stage-error);
   the old stage/host sizing CSS was dropped in step 1, so restore it here: the host
   fills the stage so the video renders behind the decorative overlays */
.stage .host{position:absolute;inset:0;z-index:0}
.stage .host iframe,.stage .host video{position:absolute;inset:0;width:100%;height:100%;border:0}

.glow{position:absolute;inset:0;z-index:1;pointer-events:none;
  background:radial-gradient(420px 260px at 50% 46%,color-mix(in srgb,var(--color-accent) 16%,transparent),transparent 74%)}

/* decorative overlay — pointer-events:none so the players' native controls stay
   usable; only the (deliberately unwired) play button opts back in */
.stagebody{position:absolute;inset:0;z-index:2;display:grid;place-content:center;justify-items:center;gap:14px;pointer-events:none}

.playbtn{pointer-events:auto;width:64px;height:64px;border-radius:10px;border:1px solid rgba(255,255,255,.26);
  background:rgba(255,255,255,.08);display:grid;place-items:center;cursor:pointer;
  transition:background .14s,transform .14s,border-color .14s}
.playbtn svg{width:22px;height:22px;fill:#fff;margin-left:3px}
.playbtn:hover{background:color-mix(in srgb,var(--color-accent) 30%,rgba(255,255,255,.1));
  border-color:color-mix(in srgb,var(--color-accent) 70%,transparent);transform:scale(1.05)}
.playbtn:focus-visible{outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--color-accent) 60%,transparent)}

.scrub{width:74%;height:4px;border-radius:2px;background:rgba(255,255,255,.16);position:relative;overflow:hidden}
.scrub i{position:absolute;inset:0 auto 0 0;width:41%;background:var(--color-accent);border-radius:2px}
.scrub em{position:absolute;top:50%;left:41%;width:11px;height:11px;border-radius:50%;background:var(--color-accent);
  transform:translate(-50%,-50%);box-shadow:0 0 6px color-mix(in srgb,var(--color-accent) 80%,transparent)}

.ticks{display:flex;align-items:flex-end;gap:3px;height:14px;width:74%}
.ticks i{width:2px;height:var(--h,6px);border-radius:1px;background:color-mix(in srgb,var(--color-accent) 55%,transparent)}

.stagefoot{position:absolute;left:0;right:0;bottom:0;z-index:3;display:flex;justify-content:space-between;align-items:center;gap:14px;
  padding:11px 16px;color:#E7ECEE;font-size:.85rem;pointer-events:none;
  background:linear-gradient(0deg,rgba(0,0,0,.72),transparent)}
.stagefoot b{font-weight:400;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.86rem}
.stagefoot .time{font-family:var(--font-mono);font-variant-numeric:tabular-nums;font-size:.78rem;color:#9AA6AB;flex:none;letter-spacing:.06em}

/* conditional player states — centered above the overlays so they stay visible/usable */
.stage .tap{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);z-index:5;
  font-family:var(--font-mono);font-size:.9rem;line-height:1;color:#fff;cursor:pointer;
  background:rgba(0,0,0,.72);border:1px solid color-mix(in srgb,var(--color-accent) 60%,transparent);
  border-radius:8px;padding:13px 18px}
.stage .tap:hover{border-color:var(--color-accent)}
.stage .tap:focus-visible{outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--color-accent) 35%,transparent)}
.stage .stage-loading{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);z-index:4;
  font-family:var(--font-mono);font-size:.85rem;letter-spacing:.08em;color:#9AA6AB;pointer-events:none}
.stage .stage-error{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);z-index:5;
  max-width:80%;text-align:center;font-size:.9rem;line-height:1.45;color:#E7ECEE;pointer-events:none;
  background:rgba(0,0,0,.78);border:1px solid var(--color-line);border-radius:8px;padding:10px 14px}

/* ---- sidebar: roster + chat (step 8) ---- */
/* locked design: NO corner brackets and NO scanlines on the sidebar.
   Contrast recipe (locked, verified): user-colored text = 45% toward
   var(--color-text); chip borders stay full-alpha var(--c). */
.sidebar{display:flex;flex-direction:column;height:min(640px,calc(100vh - 100px));min-height:360px;overflow:hidden}

/* sheet grabber (step 10) — hidden on desktop; the max-width:900px media query
   turns it into the toggle handle for the 48px bottom-sheet peek */
.grabber{display:none;width:100%;height:48px;min-height:44px;flex:none;align-items:center;justify-content:center;
  background:transparent;border:0;padding:0;cursor:pointer}
.grabber::before{content:"";width:36px;height:4px;border-radius:2px;background:var(--color-muted);
  transition:background .14s}
.grabber:hover::before{background:color-mix(in srgb,var(--color-accent) 45%,var(--color-muted))}
.grabber:focus-visible{outline:none;
  box-shadow:0 0 0 3px color-mix(in srgb,var(--color-accent) 35%,transparent)}

/* section labels — mono uppercase, NO "›" chevrons (chevrons are lobby-only) */
.sidehead{margin:0;padding:11px 16px 7px;font-family:var(--font-mono);font-size:.72rem;font-weight:600;
  letter-spacing:.1em;text-transform:uppercase;color:var(--color-muted)}

/* roster — ul/li so list semantics survive; chip = locked v5 recipe */
.people{list-style:none;margin:0;padding:2px 16px 12px;display:flex;gap:6px;flex-wrap:wrap;
  border-bottom:1px solid var(--color-line)}
.chip{display:inline-flex;align-items:center;gap:6px;font-family:var(--font-mono);font-size:.74rem;font-weight:500;line-height:1;
  padding:6px 10px;border-radius:4px;border:1px solid var(--c);
  background:color-mix(in srgb,var(--c) 10%,var(--color-surface));
  color:color-mix(in srgb,var(--c) 45%,var(--color-text))}
.chip .dot{width:6px;height:6px;border-radius:50%;background:var(--c);flex:none;
  box-shadow:0 0 0 2px color-mix(in srgb,var(--c) 20%,transparent)}

/* chat log */
.log{list-style:none;margin:0;padding:14px 16px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:10px}
.msg{max-width:85%;padding:8px 12px;border-radius:10px;background:var(--color-raise);align-self:flex-start}
/* own bubble = hardcoded hex (locked) — NOT an accent-tint mix */
.msg.mine{align-self:flex-end;background:#dbe7fb}
[data-theme="dark"] .msg.mine{background:#1a2c42}
@media (prefers-color-scheme:dark){:root:not([data-theme]) .msg.mine{background:#1a2c42}}
/* monofont meta row */
.meta{display:flex;gap:8px;align-items:baseline;font-family:var(--font-mono);font-size:.72rem}
.meta b{font-weight:700;color:color-mix(in srgb,var(--c) 45%,var(--color-text))}
.meta time{color:var(--color-muted);font-variant-numeric:tabular-nums}
.msg p{margin:4px 0 0;overflow-wrap:anywhere;white-space:pre-wrap}
.event,.empty{align-self:center;color:var(--color-muted);font-size:.82rem;text-align:center;padding:2px 0}

.banner{margin:0;padding:8px 16px;font-size:.85rem;text-align:center;border-bottom:1px solid var(--color-line);
  background:color-mix(in srgb,var(--color-accent) 10%,var(--color-surface));color:var(--color-text)}

/* error text — danger token (step 9): theme-aware red via var(--color-danger) */
.error{margin:0;font-size:.88rem;color:var(--color-danger)}
.error.pad{padding:0 16px 10px}

/* locked lobby-card recipe — mirrors the lobby card (app/page.jsx lobbyCss);
   the room route never receives the lobby <style>, so re-declare it here */
.lobby{width:min(560px,100%);margin:0 auto;padding:20px 24px;display:grid;grid-template-columns:1fr;gap:11px}

/* fatal-branch "Back to home" button (rendered inside .lobby.card) — locked
   join-button recipe (step 5): mono 700, hover tint + translateY(-1px),
   active translateY(0), focus-visible 35% accent ring */
.lobby .primary{font-family:var(--font-mono);font-weight:700;font-size:.9rem;line-height:1;letter-spacing:.06em;
  cursor:pointer;min-height:48px;padding:0 22px;border-radius:8px;border:1px solid var(--color-line);
  background:transparent;color:var(--color-text);
  transition:background .14s,border-color .14s,color .14s,transform .14s}
.lobby .primary:hover{background:color-mix(in srgb,var(--color-accent) 12%,transparent);
  border-color:color-mix(in srgb,var(--color-accent) 45%,var(--color-line));color:var(--color-accent);
  transform:translateY(-1px)}
.lobby .primary:active{transform:translateY(0)}
.lobby .primary:focus-visible{outline:none;
  box-shadow:0 0 0 3px color-mix(in srgb,var(--color-accent) 35%,transparent)}

/* composer */
.composer{display:flex;gap:8px;padding:12px 16px;border-top:1px solid var(--color-line)}
.composer input{flex:1;min-width:0;min-height:40px;padding:0 12px;font-family:var(--font-mono);font-size:.86rem;
  color:var(--color-text);background:var(--color-surface);border:1px solid var(--color-line);border-radius:7px;
  transition:border-color .14s,box-shadow .14s}
.composer input::placeholder{color:var(--color-muted)}
.composer input:hover{border-color:color-mix(in srgb,var(--color-accent) 45%,var(--color-line))}
.composer input:focus-visible{outline:none;border-color:var(--color-accent);
  box-shadow:0 0 0 3px color-mix(in srgb,var(--color-accent) 35%,transparent)}
.composer .primary{min-height:40px;padding:0 16px;font-family:var(--font-mono);font-weight:700;font-size:.84rem;
  line-height:1;letter-spacing:.03em;cursor:pointer;border-radius:7px;border:1px solid var(--color-accent);
  background:var(--color-accent);color:var(--color-accent-ink);
  transition:transform .14s,box-shadow .14s,opacity .14s}
.composer .primary:hover:not(:disabled){transform:translateY(-1px);
  box-shadow:0 6px 18px color-mix(in srgb,var(--color-accent) 35%,transparent)}
.composer .primary:active:not(:disabled){transform:translateY(0)}
.composer .primary:focus-visible{outline:none;
  box-shadow:0 0 0 3px color-mix(in srgb,var(--color-accent) 35%,transparent)}
.composer .primary:disabled{opacity:.5;cursor:default}

@media (max-width:900px){
  .stage{aspect-ratio:16/10}

  /* ---- mobile bottom sheet (step 10) ---- */
  .room{grid-template-columns:1fr}
  .sidebar{position:fixed;bottom:0;left:0;right:0;height:62dvh;min-height:0;
    transform:translateY(calc(100% - 48px));z-index:10;
    border-radius:16px 16px 0 0;padding-bottom:env(safe-area-inset-bottom)}
  .sidebar[data-open="true"]{transform:translateY(0)}
  .grabber{display:flex}
  /* keep the composer reachable while the log scrolls (the log is the scroll
     container; sticky is the locked belt-and-braces for the sheet) */
  .composer{position:sticky;bottom:0}
  /* touch targets >= 44px on mobile */
  .composer input,.composer .primary{min-height:44px}
  .actions button,.theme-toggle{min-height:44px}
  .strip .code{min-height:44px;display:inline-flex;align-items:center}
}

@media (max-width:480px){
  .strip{font-size:.74rem;gap:8px}
  .strip .data{white-space:normal}
  .topbar{gap:10px;padding:10px 12px}
}
`;

export default function RoomPage() {
  const router = useRouter();
  const params = useParams();
  const code = decodeURIComponent(params.code);

  const playerApiRef = useRef(null); // set by <SyncedPlayer> / <HlsSyncedPlayer>
  const endRef = useRef(null);
  const driftTimerRef = useRef(null); // pending "drift → lock" settle timer (see onDrift)

  const [me, setMe] = useState(null);
  const [connected, setConnected] = useState(true);
  // "lock" | "drift" | "off" for the strip's SYNC word. Starts "off": the strip
  // only renders after a successful join (which needs a connected socket), and
  // the socket-listener effect below evaluates the current connection state
  // right after mount, so "lock" appears before the strip is ever visible.
  const [syncState, setSyncState] = useState("off");
  const [error, setError] = useState("");
  const [fatal, setFatal] = useState("");  // couldn't join at all
  const [room, setRoom] = useState(null);  // { code, you, video, stream }
  const [users, setUsers] = useState([]);
  const [items, setItems] = useState([]);
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState("");     // "code" | "link" — which copy affordance just succeeded
  const [copyFail, setCopyFail] = useState(""); // "code" | "link" — which copy affordance visibly failed
  const [changing, setChanging] = useState(false); // is the "change video" picker open
  const [switching, setSwitching] = useState(false); // a changeVideo is in flight
  const [sheetOpen, setSheetOpen] = useState(false); // mobile bottom sheet (step 10)

  useEffect(() => { setMe(loadOrCreateIdentity()); }, []);
  useEffect(() => {
    // step 11: gate smooth auto-scroll on prefers-reduced-motion (fall back to instant)
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    endRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  }, [items]);

  const applyJoined = (res) => {
    setRoom({ code: res.room, you: res.you, video: res.video, stream: res.stream });
    setUsers(res.users);
    setItems(res.history);
    setError("");
  };

  useEffect(() => {
    if (!me) return;
    let cancelled = false;
    const s = getSocket();

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onChat = (m) => setItems((prev) => [...prev, m]);
    const onPresence = ({ type, user, users }) => {
      setUsers(users);
      setItems((prev) => [...prev, { type: "event", id: uid(), text: `${user.name} ${type === "joined" ? "joined" : "left"}` }]);
    };
    const onVideoChanged = ({ video, stream, by }) => {
      setRoom((r) => r && { ...r, video, stream });
      setItems((prev) => [...prev, {
        type: "event", id: uid(),
        text: video.title ? `${by} changed the video to ${video.title}` : `${by} changed the video`,
      }]);
    };

    setConnected(s.connected);
    s.on("connect", onConnect);
    s.on("disconnect", onDisconnect);
    s.on("chat", onChat);
    s.on("presence", onPresence);
    s.on("video:changed", onVideoChanged);

    store.onRejoined = (res) => {
      if (res) {
        applyJoined(res);
        playerApiRef.current?.applyState(res.video, res.stream); // catch up with whatever the room did meanwhile
      } else {
        leaveRoom();
        setRoom(null);
        setFatal("The room closed while you were away.");
      }
    };

    joinRoom(code, me)
      .then((res) => { if (!cancelled) applyJoined(res); })
      .catch((err) => { if (!cancelled) setFatal(err.message); });

    return () => {
      cancelled = true;
      s.off("connect", onConnect);
      s.off("disconnect", onDisconnect);
      s.off("chat", onChat);
      s.off("presence", onPresence);
      s.off("video:changed", onVideoChanged);
    };
  }, [me, code]);

  // Sync strip state machine. Listeners attach to the store.socket instance
  // directly (lib/ untouched):
  //   connect           → "lock" (clock re-measured on reconnect) unless a
  //                       drift correction is still in its settle window
  //   disconnect /
  //   reconnect_failed /
  //   connect_error     → "off"
  // The initial evaluation covers cases where the socket is ALREADY connected
  // and no future "connect" event will fire (navigating /roomA → /roomB reuses
  // this component; store.socket persists). Cleanups are strict-mode safe.
  useEffect(() => {
    if (!me) return;
    const s = getSocket();

    const toOff = () => {
      clearTimeout(driftTimerRef.current);
      driftTimerRef.current = null;
      setSyncState("off");
    };
    const toLock = () => setSyncState((prev) => (prev === "drift" ? "drift" : "lock"));

    s.on("connect", toLock);
    s.on("disconnect", toOff);
    s.on("reconnect_failed", toOff);
    s.on("connect_error", toOff);

    setSyncState((prev) => (prev === "drift" ? "drift" : s.connected ? "lock" : "off"));

    return () => {
      s.off("connect", toLock);
      s.off("disconnect", toOff);
      s.off("reconnect_failed", toOff);
      s.off("connect_error", toOff);
      clearTimeout(driftTimerRef.current);
      driftTimerRef.current = null;
    };
  }, [me, code]);

  // Leaving the page by any means other than client navigation (tab close) is handled by the server on disconnect.
  // Navigating away inside the app: the lobby calls leaveRoom() when it mounts.

  const describe = (action, time) =>
    action === "play" ? `played at ${fmt(time)}`
    : action === "pause" ? `paused at ${fmt(time)}`
    : `skipped to ${fmt(time)}`;

  const addEvent = (text) => setItems((prev) => [...prev, { type: "event", id: uid(), text }]);

  // Someone else played, paused or skipped.
  const onRemote = (s) => {
    if (!s.by) return;
    addEvent(`${s.by} ${describe(s.action, s.time)}`);
  };

  // You played, paused or skipped.
  const onLocal = ({ action, time }) => addEvent(`You ${describe(action, time)}`);

  // A player just corrected real playback drift (>2s off the shared position).
  // Both players only fire this from branches that require actual playback
  // (shared state playing + player PLAYING / not paused + ready), so a paused
  // or unloaded video never raises "drift" — no extra guard needed here.
  // "drift" settles back to "lock" after 3s; that matches the players' own
  // 3s post-correction cooldown (cooldownUntil = now + 3000), so repeated
  // corrections simply extend the window. Disconnect/unmount cancels it.
  const onDrift = () => {
    setSyncState("drift");
    clearTimeout(driftTimerRef.current);
    driftTimerRef.current = setTimeout(() => {
      driftTimerRef.current = null;
      setSyncState((prev) => (prev === "drift" ? "lock" : prev));
    }, 3000);
  };

  const send = (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !connected) return;
    setError("");
    store.socket.timeout(5000).emit("chat", text, (err, res) => {
      if (err) setError("Message not delivered.");
      else if (!res.ok && res.error) setError(res.error);
    });
    setDraft("");
  };

  const submitVideo = async (source) => {
    setError("");
    setSwitching(true);
    try {
      await changeVideo(source);
      setChanging(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSwitching(false);
    }
  };

  const leave = () => {
    setRoom(null);   // unmount the player first, so it never sees a null socket
    leaveRoom();
    router.push("/");
  };

  // roomCss must be mounted on EVERY branch — the fatal/joining branches render
  // outside the normal room layout, and only one branch renders at a time.
  const roomStyle = <style>{roomCss}</style>;

  if (fatal || !store.socket) {
    return (
      <main className="shell">
        {roomStyle}
        <section className="lobby card">
          <h1><b>me&you</b><i>tube</i></h1>
          <p role="alert" className="error">{fatal}</p>
          <Link href="/"><button className="primary">Back to home</button></Link>
        </section>
      </main>
    );
  }

  if (!room) {
    return (
      <main className="shell">
        {roomStyle}
        <section className="lobby card">
          <h1><b>me&you</b><i>tube</i></h1>
          <p className="lede">Joining room <b>{code}</b>…</p>
        </section>
      </main>
    );
  }

  const v = room.video;

  // Both copy affordances write the invite link (locked step-6 behavior; the
  // transponder button replaces the old "copy room code"). The write is awaited
  // and caught — and the API's existence is checked — so a failure always shows
  // a visible "Copy failed" state, never a silent one.
  const copyInvite = async (what) => {
    const link = `${window.location.origin}/${encodeURIComponent(room.code)}`;
    try {
      if (!navigator.clipboard) throw new Error("clipboard unavailable");
      await navigator.clipboard.writeText(link);
      setCopied(what);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      setCopied("");
      setCopyFail(what);
      setTimeout(() => setCopyFail(""), 2500);
    }
  };

  return (
    <main className="shell">
      {roomStyle}
      <div className="room">
        <header className="topbar card brackets" aria-label="Room topbar">
          <div className="strip" role="status">
            <span className="livedot" aria-hidden="true" />
            <button
              type="button"
              className="code"
              title="Copy invite link"
              onClick={() => copyInvite("code")}
            >
              {copied === "code" ? "Copied!" : copyFail === "code" ? "Copy failed" : room.code}
            </button>
            {/* only the SYNC state word is dynamic (MEM 3 / T+1:23 stay decorative);
                one .data span so the strip's flex gap/layout is unchanged */}
            <span className="data">MEM 3 · SYNC {SYNC_LABEL[syncState]} · T+1:23</span>
            <ThemeToggle />
          </div>
          <nav className="actions" aria-label="Room actions">
            <button
              type="button"
              aria-expanded={changing}
              aria-controls="change-video-panel"
              onClick={() => setChanging((c) => !c)}
            >
              Change video
            </button>
            <button type="button" onClick={() => copyInvite("link")}>
              {copied === "link" ? "Copied!" : copyFail === "link" ? "Copy failed" : "Copy invite link"}
            </button>
            <button type="button" onClick={leave}>Leave</button>
          </nav>
          <div className="sourcepanel" id="change-video-panel">
            {changing && <SourcePicker onSubmit={submitVideo} busy={switching} submitLabel="Switch" />}
          </div>
        </header>

        <div className="stage brackets" role="group" aria-label="Player">
          {v.kind === "plex" ? (
            <HlsSyncedPlayer
              key={`${v.id}:${v.rev}`}
              room={room.code}
              initial={v}
              initialStream={room.stream}
              socket={store.socket}
              clockRef={store.clock}
              apiRef={playerApiRef}
              onRemote={onRemote}
              onDrift={onDrift}
            />
          ) : (
            <SyncedPlayer
              key={`${v.id}:${v.rev}`}
              videoId={v.id}
              initial={v}
              socket={store.socket}
              clockRef={store.clock}
              apiRef={playerApiRef}
              onRemote={onRemote}
              onLocal={onLocal}
              onDrift={onDrift}
            />
          )}
          <div className="glow" aria-hidden="true" />
          <div className="stagebody">
            {/* decorative per the locked design — the apiRef exposes no play/pause,
                so this button is intentionally NOT wired to playback (players keep
                their native controls) */}
            <button className="playbtn" type="button" aria-label="Play video">
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.6v10.8l9.2-5.4z" /></svg>
            </button>
            <div className="scrub" aria-hidden="true"><i /><em /></div>
            <div className="ticks" aria-hidden="true">
              {TICK_HEIGHTS.map((h, i) => <i key={i} style={{ "--h": `${h}px` }} />)}
            </div>
          </div>
          <div className="stagefoot">
            <b>{v.title || "Video"}</b>
            <span className="time">T+1:23 / 3:32</span>
          </div>
        </div>

        <aside
          className="sidebar card"
          id="room-sidebar"
          aria-label="Sidebar"
          data-open={sheetOpen ? "true" : "false"}
        >
          {/* sheet grabber (step 10) — the only sheet handle; display:none on
              desktop (see .grabber base rule), flex inside the 900px query */}
          <button
            type="button"
            className="grabber"
            aria-label={sheetOpen ? "Collapse chat panel" : "Expand chat panel"}
            aria-expanded={sheetOpen}
            aria-controls="room-sidebar"
            onClick={() => setSheetOpen((o) => !o)}
          />
          {!connected && <p className="banner" role="status">Connection lost. Reconnecting…</p>}

          <p className="sidehead">People</p>
          <ul className="people" role="list">
            {users.map((u) => (
              <li key={u.id} className="chip" style={{ "--c": u.color || tint(u.id) }}>
                <i className="dot" aria-hidden="true" />
                {u.name}{u.id === room.you.id ? " (you)" : ""}
              </li>
            ))}
          </ul>

          <p className="sidehead">Chat <span className="cnt">{items.length}</span></p>
          <ol className="log" aria-live="polite">
            {items.length === 0 && <li className="empty">It’s quiet. Say something to start the conversation.</li>}
            {items.map((m) =>
              m.type === "event" ? (
                <li key={m.id} className="event">{m.text}</li>
              ) : (
                <li key={m.id} className={`msg ${m.from.id === room.you.id ? "mine" : ""}`}>
                  <div className="meta">
                    <b style={{ "--c": m.from.color || tint(m.from.id) }}>{m.from.name}</b>
                    <time>{time(m.ts)}</time>
                  </div>
                  <p>{m.text}</p>
                </li>
              )
            )}
          </ol>
          {/* scroll anchor — OUTSIDE the <ol> so the list itself never auto-scrolls
              internally; the effect scrolls this anchor into view on new items */}
          <div ref={endRef} />

          {error && <p role="alert" className="error pad">{error}</p>}

          <form onSubmit={send} className="composer">
            <input aria-label="Message" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1000} placeholder="Write a message" autoComplete="off" />
            <button className="primary" disabled={!draft.trim() || !connected}>Send</button>
          </form>
        </aside>
      </div>
    </main>
  );
}

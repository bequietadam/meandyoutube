"use client";

import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import SyncedPlayer from "../components/SyncedPlayer.jsx";
import { parseVideoId } from "../lib/youtube.js";
import { loadOrCreateIdentity } from "../lib/identity.js";

// Same-origin by default. Set NEXT_PUBLIC_SOCKET_URL to use a different server.
const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || undefined;

// Stable hue per user id so each person gets their own colour.
const hue = (id) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const tint = (id) => `hsl(${hue(id)} 55% 38%)`;
const time = (ts) => new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const fmt = (t) => {
  t = Math.max(0, Math.floor(t));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s).padStart(2, "0")}`;
};

// Measure the offset between this device's clock and the server's (best of a few pings).
async function syncClock(socket, clockRef) {
  let best = null;
  for (let i = 0; i < 4; i++) {
    try {
      const t0 = Date.now();
      const serverTime = await socket.timeout(3000).emitWithAck("clock");
      const rtt = Date.now() - t0;
      if (!best || rtt < best.rtt) best = { rtt, offset: serverTime - (t0 + rtt / 2) };
    } catch { break; }
  }
  if (best) clockRef.current.offset = best.offset;
}

export default function Page() {
  const socketRef = useRef(null);
  const readyRef = useRef(null);            // resolves once connected and the clock is measured
  const clockRef = useRef({ offset: 0 });   // serverTime ≈ Date.now() + offset
  const playerApiRef = useRef(null);        // set by <SyncedPlayer>
  const sessionRef = useRef(null);          // { code, name, userId, color }, used to rejoin after a reconnect
  const endRef = useRef(null);

  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(false);
  const [me, setMe] = useState(null);       // auto-generated identity { id, name, color }
  const [video, setVideo] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [room, setRoom] = useState(null); // { code, you, videoId, initial }
  const [users, setUsers] = useState([]);
  const [items, setItems] = useState([]); // chat messages + events
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [items]);
  useEffect(() => () => socketRef.current?.disconnect(), []);
  // Client-only: load or create the persistent anonymous identity after mount.
  useEffect(() => { setMe(loadOrCreateIdentity()); }, []);
  useEffect(() => {
    // Invite links look like /?room=amber-fox-42
    const r = new URLSearchParams(window.location.search).get("room");
    if (r) setCode(r);
  }, []);

  const reset = () => {
    sessionRef.current = null;
    setRoom(null); setUsers([]); setItems([]); setBusy(false);
  };

  const applyJoined = (res, displayName, color) => {
    sessionRef.current = { code: res.room, name: displayName, userId: res.you.id, color };
    setRoom({ code: res.room, you: res.you, videoId: res.video.id, initial: res.video });
    setUsers(res.users);
    setItems(res.history);
    setError("");
    setBusy(false);
  };

  function getSocket() {
    if (socketRef.current) return socketRef.current;

    const s = io(SOCKET_URL, { transports: ["websocket"] });
    socketRef.current = s;

    readyRef.current = new Promise((resolve) => {
      s.on("connect", async () => {
        setConnected(true);
        await syncClock(s, clockRef);
        resolve();
        // After a dropped connection Socket.IO reconnects by itself; put us back in our room.
        const sess = sessionRef.current;
        if (!sess) return;
        s.emit("room:join", { room: sess.code, name: sess.name, color: sess.color, userId: sess.userId }, (res) => {
          if (res?.ok) {
            applyJoined(res, sess.name, sess.color);
            playerApiRef.current?.applyState(res.video); // catch up with whatever the room did meanwhile
          } else {
            reset();
            setError("The room closed while you were away.");
          }
        });
      });
    });

    s.on("disconnect", () => setConnected(false));
    s.on("connect_error", () => {
      if (sessionRef.current) return; // already in a room: keep retrying quietly
      s.disconnect();
      if (socketRef.current === s) socketRef.current = null;
      setBusy(false);
      setError("Can’t reach the server. Check that it’s running.");
    });

    s.on("chat", (m) => setItems((prev) => [...prev, m]));
    s.on("presence", ({ type, user, users }) => {
      setUsers(users);
      setItems((prev) => [...prev, { type: "event", id: uid(), text: `${user.name} ${type === "joined" ? "joined" : "left"}` }]);
    });

    return s;
  }

  const enterRoom = async (event, payload) => {
    setError("");
    setBusy(true);
    const s = getSocket();
    await readyRef.current;
    // timeout() makes the ack fail instead of hanging if the server can't be reached
    s.timeout(8000).emit(event, payload, (err, res) => {
      if (err) { setBusy(false); return setError("The server didn’t respond. Try again."); }
      if (!res.ok) { setBusy(false); return setError(res.error); }
      applyJoined(res, payload.name, payload.color);
    });
  };

  const create = () => {
    const id = parseVideoId(video);
    if (!id) return setError("That doesn’t look like a YouTube link or video ID.");
    enterRoom("room:create", { name: me.name, color: me.color, video: id });
  };
  const join = (e) => {
    e.preventDefault();
    if (code.trim() && me) enterRoom("room:join", { room: code, name: me.name, color: me.color });
  };

  // Called when someone else plays, pauses or skips.
  const onRemote = (s) => {
    if (!s.by) return;
    const text =
      s.action === "play" ? `${s.by} played at ${fmt(s.time)}`
      : s.action === "pause" ? `${s.by} paused at ${fmt(s.time)}`
      : `${s.by} skipped to ${fmt(s.time)}`;
    setItems((prev) => [...prev, { type: "event", id: uid(), text }]);
  };

  const send = (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !connected) return;
    setError("");
    socketRef.current.timeout(5000).emit("chat", text, (err, res) => {
      if (err) setError("Message not delivered.");
      else if (!res.ok && res.error) setError(res.error);
    });
    setDraft("");
  };

  const leave = () => {
    socketRef.current?.emit("room:leave");
    socketRef.current?.disconnect();
    socketRef.current = null;
    setConnected(false);
    reset();
  };

  const copy = (what, text) => {
    navigator.clipboard?.writeText(text);
    setCopied(what);
    setTimeout(() => setCopied(""), 1500);
  };

  if (!room) {
    return (
      <main className="shell">
        <section className="lobby card">
          <h1><b>me&you</b><i>tube</i></h1>
          <p className="lede">Paste a YouTube link, share the room code, and watch in sync. No accounts. Rooms disappear when everyone leaves.</p>

          {me && (
            <p>You are: <b style={{ color: me.color }}>{me.name}</b></p>
          )}

          <label className="field">
            <span>YouTube link or video ID</span>
            <input value={video} onChange={(e) => setVideo(e.target.value)} placeholder="https://youtu.be/dQw4w9WgXcQ" autoComplete="off" spellCheck={false} />
          </label>

          <button className="primary" onClick={create} disabled={busy || !video.trim() || !me}>Create a room</button>

          <div className="or">or join one</div>

          <form onSubmit={join} className="joinrow">
            <input aria-label="Room code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="amber-fox-42" autoComplete="off" spellCheck={false} />
            <button disabled={busy || !code.trim() || !me}>Join</button>
          </form>

          {error && <p role="alert" className="error">{error}</p>}
        </section>
      </main>
    );
  }

  return (
    <main className="shell">
      <div className="room">
        <header className="topbar card">
          <div className="info">
            <button className="code" title="Copy room code" onClick={() => copy("code", room.code)}>
              {copied === "code" ? "Copied!" : room.code}
            </button>
            <small>Anyone in the room can play, pause and skip for everyone.</small>
          </div>
          <div className="actions">
            <button onClick={() => copy("link", `${window.location.origin}/?room=${room.code}`)}>
              {copied === "link" ? "Copied!" : "Copy invite link"}
            </button>
            <button onClick={leave}>Leave</button>
          </div>
        </header>

        <div className="stage card">
          <SyncedPlayer
            key={room.videoId}
            videoId={room.videoId}
            initial={room.initial}
            socket={socketRef.current}
            clockRef={clockRef}
            apiRef={playerApiRef}
            onRemote={onRemote}
          />
        </div>

        <aside className="sidebar card">
          {!connected && <p className="banner" role="status">Connection lost. Reconnecting…</p>}

          <div className="people" aria-label="People in this room">
            {users.map((u) => (
              <span key={u.id} className="chip" style={{ "--c": u.color || tint(u.id) }}>
                {u.name}{u.id === room.you.id ? " (you)" : ""}
              </span>
            ))}
          </div>

          <ol className="log" aria-live="polite">
            {items.length === 0 && <li className="empty">It’s quiet. Say something to start the conversation.</li>}
            {items.map((m) =>
              m.type === "event" ? (
                <li key={m.id} className="event">{m.text}</li>
              ) : (
                <li key={m.id} className={`msg ${m.from.id === room.you.id ? "mine" : ""}`}>
                  <div className="meta">
                    <b style={{ color: m.from.color || tint(m.from.id) }}>{m.from.name}</b>
                    <time>{time(m.ts)}</time>
                  </div>
                  <p>{m.text}</p>
                </li>
              )
            )}
            <div ref={endRef} />
          </ol>

          {error && <p role="alert" className="error pad">{error}</p>}

          <form onSubmit={send} className="composer">
            <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1000} placeholder="Write a message" autoComplete="off" />
            <button className="primary" disabled={!draft.trim() || !connected}>Send</button>
          </form>
        </aside>
      </div>
    </main>
  );
}

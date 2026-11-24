"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import SyncedPlayer from "../../components/SyncedPlayer.jsx";
import HlsSyncedPlayer from "../../components/HlsSyncedPlayer.jsx";
import { loadOrCreateIdentity } from "../../lib/identity.js";
import { parseVideoId } from "../../lib/youtube.js";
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

export default function RoomPage() {
  const router = useRouter();
  const params = useParams();
  const code = decodeURIComponent(params.code);

  const playerApiRef = useRef(null); // set by <SyncedPlayer> / <HlsSyncedPlayer>
  const endRef = useRef(null);

  const [me, setMe] = useState(null);
  const [connected, setConnected] = useState(true);
  const [error, setError] = useState("");
  const [fatal, setFatal] = useState("");  // couldn't join at all
  const [room, setRoom] = useState(null);  // { code, you, video, stream }
  const [users, setUsers] = useState([]);
  const [items, setItems] = useState([]);
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState("");
  const [changing, setChanging] = useState(false); // is the "change video" input open
  const [newVideo, setNewVideo] = useState("");

  useEffect(() => { setMe(loadOrCreateIdentity()); }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [items]);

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
      setItems((prev) => [...prev, { type: "event", id: uid(), text: `${by} changed the video` }]);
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

  const submitVideo = async (e) => {
    e.preventDefault();
    const id = parseVideoId(newVideo);
    if (!id) return setError("That doesn’t look like a YouTube link or video ID.");
    setError("");
    try {
      await changeVideo(id);
      setNewVideo("");
      setChanging(false);
    } catch (err) {
      setError(err.message);
    }
  };

  const leave = () => {
    setRoom(null);   // unmount the player first, so it never sees a null socket
    leaveRoom();
    router.push("/");
  };

  const copy = (what, text) => {
    navigator.clipboard?.writeText(text);
    setCopied(what);
    setTimeout(() => setCopied(""), 1500);
  };

  if (fatal || !store.socket) {
    return (
      <main className="shell">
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
        <section className="lobby card">
          <h1><b>me&you</b><i>tube</i></h1>
          <p className="lede">Joining room <b>{code}</b>…</p>
        </section>
      </main>
    );
  }

  const v = room.video;

  return (
    <main className="shell">
      <div className="room">
        <header className="topbar card">
          <div className="info">
            {!changing ? <>
            <button className="code" title="Copy room code" onClick={() => copy("code", room.code)}>
              {copied === "code" ? "Copied!" : room.code}
            </button>
            <small>Anyone in the room can play, pause and skip for everyone.</small>
            </> : (
            <form onSubmit={submitVideo} className="joinrow card">
              <input
                aria-label="New YouTube link"
                value={newVideo}
                onChange={(e) => setNewVideo(e.target.value)}
                placeholder="https://youtu.be/dQw4w9WgXcQ"
                autoComplete="off"
                spellCheck={false}
                autoFocus
              />
              <button className="primary" disabled={!newVideo.trim()}>Switch</button>
            </form>
          )}
          </div>
          <div className="actions">
            <button onClick={() => setChanging((v) => !v)}>Change video</button>
            <button onClick={() => copy("link", `${window.location.origin}/${encodeURIComponent(room.code)}`)}>
              {copied === "link" ? "Copied!" : "Copy invite link"}
            </button>
            <button onClick={leave}>Leave</button>
          </div>
        </header>

        <div className="stage card">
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
            />
          )}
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

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { parseVideoId } from "../lib/youtube.js";
import { loadOrCreateIdentity } from "../lib/identity.js";
import { createRoom, leaveRoom } from "../lib/roomClient.js";

export default function Home() {
  const router = useRouter();
  const [me, setMe] = useState(null);
  const [video, setVideo] = useState("");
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

  const create = async () => {
    const id = parseVideoId(video);
    if (!id) return setError("That doesn’t look like a YouTube link or video ID.");
    setError("");
    setBusy(true);
    try {
      const res = await createRoom(me, id);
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
      <section className="lobby card">
        <h1><b>me&you</b><i>tube</i></h1>
        <p className="lede">Paste a YouTube link, share the room code, and watch in sync. No accounts. Rooms disappear when everyone leaves.</p>

        {me && <p>You are: <b style={{ color: me.color }}>{me.name}</b></p>}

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

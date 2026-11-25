"use client";

import { useState } from "react";
import { parseVideoId } from "../lib/youtube.js";
import { parsePlexItem } from "../lib/plex-parse.js";

// Shared by the lobby (create) and the room page (change video).
// Emits { source: { kind: "youtube"|"plex", input } } where `input` is the
// raw user text — the server's buildVideo runs parseVideoId/parsePlexItem on it.
export default function SourcePicker({ onSubmit, busy = false, submitLabel = "Create a room" }) {
  const [mode, setMode] = useState("youtube");
  const [youtube, setYoutube] = useState("");
  const [plexLink, setPlexLink] = useState("");
  const [error, setError] = useState("");

  const submit = () => {
    if (mode === "youtube") {
      if (!parseVideoId(youtube)) return setError("That doesn’t look like a YouTube link or video ID.");
      setError("");
      onSubmit({ source: { kind: "youtube", input: youtube } });
    } else {
      if (!parsePlexItem(plexLink)) return setError("That doesn’t look like a Plex link, metadata path, or ID.");
      setError("");
      onSubmit({ source: { kind: "plex", input: plexLink } });
    }
  };

  const switchMode = (m) => {
    setMode(m);
    setError("");
  };

  return (
    <>
      <div className="source-toggle">
        <button type="button" className={mode === "youtube" ? "active" : ""} onClick={() => switchMode("youtube")}>YouTube</button>
        <button type="button" className={mode === "plex" ? "active" : ""} onClick={() => switchMode("plex")}>Plex</button>
      </div>

      {mode === "youtube" ? (
        <label className="field">
          <span>YouTube link or video ID</span>
          <input value={youtube} onChange={(e) => setYoutube(e.target.value)} placeholder="https://youtu.be/dQw4w9WgXcQ" autoComplete="off" spellCheck={false} />
        </label>
      ) : (
        <label className="field">
          <span>Plex link, ID, or metadata path</span>
          <input value={plexLink} onChange={(e) => setPlexLink(e.target.value)} placeholder="12345" autoComplete="off" spellCheck={false} />
        </label>
      )}

      <button className="primary" onClick={submit} disabled={busy}>{submitLabel}</button>

      {error && <p role="alert" className="error">{error}</p>}
    </>
  );
}

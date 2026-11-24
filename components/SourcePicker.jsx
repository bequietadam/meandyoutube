"use client";

import { useEffect, useRef, useState } from "react";
import { parseVideoId } from "../lib/youtube.js";
import { parsePlexItem } from "../lib/plex-parse.js";
import { searchPlex, store } from "../lib/roomClient.js";

// Shared by the lobby (create) and the room page (change video).
// Emits { source: { kind: "youtube"|"plex", input }, hostPassword } where `input` is the
// raw user text — the server's buildVideo runs parseVideoId/parsePlexItem on it.
export default function SourcePicker({ onSubmit, busy = false, submitLabel = "Create a room", defaultHostPassword = null }) {
  const [mode, setMode] = useState("youtube");
  const [youtube, setYoutube] = useState("");
  const [plexLink, setPlexLink] = useState("");
  const [password, setPassword] = useState(defaultHostPassword ?? "");
  const [q, setQ] = useState("");
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const searchSeq = useRef(0);

  // 300 ms-debounced Plex search. searchPlex sends store.hostPassword as the
  // x-host-password header, so sync that in-memory field with the typed one first.
  useEffect(() => {
    if (mode !== "plex" || !q.trim()) {
      setResults(null);
      setSearching(false);
      return;
    }
    const query = q.trim();
    const seq = ++searchSeq.current;
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        store.hostPassword = password;
        const items = await searchPlex(query);
        if (seq === searchSeq.current) {
          setResults(items);
          setError("");
        }
      } catch (err) {
        if (seq === searchSeq.current) {
          setResults(null);
          setError(err.message); // e.g. "Wrong host password." (401) / "Plex isn’t configured…" (503)
        }
      } finally {
        if (seq === searchSeq.current) setSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [q, password, mode]);

  const select = (item) => {
    const id = item?.id ?? item?.key;
    if (id == null) return;
    setPlexLink(String(id)); // parsePlexItem accepts a bare id
    setQ("");
    setResults(null);
    setError("");
  };

  const submit = () => {
    if (mode === "youtube") {
      if (!parseVideoId(youtube)) return setError("That doesn’t look like a YouTube link or video ID.");
      setError("");
      onSubmit({ source: { kind: "youtube", input: youtube }, hostPassword: null });
    } else {
      if (!password.trim()) return setError("Enter the host password.");
      if (!parsePlexItem(plexLink)) return setError("That doesn’t look like a Plex link, metadata path, or ID.");
      setError("");
      onSubmit({ source: { kind: "plex", input: plexLink }, hostPassword: password });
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
        <>
          <label className="field">
            <span>Host password</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••" autoComplete="off" spellCheck={false} />
          </label>

          <label className="field">
            <span>Plex link, ID, or metadata path</span>
            <input value={plexLink} onChange={(e) => setPlexLink(e.target.value)} placeholder="12345" autoComplete="off" spellCheck={false} />
          </label>

          <label className="field">
            <span>…or search</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search titles" autoComplete="off" spellCheck={false} />
          </label>

          {searching && <p>Searching…</p>}
          {results && results.length > 0 && (
            <ul className="search-results">
              {results.map((item, i) => (
                <li key={item?.id ?? item?.key ?? i}>
                  <button type="button" onClick={() => select(item)}>
                    {item?.title ?? item?.name ?? "Untitled"}{item?.type ? ` · ${item.type}` : ""}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <button className="primary" onClick={submit} disabled={busy}>{submitLabel}</button>

      {error && <p role="alert" className="error">{error}</p>}
    </>
  );
}

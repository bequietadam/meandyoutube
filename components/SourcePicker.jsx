"use client";

import { useState } from "react";

// Shared by the lobby (create) and the room page (change video).
// Emits the raw user string as-is — the server's buildVideo resolves it.
export default function SourcePicker({ onSubmit, busy = false, submitLabel = "Create a room" }) {
  const [source, setSource] = useState("");

  const submit = () => {
    const value = source.trim();
    if (!value) return;
    onSubmit(value);
  };

  return (
    <>
      <label className="field">
        <span>YouTube link or video ID</span>
        <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="https://youtu.be/dQw4w9WgXcQ" autoComplete="off" spellCheck={false} />
      </label>

      <button className="primary" onClick={submit} disabled={busy}>{submitLabel}</button>
    </>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";

const MAX_FATAL_RETRIES = 3;

// Where the Socket.IO server lives; empty base → same-origin (local single-server mode).
const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || undefined;
const PLEX_BASE = SOCKET_URL ? new URL(SOCKET_URL).origin : "";

/**
 * An HLS (Plex transcode) player kept in sync with the room. Same idea as SyncedPlayer:
 *
 * `shared` is this client's copy of the room's playback state, in MOVIE time:
 * "the movie was at `time` seconds at server time `at`, and is/isn't playing".
 *
 * The transcode may start part-way into the movie (`stream.offset`), so:
 *     video.currentTime = moviePosition - stream.offset
 *
 *  - remote update arrives   -> overwrite `shared`, move the <video> to match
 *  - user presses play/pause -> <video> play/pause events, tell the server
 *  - user scrubs             -> <video> seeked event, tell the server
 *  - drift / buffering lag   -> polling nudges the video back to the group's position
 *  - stream:restart          -> swap the HLS source (new epoch/offset), then apply the state it carries
 * `ignoreUntil` stops the events caused by our own currentTime/play()/pause() calls being
 * mistaken for the user.
 */
export default function HlsSyncedPlayer({ room, initial, initialStream, socket, clockRef, apiRef, onRemote, onDrift }) {
  const hostRef = useRef(null);
  const onRemoteRef = useRef(onRemote);
  const onDriftRef = useRef(onDrift); // optional UI signal, fired when poll() corrects real playback drift
  const [needsTap, setNeedsTap] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => { onRemoteRef.current = onRemote; onDriftRef.current = onDrift; });

  useEffect(() => {
    let disposed = false;
    let HlsLib = null;
    let hls = null;
    let pollTimer = null, pauseTimer = null, staleTimer = null;
    let ignoreUntil = 0, cooldownUntil = 0;
    let fatalRetries = 0;

    const video = document.createElement("video");
    video.controls = true;
    video.playsInline = true;
    video.preload = "auto";
    hostRef.current.replaceChildren(video);

    // Where the current transcode starts, and which restart generation it is.
    const stream = { epoch: initialStream?.epoch ?? 0, offset: initialStream?.offset ?? 0 };

    const shared = { playing: !!initial.playing, time: initial.time || 0, at: initial.at };
    const serverNow = () => Date.now() + clockRef.current.offset;
    const position = () => (shared.playing ? shared.time + (serverNow() - shared.at) / 1000 : shared.time); // movie time
    const moviePos = () => stream.offset + video.currentTime;

    const emit = (playing, time) => {
      shared.playing = playing; shared.time = time; shared.at = serverNow();
      socket.emit("player:update", { playing, time });
    };

    const startPlayback = () => {
      const p = video.play();
      if (p?.then) {
        p.then(() => setNeedsTap(false)).catch((e) => {
          if (e?.name === "NotAllowedError") setNeedsTap(true); // browser refused to autoplay
        });
      }
    };

    // Move the real <video> to the shared state.
    const apply = (s) => {
      if (s) { shared.playing = s.playing; shared.time = s.time; shared.at = s.at; }
      if (video.readyState < 1) return; // metadata not loaded yet; loadedmetadata applies `shared`
      const max = Number.isFinite(video.duration) ? video.duration : Infinity;
      const target = Math.min(Math.max(position() - stream.offset, 0), max);
      ignoreUntil = Date.now() + 1200;
      cooldownUntil = Date.now() + 2500;
      if (Math.abs(video.currentTime - target) > 0.4) video.currentTime = target;
      if (shared.playing) startPlayback();
      else video.pause();
    };

    const url = () => `${PLEX_BASE}/plex/${encodeURIComponent(room)}/${stream.epoch}/index.m3u8`;

    const destroyHls = () => { if (hls) { hls.destroy(); hls = null; } };

    const onHlsError = (_evt, data) => {
      if (!data.fatal) return;
      if (data.response?.code === 410) {
        // Outdated epoch: the server is about to send (or already sent) stream:restart. Wait for it.
        destroyHls();
        clearTimeout(staleTimer);
        staleTimer = setTimeout(() => {
          if (!disposed) { setLoading(false); setError("The stream changed. Try refreshing the page."); }
        }, 8000);
        return;
      }
      if (++fatalRetries > MAX_FATAL_RETRIES) {
        destroyHls();
        setLoading(false);
        setError("The stream stopped working. Try refreshing the page.");
        return;
      }
      if (data.type === HlsLib.ErrorTypes.NETWORK_ERROR) hls.startLoad();
      else if (data.type === HlsLib.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
      else load();
    };

    // (Re)load the HLS source for the current epoch/offset.
    const load = () => {
      destroyHls();
      setLoading(true);
      setError("");
      ignoreUntil = Date.now() + 3000;
      if (HlsLib.isSupported()) {
        hls = new HlsLib({ enableWorker: true });
        hls.on(HlsLib.Events.ERROR, onHlsError);
        hls.loadSource(url());
        hls.attachMedia(video);
      } else {
        video.src = url(); // native HLS (iOS Safari)
      }
    };

    // A new transcode started (a seek the old one couldn't serve): swap the source.
    const swapStream = (next, state) => {
      clearTimeout(staleTimer);
      stream.epoch = next.epoch;
      stream.offset = next.offset;
      fatalRetries = 0;
      if (state) { shared.playing = state.playing; shared.time = state.time; shared.at = state.at; }
      load();
    };

    apiRef.current = {
      // Used by the room page after a reconnect: `v` is the room's video state, `st` the stream.
      applyState: (v, st) => {
        if (st && st.epoch !== stream.epoch) swapStream(st, v);
        else apply(v);
      },
      resume: () => { setNeedsTap(false); apply(); },
    };

    const onRemoteState = (s) => {
      apply(s);
      onRemoteRef.current?.(s);
    };
    const onRestart = ({ epoch, offset, state } = {}) => {
      if (!Number.isFinite(epoch) || epoch <= stream.epoch) return; // stale or duplicate
      swapStream({ epoch, offset }, state);
      if (state?.by) onRemoteRef.current?.(state); // chat event line; the server leaves `by` out for the sender
    };
    socket.on("player:state", onRemoteState);
    socket.on("stream:restart", onRestart);

    // ---- <video> events: detect what the user does -------------------------------------------
    const on = (name, fn) => video.addEventListener(name, fn);

    on("loadedmetadata", () => apply());
    on("canplay", () => setLoading(false));
    on("playing", () => { fatalRetries = 0; setNeedsTap(false); setLoading(false); });

    on("play", () => {
      clearTimeout(pauseTimer);
      if (Date.now() < ignoreUntil) return;
      if (!shared.playing) emit(true, moviePos()); // user pressed play
    });

    on("pause", () => {
      if (video.ended || Date.now() < ignoreUntil) return;
      // Some browsers flash a pause while seeking, so wait a moment before calling it real.
      clearTimeout(pauseTimer);
      pauseTimer = setTimeout(() => {
        if (disposed || Date.now() < ignoreUntil) return;
        if (video.paused && !video.ended && shared.playing) emit(false, moviePos()); // user paused
      }, 150);
    });

    on("seeked", () => {
      if (Date.now() < ignoreUntil) return;
      const pos = moviePos();
      if (Math.abs(pos - position()) > 0.75) emit(shared.playing, pos); // user scrubbed
    });

    on("ended", () => {
      if (shared.playing) emit(false, stream.offset + video.duration);
    });

    // Runs every 500ms: drift correction only (user actions come from events above).
    const poll = () => {
      const now = Date.now();
      if (!shared.playing || video.paused || video.readyState < 3 || now < cooldownUntil) return;
      const target = position() - stream.offset;
      if (Math.abs(video.currentTime - target) > 2) {
        ignoreUntil = now + 1000;
        cooldownUntil = now + 3000;
        video.currentTime = Math.max(0, target);
        onDriftRef.current?.(); // additive: lets the room page show SYNC DRIFT while this settles
      }
    };

    // hls.js is loaded on demand so YouTube-only visitors never download it.
    import("hls.js")
      .then((m) => {
        if (disposed) return;
        HlsLib = m.default;
        load();
        pollTimer = setInterval(poll, 500);
      })
      .catch(() => {
        if (!disposed) { setLoading(false); setError("Couldn’t load the video player."); }
      });

    return () => {
      disposed = true;
      clearInterval(pollTimer);
      clearTimeout(pauseTimer);
      clearTimeout(staleTimer);
      socket.off("player:state", onRemoteState);
      socket.off("stream:restart", onRestart);
      apiRef.current = null;
      destroyHls();
      try { video.pause(); video.removeAttribute("src"); video.load(); } catch {}
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room, socket]);

  return (
    <>
      <div ref={hostRef} className="host" />
      {loading && !error && <div className="stage-loading" role="status">Loading…</div>}
      {needsTap && (
        <button className="tap" onClick={() => apiRef.current?.resume()}>
          ▶ Tap to join the shared playback
        </button>
      )}
      {error && <p className="stage-error" role="alert">{error}</p>}
    </>
  );
}

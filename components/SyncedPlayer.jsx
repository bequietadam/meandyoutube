"use client";

import { useEffect, useRef, useState } from "react";

// ---- Load the YouTube IFrame API once -------------------------------------------------------
let ytPromise;
function loadYT() {
  if (ytPromise) return ytPromise;
  ytPromise = new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT); };
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    tag.onerror = () => { ytPromise = undefined; reject(new Error("YouTube API failed to load")); };
    document.head.appendChild(tag);
  });
  return ytPromise;
}

/**
 * A YouTube player kept in sync with the room.
 *
 * `shared` below is this client's copy of the room's playback state: "the video was at `time`
 * seconds at server time `at`, and is/isn't playing". Everything derives from it:
 *  - remote update arrives  -> overwrite `shared`, then move the real player to match
 *  - user presses play/pause -> overwrite `shared`, tell the server
 *  - user scrubs            -> detected by polling for a jump in currentTime, tell the server
 *  - drift / buffering lag  -> polling nudges the player back to the group's position
 * `ignoreUntil` stops the events caused by our own seekTo/playVideo calls being mistaken for the user.
 */
export default function SyncedPlayer({ videoId, initial, socket, clockRef, apiRef, onRemote, onLocal, onDrift }) {
  const hostRef = useRef(null);
  const onRemoteRef = useRef(onRemote);
  const onLocalRef = useRef(onLocal);
  const onDriftRef = useRef(onDrift); // optional UI signal, fired when poll() corrects real playback drift
  const [needsTap, setNeedsTap] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { onRemoteRef.current = onRemote; onLocalRef.current = onLocal; onDriftRef.current = onDrift; });

  useEffect(() => {
    let disposed = false;
    let YTNS = null;
    let instance = null; // YT.Player object (for destroy)
    let player = null;   // same object, set once the player is ready
    let pollTimer = null, pauseTimer = null, tapTimer = null;
    let ignoreUntil = 0, cooldownUntil = 0, lastTime = null, lastPoll = 0;

    const shared = { playing: !!initial.playing, time: initial.time || 0, at: initial.at };
    const serverNow = () => Date.now() + clockRef.current.offset;
    const position = () => (shared.playing ? shared.time + (serverNow() - shared.at) / 1000 : shared.time);

    const emit = (playing, time) => {
      const action = playing !== shared.playing ? (playing ? "play" : "pause") : "seek";
      shared.playing = playing; shared.time = time; shared.at = serverNow();
      socket.emit("player:update", { playing, time });
      onLocalRef.current?.({ action, time });
    };

    // If the browser refuses to autoplay, show a "tap to join" overlay.
    const watchForBlockedAutoplay = () => {
      clearTimeout(tapTimer);
      tapTimer = setTimeout(() => {
        if (disposed || !player || !shared.playing) return;
        const st = player.getPlayerState();
        if (st !== YTNS.PlayerState.PLAYING && st !== YTNS.PlayerState.BUFFERING) setNeedsTap(true);
      }, 2000);
    };

    // Move the real player to the shared state.
    const apply = (s) => {
      if (s) { shared.playing = s.playing; shared.time = s.time; shared.at = s.at; }
      if (!player) return; // not ready yet; onReady applies `shared`
      const pos = position();
      ignoreUntil = Date.now() + 1200;
      cooldownUntil = Date.now() + 2500;
      lastTime = null;
      if (Math.abs(player.getCurrentTime() - pos) > 0.4) player.seekTo(pos, true);
      if (shared.playing) { player.playVideo(); watchForBlockedAutoplay(); }
      else player.pauseVideo();
    };

    apiRef.current = {
      applyState: apply,
      resume: () => { setNeedsTap(false); apply(); },
    };

    const onRemoteState = (s) => {
      apply(s);
      onRemoteRef.current?.(s);
    };
    socket.on("player:state", onRemoteState);

    // Runs every 500ms: detect scrubbing, and correct drift.
    const poll = () => {
      if (!player) return;
      const now = Date.now();
      const cur = player.getCurrentTime();
      const st = player.getPlayerState();
      const prevT = lastTime, prevAt = lastPoll;
      lastTime = cur; lastPoll = now;
      if (now < ignoreUntil || prevT == null) return;

      const rate = player.getPlaybackRate?.() || 1;
      const expectedAdvance = st === YTNS.PlayerState.PLAYING ? ((now - prevAt) / 1000) * rate : 0;
      if (Math.abs(cur - prevT - expectedAdvance) > 1.2) {
        emit(shared.playing, cur); // the user scrubbed
        return;
      }

      // Playing but far from where the group is (buffering, tab throttled...): catch up.
      // (Skipped when playback speed isn't 1x, since that drifts on purpose.)
      if (shared.playing && st === YTNS.PlayerState.PLAYING && rate === 1 && now > cooldownUntil) {
        const target = position();
        if (Math.abs(cur - target) > 2) {
          ignoreUntil = now + 1000;
          cooldownUntil = now + 3000;
          player.seekTo(target, true);
          onDriftRef.current?.(); // additive: lets the room page show SYNC DRIFT while this settles
        }
      }
    };

    loadYT()
      .then((YT) => {
        if (disposed) return;
        YTNS = YT;
        const el = document.createElement("div");
        hostRef.current.replaceChildren(el);
        instance = new YT.Player(el, {
          videoId,
          width: "100%",
          height: "100%",
          playerVars: { start: Math.max(0, Math.floor(position())), playsinline: 1, rel: 0, origin: window.location.origin },
          events: {
            onReady: (e) => {
              player = e.target;
              apply();
              pollTimer = setInterval(poll, 500);
            },
            onAutoplayBlocked: () => setNeedsTap(true),
            onError: (e) => setError(`This video can’t be played here (YouTube error ${e.data}). It may be private or have embedding turned off.`),
            onStateChange: (e) => {
              const st = e.data;
              if (st === YT.PlayerState.PLAYING) setNeedsTap(false);
              if (Date.now() < ignoreUntil) return; // caused by us, not by the user

              if (st === YT.PlayerState.PLAYING) {
                clearTimeout(pauseTimer);
                if (!shared.playing) emit(true, player.getCurrentTime()); // user pressed play
              } else if (st === YT.PlayerState.PAUSED) {
                // Scrubbing can flash PAUSED for a moment, so wait before treating it as a real pause.
                clearTimeout(pauseTimer);
                pauseTimer = setTimeout(() => {
                  if (disposed || Date.now() < ignoreUntil) return;
                  if (player.getPlayerState() === YT.PlayerState.PAUSED && shared.playing) {
                    emit(false, player.getCurrentTime()); // user paused
                  }
                }, 350);
              } else if (st === YT.PlayerState.ENDED) {
                if (shared.playing) emit(false, player.getDuration());
              }
            },
          },
        });
      })
      .catch(() => { if (!disposed) setError("Couldn’t load the YouTube player. Check your connection or ad blocker."); });

    return () => {
      disposed = true;
      clearInterval(pollTimer);
      clearTimeout(pauseTimer);
      clearTimeout(tapTimer);
      socket.off("player:state", onRemoteState);
      apiRef.current = null;
      try { instance?.destroy?.(); } catch {}
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId, socket]);

  return (
    <>
      <div ref={hostRef} className="host" />
      {needsTap && (
        <button className="tap" onClick={() => apiRef.current?.resume()}>
          ▶ Tap to join the shared playback
        </button>
      )}
      {error && <p className="stage-error" role="alert">{error}</p>}
    </>
  );
}

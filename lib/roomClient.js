import { io } from "socket.io-client";

// Same-origin by default. Set NEXT_PUBLIC_SOCKET_URL to use a different server.
const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || undefined;

// Lives at module level, so it survives page navigation.
export const store = {
  socket: null,
  ready: null,                 // resolves once connected and the clock is measured
  failReady: null,
  clock: { current: { offset: 0 } }, // serverTime ≈ Date.now() + offset
  session: null,               // { code, name, userId, color }, used to rejoin after a reconnect
  joined: null,                // last successful join/create response
  joining: null,               // { code, promise }, dedupes concurrent joins (React strict mode)
  onRejoined: null,            // set by the room page
  hostPassword: null,          // memory only: set on a successful Plex create/change, cleared by leaveRoom()
};

// Measure the offset between this device's clock and the server's (best of a few pings).
async function syncClock(socket) {
  let best = null;
  for (let i = 0; i < 4; i++) {
    try {
      const t0 = Date.now();
      const serverTime = await socket.timeout(3000).emitWithAck("clock");
      const rtt = Date.now() - t0;
      if (!best || rtt < best.rtt) best = { rtt, offset: serverTime - (t0 + rtt / 2) };
    } catch { break; }
  }
  if (best) store.clock.current.offset = best.offset;
}

export function getSocket() {
  if (store.socket) return store.socket;

  const s = io(SOCKET_URL, { transports: ["websocket"] });
  store.socket = s;

  store.ready = new Promise((resolve, reject) => {
    store.failReady = reject;
    s.on("connect", async () => {
      await syncClock(s);
      resolve();
      // After a dropped connection Socket.IO reconnects by itself; put us back in our room.
      const sess = store.session;
      if (!sess) return;
      s.emit("room:join", { room: sess.code, name: sess.name, color: sess.color, userId: sess.userId }, (res) => {
        if (res?.ok) {
          store.joined = res;
          store.onRejoined?.(res);
        } else {
          store.onRejoined?.(null);
        }
      });
    });
  });
  store.ready.catch(() => {}); // avoid unhandled rejection warnings

  s.on("connect_error", () => {
    if (store.session) return; // already in a room: keep retrying quietly
    s.disconnect();
    if (store.socket === s) store.socket = null;
    store.failReady?.(new Error("Can’t reach the server. Check that it’s running."));
  });

  // Keep the cached join response current, so a remount (e.g. React strict mode)
  // doesn't bring the old video back.
  s.on("video:changed", ({ video, stream }) => {
    if (store.joined) store.joined = { ...store.joined, video, stream };
  });

  return s;
}

function remember(res, me) {
  store.session = { code: res.room, name: me.name, color: me.color, userId: res.you.id };
  store.joined = res;
}

function emitWithTimeout(event, payload, me) {
  return (async () => {
    const s = getSocket();
    await store.ready;
    return new Promise((resolve, reject) => {
      s.timeout(8000).emit(event, payload, (err, res) => {
        if (err) return reject(new Error("The server didn’t respond. Try again."));
        if (!res.ok) return reject(new Error(res.error));
        remember(res, me);
        resolve(res);
      });
    });
  })();
}

export function createRoom(me, source, hostPassword) {
  return emitWithTimeout("room:create", { name: me.name, color: me.color, source, hostPassword }, me).then((res) => {
    if (source?.kind === "plex") store.hostPassword = hostPassword;
    return res;
  });
}

export function joinRoom(code, me) {
  if (store.joined && store.joined.room.toLowerCase() === code.toLowerCase()) {
    return Promise.resolve(store.joined);
  }
  if (store.joining?.code === code) return store.joining.promise;

  const promise = emitWithTimeout("room:join", { room: code, name: me.name, color: me.color }, me);
  store.joining = { code, promise };
  promise.catch(() => { if (store.joining?.promise === promise) store.joining = null; });
  return promise;
}

export function leaveRoom() {
  store.socket?.emit("room:leave");
  store.socket?.disconnect();
  store.socket = null;
  store.ready = null;
  store.session = null;
  store.joined = null;
  store.joining = null;
  store.onRejoined = null;
  store.hostPassword = null;
}

export function changeVideo(source, hostPassword) {
  return new Promise((resolve, reject) => {
    if (!store.socket) return reject(new Error("Not connected."));
    store.socket.timeout(5000).emit("video:change", { source, hostPassword }, (err, res) => {
      if (err) return reject(new Error("The server didn’t respond. Try again."));
      if (!res.ok) return reject(new Error(res.error));
      if (source?.kind === "plex") store.hostPassword = hostPassword;
      resolve();
    });
  });
}

// Plex search: same-origin GET; the header value comes from the in-memory store (the picker
// keeps it in sync with the typed password). Returns a flat array of items.
export async function searchPlex(q) {
  const res = await fetch(`/plex/search?q=${encodeURIComponent(q)}`, {
    headers: store.hostPassword ? { "x-host-password": store.hostPassword } : undefined,
  });
  if (!res.ok) {
    let msg = `Search failed (${res.status}).`;
    try {
      const body = await res.json();
      if (body?.error) msg = body.error;
    } catch {}
    throw new Error(msg);
  }
  const data = await res.json();
  return Array.isArray(data) ? data : data.items ?? [];
}

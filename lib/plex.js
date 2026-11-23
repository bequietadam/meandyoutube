// Server-only Plex API client. Env is read at call time (never at import), the token
// travels only in the X-Plex-Token header, and is never logged or returned.
// Requests ask for JSON (parsed natively); if a server answers with XML instead,
// attributes are pulled with light regex — no new dependencies.

const REQUEST_TIMEOUT_MS = 10_000;
const UPSTREAM_TIMEOUT_MS = 30_000;
const SEARCH_LIMIT = 25;
const SEARCH_CAP = 8;
const CLIENT = "meandyoutube";

const VIDEO_ELEMENT = /<Video\b[^>]*>/;
const ALL_VIDEO_ELEMENTS = /<Video\b[^>]*>/g;
const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" };

function readEnv() {
  return {
    url: process.env.PLEX_URL,
    token: process.env.PLEX_TOKEN,
    hostPassword: process.env.HOST_PASSWORD,
    maxBitrate: process.env.MAX_BITRATE_KBPS,
    maxResolution: process.env.MAX_RESOLUTION,
  };
}

function plexError(code, message) {
  return Object.assign(new Error(message), { code });
}

function requireConfig() {
  const cfg = readEnv();
  if (!cfg.url || !cfg.token || !cfg.hostPassword) {
    throw plexError("PLEX_NOT_CONFIGURED", "Plex isn't configured on this server.");
  }
  return cfg;
}

function headers(cfg, { json = false } = {}) {
  const h = {
    "X-Plex-Token": cfg.token,
    "X-Plex-Client-Identifier": CLIENT,
    "X-Plex-Product": CLIENT,
    "X-Plex-Platform": "Web",
  };
  if (json) h.Accept = "application/json";
  return h;
}

async function fetchJsonOrXml(cfg, url) {
  const res = await fetch(url, {
    headers: headers(cfg, { json: true }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (res.status === 404) throw plexError("PLEX_NOT_FOUND", "That Plex item wasn't found.");
  if (!res.ok) throw plexError("PLEX_UPSTREAM_ERROR", "The Plex server returned an error.");
  const isJson = (res.headers.get("content-type") || "").includes("json");
  return isJson ? metasFromJson(await res.json()) : metasFromXml(await res.text());
}

function xmlMeta(el) {
  const attr = (name) => {
    const match = new RegExp(`${name}="([^"]*)"`).exec(el);
    return match ? match[1].replace(/&(?:amp|lt|gt|quot|apos);/g, (m) => ENTITIES[m]) : null;
  };
  return {
    type: attr("type"),
    ratingKey: attr("ratingKey"),
    key: attr("key"),
    title: attr("title"),
    year: attr("year"),
    duration: attr("duration"),
    grandparentTitle: attr("grandparentTitle"),
  };
}

function metasFromJson(data) {
  const out = [];
  const mc = data && data.MediaContainer;
  if (!mc) return out;
  const groups = [];
  if (Array.isArray(mc.Metadata)) groups.push(mc.Metadata);
  if (Array.isArray(mc.Hub)) {
    for (const hub of mc.Hub) {
      if (hub && Array.isArray(hub.Metadata)) groups.push(hub.Metadata);
    }
  }
  for (const group of groups) {
    for (const m of group) {
      if (m && typeof m === "object") out.push(m);
    }
  }
  return out;
}

function metasFromXml(xml) {
  const out = [];
  for (const match of xml.matchAll(ALL_VIDEO_ELEMENTS)) out.push(xmlMeta(match[0]));
  return out;
}

function playableItems(metas) {
  const items = [];
  for (const m of metas) {
    if (m.type !== "movie" && m.type !== "episode") continue;
    const id = String(m.ratingKey ?? m.key ?? "").trim();
    const title = typeof m.title === "string" ? m.title.trim() : "";
    if (!id || !title) continue;
    const year = m.year != null && m.year !== "" ? Number(m.year) : undefined;
    items.push({ id, title, year, type: m.type });
  }
  return items;
}

export function isConfigured() {
  const cfg = readEnv();
  return Boolean(cfg.url && cfg.token && cfg.hostPassword);
}

export async function getItem(id) {
  const cfg = requireConfig();
  let metas;
  try {
    metas = await fetchJsonOrXml(cfg, `${cfg.url}/library/metadata/${id}`);
  } catch (e) {
    if (e.code) throw e;
    throw plexError("PLEX_UPSTREAM_ERROR", "Can't reach the Plex server.");
  }
  const meta = metas[0];
  if (!meta) throw plexError("PLEX_NOT_FOUND", "That Plex item wasn't found.");
  if (meta.type !== "movie" && meta.type !== "episode") {
    throw plexError("PLEX_NOT_PLAYABLE", "That Plex item isn't a playable movie or episode.");
  }
  const title = (typeof meta.title === "string" && meta.title.trim()) || "Unknown title";
  const grandparent = typeof meta.grandparentTitle === "string" ? meta.grandparentTitle : null;
  const durationMs = Number(meta.duration) || 0;
  return {
    id: String(id),
    title: meta.type === "episode" && grandparent ? `${grandparent}: ${title}` : title,
    type: meta.type,
    durationSec: Math.round(durationMs / 1000),
  };
}

export async function search(q) {
  const cfg = requireConfig();
  const query = String(q).trim();
  if (!query) return [];
  let metas;
  try {
    const url = `${cfg.url}/hubs/search?query=${encodeURIComponent(query)}&limit=${SEARCH_LIMIT}`;
    metas = await fetchJsonOrXml(cfg, url);
  } catch (e) {
    if (e.code) throw e;
    throw plexError("PLEX_UPSTREAM_ERROR", "Can't reach the Plex server.");
  }
  const items = playableItems(metas);
  return items.slice(0, SEARCH_CAP);
}

// Exact URL shape verified by the step 1 hand test (spec §3.2): directStream=0,
// not 1 (directStream=1 is broken on this server — see PLAN.md pre-flight block).
export function transcodeUrl({ id, session, offset }) {
  const cfg = requireConfig();
  const maxBitrate = cfg.maxBitrate || 3000;
  const maxResolution = cfg.maxResolution || "1280x720";
  const off = Number(offset) || 0;
  return (
    `${cfg.url}/video/:/transcode/universal/start.m3u8` +
    `?path=/library/metadata/${id}` +
    `&mediaIndex=0&partIndex=0&protocol=hls` +
    `&offset=${off}` +
    `&fastSeek=1&directPlay=0&directStream=0` +
    `&maxVideoBitrate=${maxBitrate}` +
    `&videoResolution=${maxResolution}` +
    `&session=${session}` +
    `&X-Plex-Client-Identifier=${CLIENT}` +
    `&X-Plex-Product=${CLIENT}` +
    `&X-Plex-Platform=Web`
  );
}

export async function fetchUpstream(url, signal) {
  const cfg = requireConfig();
  const signals = [AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)];
  if (signal) signals.push(signal);
  return fetch(url, {
    headers: headers(cfg),
    signal: signals.length > 1 ? AbortSignal.any(signals) : signals[0],
  });
}

async function transcodeAction(action, session) {
  try {
    const cfg = requireConfig();
    const res = await fetch(
      `${cfg.url}/video/:/transcode/universal/${action}?session=${encodeURIComponent(session)}`,
      { headers: headers(cfg), signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }
    );
    return res.status === 200;
  } catch {
    return null;
  }
}

export function stopTranscode(session) {
  return transcodeAction("stop", session);
}

export function pingTranscode(session) {
  return transcodeAction("ping", session);
}

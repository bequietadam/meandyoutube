// Client-side anonymous identity: { id, name, color } generated once per browser
// and persisted in localStorage. SSR-safe: no DOM access outside guards.

const ADJECTIVES = [
  "amber", "brisk", "calm", "cosy", "dusty", "eager", "faint", "gentle",
  "jolly", "lucky", "merry", "noble", "quiet", "sunny", "witty", "zesty",
]; // 16

const ANIMALS = [
  "axolotl", "badger", "capybara", "dolphin", "ferret", "fox", "gecko",
  "heron", "lemur", "lynx", "marmot", "otter", "panda", "quokka", "raven",
  "seal", "tapir", "toucan", "wombat", "zebra",
]; // 20

const PALETTE = [
  "#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6",
  "#3b82f6", "#8b5cf6", "#ec4899", "#f59e0b", "#6b7280",
]; // 10

const STORAGE_KEY = "meandyoutube-identity";
const ID_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789";

const pick = (list) => list[(Math.random() * list.length) | 0];

// 8 random chars from a-z0-9; WebCrypto when available, Math.random fallback.
function randomId() {
  const chars = new Array(8);
  const cryptoObj = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (cryptoObj && typeof cryptoObj.getRandomValues === "function") {
    const buf = new Uint32Array(8);
    cryptoObj.getRandomValues(buf);
    for (let i = 0; i < 8; i++) chars[i] = ID_CHARS[buf[i] % ID_CHARS.length];
  } else {
    for (let i = 0; i < 8; i++) chars[i] = ID_CHARS[(Math.random() * ID_CHARS.length) | 0];
  }
  return chars.join("");
}

export function generateIdentity() {
  return { id: randomId(), name: `${pick(ADJECTIVES)} ${pick(ANIMALS)}`, color: pick(PALETTE) };
}

function isValidIdentity(v) {
  return (
    v !== null && typeof v === "object" &&
    typeof v.id === "string" && v.id.length > 0 &&
    typeof v.name === "string" && v.name.length > 0 &&
    typeof v.color === "string" && v.color.length > 0
  );
}

// Load the stored identity, or generate and persist a new one.
// No window -> generate in memory; corrupt entry -> regenerate + save;
// storage errors -> keep the in-memory identity.
export function loadOrCreateIdentity() {
  const identity = generateIdentity();
  if (typeof window === "undefined") return identity;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw != null) {
      const stored = JSON.parse(raw);
      if (isValidIdentity(stored)) return stored;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(identity));
  } catch {
    // Read or write failed (corrupt JSON, private mode, quota): keep in-memory.
  }
  return identity;
}

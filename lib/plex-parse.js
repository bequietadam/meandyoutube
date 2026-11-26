// Server-side: turn a bare numeric Plex ID into the id; anything else is rejected.
const BARE = /^\d+$/;

export function parsePlexItem(input) {
  if (typeof input !== "string") return null;
  const raw = input.trim();
  return BARE.test(raw) ? raw : null;
}

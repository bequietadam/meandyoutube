// Server-side: recognize Plex sources in the format "<CODENAME>:<PlexVideoID>".
// The codename comes from the STREAM_CODE env var (read by the caller at call
// time); comparison is case-insensitive and the ID part must be digits only.
// Bare numeric strings are no longer treated as Plex IDs.
const BARE = /^\d+$/;

export function parsePlexItem(input, codename) {
  if (typeof input !== "string" || typeof codename !== "string") return null;
  const raw = input.trim();
  const name = codename.trim();
  if (!name) return null;
  const colon = raw.indexOf(":");
  if (colon <= 0) return null;
  const head = raw.slice(0, colon).trim();
  const id = raw.slice(colon + 1);
  if (head.toUpperCase() !== name.toUpperCase()) return null;
  return BARE.test(id) ? id : null;
}

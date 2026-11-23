// Shared by the server and the client: turn a Plex ID, Plex Web link, or metadata URL into the numeric id.
const BARE = /^\d+$/;
const METADATA = /\/library\/metadata\/(\d+)/;

export function parsePlexItem(input) {
  if (typeof input !== "string") return null;
  const raw = input.trim();
  if (BARE.test(raw)) return raw;

  let decoded;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }

  const match = METADATA.exec(decoded);
  return match ? match[1] : null;
}

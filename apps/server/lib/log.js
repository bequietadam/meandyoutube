// Minimal structured logging (P1-9; doc 03 §5): one JSON line per event on stdout.
// Shape is the same one the process:error / socket:error / server:shutdown handlers
// already emit (t first, then event, then the payload).
// PRIVACY (doc 03 §4; hard rule): never log chat text, display names, user ids/names,
// PLEX_TOKEN, or Plex URLs — pass ids/codes/ips/kind/counts only.
export function log(event, data) {
  console.log(JSON.stringify({ t: new Date().toISOString(), event, ...data }));
}
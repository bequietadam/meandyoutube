// Shared by the server and the client: turn a YouTube link or bare ID into an 11-char video ID.
const ID = /^[A-Za-z0-9_-]{11}$/;

export function parseVideoId(input) {
  const raw = String(input ?? "").trim();
  if (ID.test(raw)) return raw;

  let url;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^(www|m|music)\./, "");
  let id = null;
  if (host === "youtu.be") {
    id = url.pathname.split("/")[1];
  } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") {
      id = url.searchParams.get("v");
    } else {
      const [, kind, maybe] = url.pathname.split("/");
      if (["embed", "shorts", "live", "v"].includes(kind)) id = maybe;
    }
  }
  return ID.test(id ?? "") ? id : null;
}

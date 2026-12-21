"use client";

// Vercel Web Analytics wrapper (out-of-plan change, user-approved 2026-12-21).
//
// "use client" wrapper on purpose: `beforeSend` is a function prop and Next.js
// rejects functions crossing the Server → Client boundary, so it can't be passed
// directly from the root layout (app/layout.jsx, a Server Component).
//
// Redaction: room pages live at /[ADJ-NOUN-NNNNN] (server lib/chat.js:60) and the
// room code IS the join credential — same sensitivity class as chat text/names,
// which repo convention forbids logging. Tracked URLs for any non-lobby route are
// therefore rewritten to /room (aggregate room traffic stays visible, the code
// never leaves the browser). The lobby ("/") is tracked as-is.
//
// Docs: vercel.com/docs/analytics/package (v2 options) +
// vercel.com/docs/analytics/redacting-sensitive-data (beforeSend pattern).
// Hobby plan: 50k events/month included, page views only (custom events are
// Pro+) — vercel.com/docs/analytics/limits-and-pricing.
import { Analytics } from "@vercel/analytics/next";

export default function VercelAnalytics() {
  return (
    <Analytics
      beforeSend={(event) => {
        try {
          const url = new URL(event.url);
          if (url.pathname !== "/") {
            url.pathname = "/room";
            url.search = ""; // belt-and-braces: no query strings either
            return { ...event, url: url.toString() };
          }
        } catch {
          // unparsable URL — track as-is rather than dropping the event
        }
        return event;
      }}
    />
  );
}
"use client";

import { useEffect, useState } from "react";

// Theme contract (see app/layout.jsx + app/globals.css):
//   light  -> <html data-theme="light"> + localStorage "meandyoutube-theme" = "light"
//   dark   -> <html data-theme="dark">  + localStorage "meandyoutube-theme" = "dark"
//   auto   -> data-theme attribute removed + localStorage key removed (system fallback)
const STORAGE_KEY = "meandyoutube-theme";
const LIGHT_COLOR = "#F5F6F4";
const DARK_COLOR = "#0B0F11";
// Same pair as the viewport export in app/layout.jsx.
const THEME_COLOR_PAIR = [
  { media: "(prefers-color-scheme: light)", color: LIGHT_COLOR },
  { media: "(prefers-color-scheme: dark)", color: DARK_COLOR },
];
// Cycle: system(AUTO) -> light -> dark -> system(AUTO).
const NEXT = { auto: "light", light: "dark", dark: "auto" };

const labelFor = (mode) => (mode === "auto" ? "AUTO" : mode.toUpperCase());

// Defensive meta[name="theme-color"] handling: explicit light/dark override the OS
// (content set on every existing meta, media removed); auto restores the media pair.
function applyThemeColorMeta(mode) {
  if (typeof document === "undefined") return;
  try {
    const metas = document.querySelectorAll('meta[name="theme-color"]');
    if (mode === "auto") {
      metas.forEach((m) => m.remove());
      for (const { media, color } of THEME_COLOR_PAIR) {
        const meta = document.createElement("meta");
        meta.setAttribute("name", "theme-color");
        meta.setAttribute("media", media);
        meta.setAttribute("content", color);
        document.head.appendChild(meta);
      }
      return;
    }
    const color = mode === "dark" ? DARK_COLOR : LIGHT_COLOR;
    if (metas.length === 0) {
      const meta = document.createElement("meta");
      meta.setAttribute("name", "theme-color");
      meta.setAttribute("content", color);
      document.head.appendChild(meta);
      return;
    }
    metas.forEach((m) => {
      m.setAttribute("content", color);
      m.removeAttribute("media"); // explicit choice overrides the OS preference
    });
  } catch {
    // meta handling is best-effort; data-theme + localStorage still apply
  }
}

export default function ThemeToggle() {
  // null = not yet hydrated. SSR HTML has no data-theme, so we NEVER render
  // (and never risk a hydration mismatch) until the mount effect has run.
  const [theme, setTheme] = useState(null);

  useEffect(() => {
    let stored = null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {
      // storage unavailable -> system
    }
    setTheme(stored === "light" || stored === "dark" ? stored : "auto");
  }, []);

  if (theme === null) return null;

  const cycle = () => {
    const next = NEXT[theme];
    setTheme(next);
    const root = document.documentElement;
    if (next === "auto") {
      root.removeAttribute("data-theme");
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore storage failures
      }
    } else {
      root.setAttribute("data-theme", next);
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // ignore storage failures
      }
    }
    applyThemeColorMeta(next);
  };

  const label = labelFor(theme);
  const nextLabel = labelFor(NEXT[theme]);

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={cycle}
      aria-label={`Switch theme; currently ${label}, next ${nextLabel}`}
      aria-pressed={theme !== "auto"}
    >
      ◐ {label}
    </button>
  );
}
import localFont from "next/font/local";
import "./globals.css";

const cousine = localFont({
  src: [
    { path: "./fonts/cousine-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/cousine-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-mono",
  display: "swap",
});

const atkinson = localFont({
  src: [
    { path: "./fonts/atkinson-hyperlegible-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/atkinson-hyperlegible-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-body",
  display: "swap",
});

export const metadata = {
  title: "me&youtube",
  description: "Watch YouTube videos in sync anonymously",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${cousine.variable} ${atkinson.variable}`}>
      <body>{children}</body>
    </html>
  );
}

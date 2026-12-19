import localFont from "next/font/local";
import Script from "next/script";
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

export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F5F6F4" },
    { media: "(prefers-color-scheme: dark)", color: "#0B0F11" },
  ],
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  colorScheme: "light dark",
};

const themeScript = `(function(){try{var t=localStorage.getItem("meandyoutube-theme");if(t==="dark"){document.documentElement.setAttribute("data-theme","dark")}else if(t==="light"){document.documentElement.setAttribute("data-theme","light")}}catch(e){}})();`;

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${cousine.variable} ${atkinson.variable}`} suppressHydrationWarning>
      <head>
        <Script id="theme-init" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

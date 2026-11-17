import "./globals.css";

export const metadata = {
  title: "me&youtube",
  description: "Watch YouTube videos in sync anonymously",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

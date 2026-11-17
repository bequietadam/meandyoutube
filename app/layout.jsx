import "./globals.css";

export const metadata = {
  title: "Watch Together",
  description: "Watch YouTube videos in sync with friends.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Step 10 (P1-8): security headers for every response (doc 02 §4.4/§7, PLAN-robust Step 10).
  // The CSP string is LOCKED by PLAN-robust — do not edit without proving a violation.
  // 'unsafe-inline' covers the inline theme script (app/layout.jsx) + inline styles;
  // http://localhost:3001 covers local dev; media-src blob: = hls.js MSE.
  // 2026-12-21 (out-of-plan, user-approved — Vercel Web Analytics): added
  // https://cdn.vercel-insights.com to script-src + connect-src. The primary
  // analytics routes are same-origin (/_vercel/insights/* + /<unique-path>/*,
  // covered by 'self'); the CDN domain is the documented fallback/debug origin
  // (vercel.com/docs/analytics/package + /troubleshooting).
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline' https://www.youtube.com https://cdn.vercel-insights.com; frame-src https://www.youtube.com; connect-src 'self' https://meandyoutube-server.fly.dev wss://meandyoutube-server.fly.dev http://localhost:3001 https://www.youtube.com https://cdn.vercel-insights.com; img-src 'self' data: blob:; media-src blob:; style-src 'self' 'unsafe-inline'",
          },
        ],
      },
    ];
  },
};

export default nextConfig;

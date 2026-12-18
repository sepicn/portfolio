import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const isProd = process.env.NODE_ENV === "production";
const pages = process.env.NEXT_PUBLIC_GITHUB_PAGES === "true";

const google = [
  "https://www.googletagmanager.com",
  "https://*.googletagmanager.com",
  "https://*.google-analytics.com",
  "https://*.analytics.google.com",
  "https://www.googleadservices.com",
  "https://googleads.g.doubleclick.net",
  "https://*.doubleclick.net",
  "https://www.google.com",
  "https://*.g.doubleclick.net",
].join(" ");

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${google} https://vercel.live`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${google}`,
  "font-src 'self' data:",
  `connect-src 'self' data: blob: ${google} https://vercel.live wss://ws-us3.pusher.com`,
  "worker-src 'self' blob:",
  `frame-src ${google} https://vercel.live`,
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  ...(isProd ? [{ key: "Content-Security-Policy", value: csp }] : []),
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: { inlineCss: pages },
  poweredByHeader: false,
  images: {
    ...(pages
      ? {
          loader: "custom" as const,
          loaderFile: "./lib/pages-image.ts",
          deviceSizes: [
            360, 384, 448, 480, 512, 608, 640, 672, 736, 768, 864, 960, 1080, 1200, 1440,
            1600,
          ],
          imageSizes: [72, 96, 128, 160, 192, 256, 288, 320],
        }
      : {}),
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      ...(process.env.VERCEL_ENV === "preview"
        ? [{ source: "/(.*)", headers: [{ key: "X-Robots-Tag", value: "noindex" }] }]
        : []),
    ];
  },
  async redirects() {
    return [
      { source: "/sr", destination: "/", permanent: true },
      { source: "/sr/:path*", destination: "/:path*", permanent: true },
      { source: "/projects", destination: "/projekti", permanent: true },
      { source: "/projects/:slug", destination: "/projekti/:slug", permanent: true },
      { source: "/services", destination: "/usluge", permanent: true },
      {
        source: "/services/web-development",
        destination: "/usluge/izrada-sajtova",
        permanent: true,
      },
      { source: "/services/:service", destination: "/usluge/:service", permanent: true },
      { source: "/about", destination: "/o-meni", permanent: true },
      { source: "/contact", destination: "/kontakt", permanent: true },
      { source: "/privacy", destination: "/privatnost", permanent: true },
      { source: "/CV.pdf", destination: "/cv", permanent: true },
      { source: "/cv.pdf", destination: "/cv", permanent: true },
    ];
  },
};

export default withNextIntl(nextConfig);

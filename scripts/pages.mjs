import {
  cpSync,
  statSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";

// Package only public, prerendered responses. The server build (including the mail
// route and locale proxy) remains available to Vercel and is never uploaded to Pages.
const app = ".next/server/app";
const out = ".next/pages-site";
const origin = "https://sepic.me";
const pages = new Map();
const aliases = new Map();

// Pages has no image server. Generate only widths used in the exported HTML.
async function buildImages() {
  const sizes = new Map();
  for (const html of pages.values()) {
    for (const [, width, path] of html.matchAll(
      /\/sizes\/(\d+)(\/images\/[a-zA-Z0-9_\/-]+\.webp)/g,
    )) {
      if (!sizes.has(path)) sizes.set(path, new Set());
      sizes.get(path).add(Number(width));
    }
  }
  for (const [path, widths] of sizes) {
    const original = readFileSync(join("public", path));
    const { width: intrinsic } = await sharp(original).metadata();
    await Promise.all(
      [...widths].map(async (width) => {
        const resized =
          width < intrinsic
            ? await sharp(original).resize({ width }).webp({ quality: 82 }).toBuffer()
            : original;
        write(
          `sizes/${width}${path}`,
          resized.length < original.length ? resized : original,
        );
      }),
    );
  }
  console.log(`Generated responsive images for ${sizes.size} sources`);
}

// Turbopack sets script.src when it loads a lazy chunk. Under Trusted Types,
// allow only exact script URLs in this build and the site's GTM container.
// No default conversion for HTML or JavaScript source is provided.
const chunks = readdirSync(".next/static/chunks", { recursive: true })
  .map((file) => file.replaceAll("\\", "/"))
  .filter((file) => /^[a-zA-Z0-9_./-]+\.js$/.test(file))
  .map((file) => "/_next/static/chunks/" + file);
const container = process.env.NEXT_PUBLIC_GTM_ID ?? "GTM-N8HZMPBW";
chunks.push("/altcha-worker.js");
if (/^GTM-[A-Z0-9]{4,12}$/.test(container)) {
  chunks.push("https://www.googletagmanager.com/gtm.js?id=" + container);
}
const trustedScripts = `<script>(() => {
  if (!window.trustedTypes) return;
  const urls = new Set(${JSON.stringify(chunks)});
  trustedTypes.createPolicy("default", {
    createScriptURL(value) {
      if (!urls.has(value)) throw new TypeError("Unrecognized portfolio script");
      // Turbopack uses the original root-relative src as its chunk registry key.
      return value;
    }
  });
})();</script>`;

// GitHub Pages serves static files without the Next server's response headers.
// Only allow the specific inline bootstrap scripts emitted for this document.
function protect(html) {
  const start = /<head><meta charset="utf-8"\s*\/?>/i;
  if (!start.test(html)) throw new Error("Missing charset in HTML head");
  html = html.replace(start, "$&" + trustedScripts);
  const hashes = new Set();
  for (const [, attrs, body] of html.matchAll(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
  )) {
    if (!body || /\bsrc=|application\/ld\+json/i.test(attrs)) continue;
    const hash = createHash("sha256")
      .update(body.replace(/\r\n?/g, "\n"))
      .digest("base64");
    hashes.add(`'sha256-${hash}'`);
  }
  const analytics =
    "https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://www.google.com https://www.googleadservices.com https://*.doubleclick.net";
  const backend = "https://portfolio-peach-six-ro1gqs37i3.vercel.app/api/contact";
  const policy = [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    `script-src 'self' https://www.googletagmanager.com ${[...hashes].join(" ")}`,
    "script-src-attr 'none'",
    "require-trusted-types-for 'script'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    `img-src 'self' data: blob: ${analytics}`,
    `connect-src 'self' data: blob: ${backend} ${analytics}`,
    "frame-src https://www.googletagmanager.com",
    "worker-src 'self' blob:",
    `form-action 'self' ${backend}`,
    "upgrade-insecure-requests",
  ].join("; ");
  return html.replace(
    start,
    `$&<meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="strict-origin-when-cross-origin">`,
  );
}

function write(file, body) {
  const dest = join(out, file);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, body);
}

function route(url) {
  const { origin: host, pathname } = new URL(url);
  if (host !== origin || !/^\/[a-z0-9/-]*$/.test(pathname)) {
    throw new Error(`Invalid Pages URL: ${url}`);
  }
  return pathname.replace(/\/$/, "") || "/";
}

mkdirSync(out);
cpSync("public", out, { recursive: true });
cpSync(".next/static", join(out, "_next/static"), { recursive: true });
write("404.html", protect(readFileSync(join(app, "_not-found.html"), "utf8")));
for (const file of [
  "favicon.ico",
  "icon.png",
  "apple-icon.png",
  "robots.txt",
  "sitemap.xml",
  "llms.txt",
  "manifest.webmanifest",
]) {
  cpSync(join(app, file + ".body"), join(out, file));
}

// Next generates internal paths like /sr/projects. The canonical link is the
// public, localized path that the next-intl proxy would normally resolve.
for (const entry of readdirSync(app, { recursive: true })) {
  const file = entry.replaceAll("\\", "/");
  if (!/^(sr|en)(\/.*)?\.html$/.test(file)) continue;
  const html = readFileSync(join(app, file), "utf8");
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  if (
    !canonical ||
    html.includes("/_next/image?") ||
    html.includes('action="/api/contact"')
  ) {
    throw new Error(`Expected a Pages build for ${file}`);
  }
  const path = route(canonical);
  if (pages.has(path)) throw new Error(`Duplicate page: ${path}`);
  pages.set(path, html);
  write(join(path, "index.html"), protect(html));
  if (file.startsWith("sr")) {
    const internal = file.slice(2, -5);
    aliases.set("/sr" + (path === "/" ? "" : path), path);
    if (internal && internal !== path) aliases.set(internal, path);
  }
}

await buildImages();
const sitemap = readFileSync(join(out, "sitemap.xml"), "utf8");
const expected = new Set();
for (const [, url] of sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)) {
  const path = route(url);
  if (!url.endsWith("/") || expected.has(path) || !pages.has(path)) {
    throw new Error(`Invalid sitemap entry: ${url}`);
  }
  expected.add(path);
}
for (const [path, html] of pages) {
  if (!expected.has(path)) throw new Error(`Missing sitemap entry: ${path}`);
  for (const [, href] of html.matchAll(/(?:src|href)="(\/[^"]*)"/g)) {
    const { pathname } = new URL(href, origin);
    const dest = join(out, pathname);
    const linkedPage = pathname.replace(/\/$/, "") || "/";
    if (!pages.has(linkedPage) && !statSync(dest, { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`Missing resource on ${path}: ${href}`);
    }
  }
  const switcher = html.match(/<a [^>]*hrefLang="(sr|en)"[^>]* href="([^"]+)"/i);
  const alternate =
    switcher &&
    html.match(
      new RegExp(`<link rel="alternate" hrefLang="${switcher[1]}" href="([^"]+)"`, "i"),
    );
  if (
    !switcher ||
    !alternate ||
    route(alternate[1]) !== route(new URL(switcher[2], origin))
  ) {
    throw new Error(`Invalid language switcher on ${path}`);
  }
}

aliases.set("/services/web-development", "/usluge/izrada-sajtova");
for (const [oldPath, path] of aliases) {
  if (pages.has(oldPath)) continue;
  const url = path === "/" ? path : path + "/";
  write(
    join(oldPath, "index.html"),
    `<!doctype html><meta charset="utf-8"><title>sepic.me</title><link rel="canonical" href="${origin}${url}"><meta http-equiv="refresh" content="0;url=${url}"><a href="${url}">sepic.me</a>`,
  );
}
for (const name of ["cv.pdf", "CV.pdf"])
  cpSync("public/cv/Nikola_Sepic_CV.pdf", join(out, name));
console.log(`Prepared ${pages.size} pages for ${origin}`);

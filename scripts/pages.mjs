import {
  cpSync,
  statSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

// Package only public, prerendered responses. The server build (including the mail
// route and locale proxy) remains available to Vercel and is never uploaded to Pages.
const app = ".next/server/app";
const out = ".next/pages-site";
const origin = "https://sepic.me";
const pages = new Map();
const aliases = new Map();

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
cpSync(join(app, "_not-found.html"), join(out, "404.html"));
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
  write(join(path, "index.html"), html);
  if (file.startsWith("sr")) {
    const internal = file.slice(2, -5);
    aliases.set("/sr" + (path === "/" ? "" : path), path);
    if (internal && internal !== path) aliases.set(internal, path);
  }
}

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

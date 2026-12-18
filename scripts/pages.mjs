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
import { build } from "esbuild";
import { parse } from "parse5";

// Package only public, prerendered responses. The server build (including the mail
// route and locale proxy) remains available to Vercel and is never uploaded to Pages.
const app = ".next/server/app";
const out = ".next/pages-site";
const origin = "https://sepic.me";
const pages = new Map();
const aliases = new Map();

// Bundle the same components Next rendered. Only fingerprinted assets get
// long cache lifetimes. Include the widget CSS only on pages with a form.
async function buildClient() {
  const result = await build({
    entryPoints: ["scripts/pages-client.ts"],
    bundle: true,
    splitting: true,
    minify: true,
    write: false,
    format: "esm",
    target: "es2022",
    outdir: "assets",
    entryNames: "[name]-[hash]",
    chunkNames: "[name]-[hash]",
    jsx: "automatic",
    jsxImportSource: "preact",
    alias: {
      react: "preact/compat",
      "next/navigation": "./scripts/pages-locale.ts",
      "next-intl": "./scripts/pages-locale.ts",
    },
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
      "process.env.NEXT_PUBLIC_GITHUB_PAGES": JSON.stringify("true"),
      "process.env.NEXT_PUBLIC_GTM_ID": JSON.stringify(container),
    },
  });
  let entry, css, integrity;
  for (const file of result.outputFiles) {
    const name = file.path.split(/[\\/]/).pop();
    if (name.endsWith(".css")) {
      if (name.startsWith("pages-client-")) css = file.text;
      continue;
    }
    if (name.startsWith("pages-client-")) {
      entry = "/assets/" + name;
      integrity = "sha256-" + createHash("sha256").update(file.contents).digest("base64");
    }
    write("assets/" + name, file.contents);
  }
  if (!entry || !css) throw new Error("Missing client script or widget styles");
  return { entry, css, integrity };
}

// loading.tsx can put the completed page in a second HTML segment. Move
// that segment into its Suspense boundary at build time, before removing the
// streaming runtime. Refuse new boundary formats instead of serving a skeleton.
function settle(html) {
  if (!html.includes('<template id="B:')) return html;
  const edits = [];
  const nodes = new Map();
  function walk(node) {
    const id = node.attrs?.find((a) => a.name === "id")?.value;
    if (id) nodes.set(id, node);
    for (const child of node.childNodes ?? []) walk(child);
  }
  walk(parse(html, { sourceCodeLocationInfo: true }));
  for (const [key, placeholder] of nodes) {
    if (!key.startsWith("B:")) continue;
    const segment = nodes.get("S:" + key.slice(2));
    const parent = placeholder.parentNode;
    const next = parent.childNodes.slice(parent.childNodes.indexOf(placeholder) + 1);
    const end = next.find((n) => n.nodeName === "#comment" && n.data === "/$");
    if (
      !segment ||
      !end ||
      placeholder.tagName !== "template" ||
      !segment.attrs.some((a) => a.name === "hidden")
    )
      throw new Error("Unresolved boundary " + key);
    const loc = segment.sourceCodeLocation;
    edits.push([
      placeholder.sourceCodeLocation.startOffset,
      end.sourceCodeLocation.endOffset,
      html.slice(loc.startTag.endOffset, loc.endTag.startOffset),
    ]);
    edits.push([loc.startOffset, loc.endOffset, ""]);
  }
  let limit = html.length;
  for (const [start, end, content] of edits.sort((a, b) => b[0] - a[0])) {
    if (end > limit) throw new Error("Nested streaming boundary");
    html = html.slice(0, start) + content + html.slice(end);
    limit = start;
  }
  return html.replaceAll("<!--$?-->", "");
}

// A small inline manifest avoids a second round trip during installation
// discovery. A data URL has no relative base, so every resource is absolute.
// Keep /manifest.webmanifest available for existing installations as well.
const manifest = JSON.parse(readFileSync(join(app, "manifest.webmanifest.body"), "utf8"));
for (const key of ["start_url", "scope"])
  manifest[key] = new URL(manifest[key], origin).href;
for (const icon of manifest.icons) icon.src = new URL(icon.src, origin).href;
const manifestURL =
  "data:application/manifest+json;base64," +
  Buffer.from(JSON.stringify(manifest)).toString("base64");

const imageKeys = new Map();
// One stable bootstrap lets the edge pin the script hash across releases.
// Only the fingerprinted, integrity-checked entry may start the module graph.
const bootstrap = String.raw`(() => {
  const {entry, integrity} = document.currentScript.dataset;
  if (!/^\/assets\/pages-client-[A-Z0-9]{8}\.js$/.test(entry) || !/^sha256-[\w+/]{43}=$/.test(integrity)) throw new Error("Invalid entry");
  const module = document.createElement("script");
  module.type = "module";
  module.integrity = integrity;
  module.fetchPriority = "low";
  module.src = entry;
  document.head.append(module);
})();`;

function staticHtml(html, client) {
  html = settle(html);
  if (!html.includes('data-widget="Analytics"') || /id="[BS]:\d/.test(html)) {
    throw new Error("Pages requires a fully prerendered document");
  }
  return html
    .replace(/<script\b([^>]*)>[\s\S]*?<\/script>/gi, (tag, attrs) => {
      if (/application\/ld\+json/i.test(attrs)) return tag;
      if (attrs.includes("src=") && !attrs.includes("/_next/static/"))
        throw new Error("Unexpected script: " + attrs);
      return "";
    })
    .replace(/<link\b[^>]*\bas="script"[^>]*>/gi, "")
    .replace(/\/sizes\/(\d+)(\/images\/[a-zA-Z0-9_/-]+\.webp)/g, (_, width, path) => {
      if (!imageKeys.has(path))
        imageKeys.set(
          path,
          createHash("sha256")
            .update("webp-82-v1")
            .update(readFileSync(join("public", path)))
            .digest("hex")
            .slice(0, 16),
        );
      return "/assets/" + imageKeys.get(path) + "/sizes/" + width + path;
    })
    .replace(
      "</head>",
      () =>
        (html.includes('data-widget="ContactForm"')
          ? "<style>" + client.css + "</style>"
          : "") + "</head>",
    )
    .replace(
      '<link rel="manifest" href="/manifest.webmanifest"',
      '<link rel="manifest" href="' + manifestURL + '"',
    )
    .replace(
      "</body>",
      () =>
        '<script data-integrity="' +
        client.integrity +
        '" data-entry="' +
        client.entry +
        '">' +
        bootstrap +
        "</script></body>",
    );
}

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
          `assets/${imageKeys.get(path)}/sizes/${width}${path}`,
          resized.length < original.length ? resized : original,
        );
      }),
    );
  }
  console.log(`Generated responsive images for ${sizes.size} sources`);
}

// Turbopack sets script.src when it loads a lazy chunk. Under Trusted Types,
// allow only the integrity-checked entry, known chunks, worker and GTM.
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
const trustedScripts = (urls) => `<script>(() => {
  if (!window.trustedTypes) return;
  const urls = new Set(${JSON.stringify(urls)});
  trustedTypes.createPolicy("default", {
    createScriptURL(value) {
      if (!urls.has(value) && !/^\\/assets\\/pages-client-[A-Z0-9]{8}\\.js$/.test(value)) throw new TypeError("Unrecognized portfolio script");
      // Turbopack uses the original root-relative src as its chunk registry key.
      return value;
    }
  });
})();</script>`;

// GitHub Pages serves static files without the Next server's response headers.
// Only allow the specific inline bootstrap scripts emitted for this document.
function protect(html, legacy = false) {
  const start = /<head><meta charset="utf-8"\s*\/?>/i;
  if (!start.test(html)) throw new Error("Missing charset in HTML head");
  html = html.replace(
    start,
    "$&" +
      trustedScripts(
        legacy ? chunks : chunks.filter((url) => !url.startsWith("/_next/")),
      ),
  );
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
  // The Cloudflare rule "sepic.me - Strict HTML scripts" pins the two
  // bootstraps, not the versioned JS bundles. Before changing a bootstrap,
  // add the new hash at the edge, deploy, then retire the previous hash.
  const edgeHashes = [
    "'sha256-jTeiQjWVXUY8EuCfW2fN1mp0TynxpnIDNmKD4OWJtfM='",
    "'sha256-f7m6UV4JHtd6bhwiPJchtNKigDKo7hCvqcuF5sanjmY='",
  ];
  if (
    !legacy &&
    (hashes.size !== edgeHashes.length || edgeHashes.some((hash) => !hashes.has(hash)))
  ) {
    throw new Error(
      "Update the Cloudflare script hashes before deployment: " + [...hashes].join(" "),
    );
  }
  const analytics =
    "https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://www.google.com https://www.googleadservices.com https://*.doubleclick.net";
  const backend = "https://portfolio-peach-six-ro1gqs37i3.vercel.app/api/contact";
  const policy = [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    `script-src ${legacy ? "" : "'strict-dynamic' "}'self' https://www.googletagmanager.com ${[...hashes].join(" ")}`,
    "script-src-attr 'none'",
    "require-trusted-types-for 'script'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "manifest-src 'self' data:",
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
write("404.html", protect(readFileSync(join(app, "_not-found.html"), "utf8"), true));
const client = await buildClient();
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
  const html = staticHtml(readFileSync(join(app, file), "utf8"), client);
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  if (
    !canonical ||
    html.includes("/_next/image?") ||
    html.includes('action="/api/contact"')
  ) {
    throw new Error(`Expected a Pages build for ${file}`);
  }
  if (
    !/<h1[ >]/.test(html) ||
    html.includes('id="S:') ||
    html.includes('class="skeleton ') ||
    !html.includes("data-entry=")
  ) {
    throw new Error("Incomplete HTML response: " + file);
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

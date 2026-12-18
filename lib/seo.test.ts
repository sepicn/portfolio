import { existsSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import sitemap from "@/app/sitemap";
import { routing } from "@/i18n/routing";
import { projects } from "@/content/data/projects";
import { posts } from "@/content/blog";
import { alternatesFor, localePath, pageMetadata } from "./seo";

describe("localePath", () => {
  it("lists both home pages and CVs at their GitHub Pages URLs", () => {
    vi.stubEnv("NEXT_PUBLIC_GITHUB_PAGES", "true");
    try {
      const paths = sitemap().map(({ url }) => new URL(url).pathname);
      expect(paths).toEqual(expect.arrayContaining(["/", "/en/", "/cv/", "/en/cv/"]));
      expect(paths.every((path) => path.endsWith("/"))).toBe(true);
      expect(new Set(paths).size).toBe(paths.length);
      expect(localePath("sr", "/about#education")).toBe("/o-meni/#education");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("keeps the default locale at the root and prefixes the others", () => {
    expect(localePath("sr", "/")).toBe("/");
    expect(localePath("sr", "/about")).toBe("/o-meni");
    expect(localePath("en", "/")).toBe("/en");
    expect(localePath("en", "/about")).toBe("/en/about");
  });

  it("translates Serbian paths and service slugs", () => {
    expect(localePath("sr", "/projects/mango")).toBe("/projekti/mango");
    expect(localePath("en", "/projects/mango")).toBe("/en/projects/mango");
    expect(localePath("sr", "/services/web")).toBe("/usluge/izrada-sajtova");
    expect(localePath("en", "/services/web")).toBe("/en/services/web-development");
    expect(localePath("sr", "/about#education")).toBe("/o-meni#education");
    expect(localePath("sr", "/cv")).toBe("/cv");
  });
});

describe("alternatesFor", () => {
  it("lists every locale plus x-default", () => {
    const alt = alternatesFor("en", "/projects");
    expect(alt.canonical).toBe("/en/projects");
    expect(alt.languages).toEqual({
      sr: "/projekti",
      en: "/en/projects",
      "x-default": "/projekti",
    });
  });
});

describe("pageMetadata", () => {
  it("points Open Graph at the rendered image for that locale", () => {
    const meta = pageMetadata({
      locale: "en",
      path: "/about",
      title: "About",
      description: "d",
      ogKey: "about",
    });
    expect(meta.openGraph?.title).toBe("About | Nikola Šepić");
    expect(meta.openGraph?.images).toEqual([
      expect.objectContaining({ url: "/og/en-about.jpg", width: 1200, height: 630 }),
    ]);
  });
});

describe("Open Graph images", () => {
  const keys = [
    "home",
    "projects",
    "services",
    "about",
    "cv",
    "contact",
    "blog",
    "privacy",
    ...projects.map((p) => `project-${p.slug}`),
    ...posts.map((p) => `post-${p.slug.sr}`),
  ];
  it.each(routing.locales.flatMap((l) => keys.map((k) => `${l}-${k}.jpg`)))(
    "%s exists",
    (file) => {
      expect(existsSync(`public/og/${file}`)).toBe(true);
    },
  );
});

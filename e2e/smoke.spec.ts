import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const routes = [
  "/",
  "/projekti",
  "/usluge",
  "/usluge/izrada-sajtova",
  "/usluge/google-ads",
  "/usluge/meta-ads",
  "/usluge/seo",
  "/o-meni",
  "/cv",
  "/kontakt",
  "/privatnost",
];

for (const route of routes) {
  test(`renders ${route} in Serbian and passes axe`, async ({ page }) => {
    const response = await page.goto(route);
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("lang", "sr");
    await expect(page.locator("h1")).toBeVisible();
    await page.waitForLoadState("networkidle");

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
}

test("English version is served under /en", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("h1")).toContainText("and bring them users.");
});

test("language switcher keeps the current page", async ({ page }) => {
  await page.goto("/usluge/izrada-sajtova");
  const menuButton = page.getByRole("button", { name: /meni|menu/i });
  if (await menuButton.isVisible()) await menuButton.click();
  await page
    .getByRole("link", { name: /Jezik/ })
    .filter({ visible: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/en\/services\/web-development$/);
});

test("old Serbian URLs with English slugs redirect permanently", async ({ request }) => {
  for (const [from, to] of [
    ["/projects", "/projekti"],
    ["/projects/medical-time", "/projekti/medical-time"],
    ["/services", "/usluge"],
    ["/about", "/o-meni"],
    ["/contact", "/kontakt"],
    ["/privacy", "/privatnost"],
  ]) {
    const response = await request.get(from, { maxRedirects: 0 });
    expect(response.status(), from).toBe(308);
    expect(response.headers().location, from).toMatch(new RegExp(`${to}$`));
  }
});

test("skip link is the first focusable element", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).toHaveAttribute("href", "#content");
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
});

test("tabbing in either direction exposes each project link", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Odbij" }).click();
  const track = page.locator("#projekti .hpin-viewport");
  const links = track.locator("a");
  await track.focus();
  const count = await links.count();
  expect(count).toBeGreaterThan(1);
  for (const direction of [1, -1]) {
    for (let i = direction === 1 ? 0 : count - 2; i >= 0 && i < count; i += direction) {
      await page.keyboard.press(direction === 1 ? "Tab" : "Shift+Tab");
      const link = links.nth(i);
      await expect(link).toBeFocused();
      await expect
        .poll(() =>
          link.evaluate((el) => {
            const rect = el.getBoundingClientRect();
            return rect.left >= -1 && rect.right <= innerWidth + 1;
          }),
        )
        .toBe(true);
    }
  }
});

test.describe("animated projects with the cookie banner open", () => {
  test.use({ reducedMotion: "no-preference", viewport: { width: 1366, height: 768 } });
  test("keyboard focus stays on a visible project link", async ({ page, isMobile }) => {
    test.skip(isMobile, "the pinned animation runs on desktop");
    await page.goto("/");
    const banner = page.getByRole("region", { name: /kolačić/i });
    await expect(banner).toBeVisible();
    const track = page.locator("#projekti[data-pinned] .hpin-viewport");
    await track.focus();
    const links = track.locator("a");
    let previous = -1;
    for (const i of [0, 1, 2, 1, 0]) {
      await page.keyboard.press(i > previous ? "Tab" : "Shift+Tab");
      previous = i;
      const link = links.nth(i);
      await expect(link).toBeFocused();
      await expect
        .poll(() =>
          link.evaluate((el) => {
            const r = el.getBoundingClientRect();
            return el.contains(
              document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2),
            );
          }),
        )
        .toBe(true);
    }
  });
});

test("the open cookie banner leaves the focused form and footer accessible", async ({
  page,
}) => {
  await page.goto("/kontakt");
  const banner = page.getByRole("region", { name: /kolačić/i });
  await expect(banner).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator("html")
        .evaluate((el) =>
          parseFloat(getComputedStyle(el).getPropertyValue("--consent-height")),
        ),
    )
    .toBeGreaterThan(0);
  for (const target of [
    page.locator("textarea"),
    page.getByRole("button", { name: "Podešavanja kolačića" }),
  ]) {
    await target.focus();
    await expect(target).toBeFocused();
    await expect
      .poll(async () => {
        const box = await target.boundingBox();
        const overlay = await banner.boundingBox();
        return box && overlay && box.y >= 0 && box.y + box.height <= overlay.y;
      })
      .toBe(true);
  }
  await banner.getByRole("button", { name: "Odbij" }).click();
  await expect
    .poll(() =>
      page
        .locator("html")
        .evaluate((el) => el.style.getPropertyValue("--consent-height")),
    )
    .toBe("");
});

test("sitemap and robots exist", async ({ request }) => {
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  expect(await sitemap.text()).toContain("<urlset");

  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain("Sitemap:");
});

test("consent banner stores the choice and the footer reopens it", async ({ page }) => {
  await page.goto("/o-meni");
  const banner = page.getByRole("region", { name: /kolačić/i });
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "Odbij" }).click();
  await expect(banner).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem("sepic-consent"))).toBe("denied");

  await page.reload();
  await expect(banner).toBeHidden();
  const settings = page.getByRole("button", { name: "Podešavanja kolačića" });
  await settings.focus();
  await page.keyboard.press("Enter");
  await expect(banner).toBeVisible();
  await expect(banner).toBeFocused();
  await banner.getByRole("button", { name: "Odbij" }).click();
  await expect(settings).toBeFocused();
});

test("every page has its own Open Graph image", async ({ page }) => {
  await page.goto("/en/projects/medical-time");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    /\/og\/en-project-medical-time\.jpg$/,
  );
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    "Medical Time: hospital website and Google Ads | Nikola Šepić",
  );
});

test("email and phone never appear in plain HTML outside the CV", async ({ request }) => {
  for (const route of [
    "/",
    "/o-meni",
    "/usluge",
    "/usluge/google-ads",
    "/kontakt",
    "/projekti/medical-time",
  ]) {
    const html = await (await request.get(route)).text();
    expect(html, route).not.toContain("sepicnikola@gmail.com");
    expect(html, route).not.toContain("7624");
  }
});

test("structured data: home graph and case study breadcrumbs", async ({ request }) => {
  const ld = async (route: string) => {
    const html = await (await request.get(route)).text();
    return [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)]
      .map((m) => m[1])
      .join(" ");
  };
  expect(await ld("/")).toContain('"@type":"WebSite"');
  expect(await ld("/projekti/medical-time")).toContain('"@type":"BreadcrumbList"');
  const service = await ld("/usluge/seo");
  for (const type of ["Service", "BreadcrumbList", "FAQPage"]) {
    expect(service).toContain(`"@type":"${type}"`);
  }
});

test("mobile menu hides the consent banner until it closes", async ({ page }) => {
  await page.goto("/o-meni");
  const menuButton = page.locator('button[aria-controls="mobile-menu"]');
  await expect(menuButton).toHaveText("Meni");
  test.skip(!(await menuButton.isVisible()), "the menu bar only exists on phones");
  const banner = page.getByRole("region", { name: /kolačić/i });
  await expect(banner).toBeVisible();
  await menuButton.click();
  await expect(banner).toBeHidden();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("link").first()).toBeFocused();
  await expect(menuButton).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(banner).toBeVisible();
  await expect(menuButton).toBeFocused();
  await expect(menuButton).toHaveAttribute("aria-expanded", "false");
});

test("keyboard filters projects and moves focus to a revealed contact", async ({
  page,
}) => {
  await page.goto("/projekti");
  await page.getByRole("button", { name: "Odbij" }).click();
  const filters = page.locator("[data-filter]");
  for (const button of await filters.all()) {
    const group = await button.getAttribute("data-filter");
    await button.focus();
    await page.keyboard.press("Space");
    await expect(button).toHaveAttribute("aria-pressed", "true");
    const shown = page.locator("[data-group]:visible");
    await expect(shown.first()).toBeVisible();
    if (group !== "all")
      await expect(
        page.locator(`[data-group]:not([data-group="${group}"]):visible`),
      ).toHaveCount(0);
  }
  await page.goto("/kontakt");
  const email = page.getByRole("button", { name: "Prikaži mejl" });
  await email.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator('main a[href^="mailto:"]')).toBeFocused();
});

# sepic.me

Personal site of Nikola Šepić: web developer and digital marketing specialist from Belgrade.
Serbian is the default language at `/`, English lives under `/en`.

## Stack

Next.js 16 (App Router), TypeScript, Tailwind CSS 4, next-intl and Three.js.

## Hosting

GitHub Pages serves the bilingual site at `https://sepic.me`. The CI workflow builds
`main` with `NEXT_PUBLIC_GITHUB_PAGES=true` and `NEXT_PUBLIC_SITE_URL=https://sepic.me`.
After `npm run build`, run `node scripts/pages.mjs` to assemble the static site in
`.next/pages-site`. Serve that directory at the root of a static web server to test it.
The script uses each prerendered page's canonical URL to preserve the localized routes.

Vercel still builds the standard Next.js app from the same branch. Its production
endpoint handles form submissions from Pages. Keep the mail credentials on Vercel.
If either domain changes, update `lib/contact-endpoint.ts` and the Pages build settings.

## Commands

```bash
npm install
npm run dev        # http://localhost:3000
npm run check      # lint, typecheck, unit tests, formatting
npm run e2e        # Playwright smoke tests with axe accessibility checks
npm run build
```

## Structure

```
app/[locale]/      routes (sr default, en prefixed)
components/        shared UI
content/           site data and case studies (single source for the site and the CV)
i18n/, messages/   routing and translations
lib/               config and helpers
blender/           scripts that build, bake and export the room scene
scripts/           CV generator, screenshot tooling
e2e/               Playwright tests
```

The previous Windows 95 themed version of the site is kept on the `legacy-win95` branch.

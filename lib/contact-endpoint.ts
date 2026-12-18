// The Next.js deployment keeps the mail credentials and handles both versions of the form.
export const pagesOrigin = "https://sepic.me";
export const apiOrigin = "https://portfolio-peach-six-ro1gqs37i3.vercel.app";
export const contactEndpoint =
  process.env.NEXT_PUBLIC_GITHUB_PAGES === "true"
    ? apiOrigin + "/api/contact"
    : "/api/contact";

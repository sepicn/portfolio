import { createElement, type ComponentProps } from "react";
import { useLocale } from "next-intl";
import { createNavigation } from "next-intl/navigation";
import { resolveHref } from "./paths";
import { routing } from "./routing";

const navigation = createNavigation(routing);

export const { redirect, usePathname, useRouter, getPathname } = navigation;

type BaseLinkProps = ComponentProps<typeof navigation.Link>;

export type AppHref = BaseLinkProps["href"];

// Pages has no Next server for route prefetches or client navigation.
function StaticLink({ href, locale, ...rest }: BaseLinkProps) {
  const current = useLocale();
  const path = getPathname({
    locale: locale ?? current,
    href: href as Parameters<typeof getPathname>[0]["href"],
  });
  const url = new URL(path, "https://sepic.me");
  if (!url.pathname.endsWith("/")) url.pathname += "/";
  if (typeof href === "object" && href.hash) url.hash = href.hash;
  return createElement("a", { ...rest, href: url.pathname + url.search + url.hash });
}

export function Link({
  href,
  ...rest
}: Omit<BaseLinkProps, "href"> & { href: AppHref | string }) {
  const Component =
    process.env.NEXT_PUBLIC_GITHUB_PAGES === "true" ? StaticLink : navigation.Link;
  return createElement(Component, {
    ...rest,
    href: typeof href === "string" ? resolveHref(href) : href,
  } as BaseLinkProps);
}

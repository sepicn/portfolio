"use client";

import { useEffect, useRef } from "react";
import { bindMenu } from "./mobile-menu";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { NavLinks } from "./nav-links";
import { LocaleSwitcher } from "./locale-switcher";
import { cvPdf } from "@/lib/cv";

export function MobileBar() {
  const t = useTranslations("nav");
  const locale = useLocale();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (root.current) return bindMenu(root.current);
  }, []);

  const cell =
    "flex min-h-[52px] items-center justify-center border-r border-rule-dark font-mono text-[13px] tracking-[0.05em] uppercase";

  return (
    <div ref={root} data-mobile-nav="" className="lg:hidden">
      <dialog
        id="mobile-menu"
        aria-label={t("menu")}
        className="dark-sheet fixed inset-0 z-40 m-0 h-dvh max-h-none w-full max-w-none flex-col overflow-y-auto border-0 px-5 pb-6 open:flex"
      >
        <nav aria-label={t("main")} className="mt-auto flex flex-col">
          <NavLinks className="border-b border-rule-dark py-4 text-[34px] font-medium tracking-[-0.03em] aria-[current=page]:text-blue-2" />
        </nav>
        <div className="mt-6 flex items-center justify-between font-mono text-[13px] uppercase">
          <LocaleSwitcher className="flex text-paper" />
          <Link href="/cv" className="text-paper/80">
            {t("cvOnline")}
          </Link>
        </div>
        <button
          type="button"
          className="mt-6 min-h-[52px] border border-paper font-mono uppercase"
          data-dismiss=""
        >
          {t("closeMenu")}
        </button>
      </dialog>
      <nav
        aria-label={t("quick")}
        className="fixed inset-x-3 bottom-3 z-50 grid grid-cols-3 border border-ink bg-ink text-paper shadow-[0_12px_30px_-10px_oklch(0.2_0.04_265/0.5)]"
      >
        <button
          type="button"
          className={cell}
          aria-expanded="false"
          aria-haspopup="dialog"
          aria-controls="mobile-menu"
        >
          {t("menuShort")}
        </button>
        <a
          href={cvPdf(locale)}
          id="cv-pdf-mobile"
          download
          aria-label={t("cvPdfLabel")}
          className={cell}
        >
          CV (PDF)
        </a>
        <Link href="/contact" className={`${cell} border-r-0 bg-blue`}>
          {t("write")}
        </Link>
      </nav>
    </div>
  );
}

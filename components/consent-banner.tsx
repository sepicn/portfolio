"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import {
  CONSENT_OPEN_EVENT,
  readConsent,
  saveConsent,
  type ConsentChoice,
} from "@/lib/consent";

export function ConsentBanner({ privacy }: { privacy: string }) {
  const dialog = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const t = useTranslations("consent");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (readConsent() === null) setOpen(true);
    const reopen = () => {
      trigger.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setOpen(true);
      requestAnimationFrame(() => dialog.current?.focus());
    };
    window.addEventListener(CONSENT_OPEN_EVENT, reopen);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, reopen);
  }, []);

  // Reserve the actual banner height for focus scrolling, including at text
  // zoom and after switching language. The fixed mobile bar has its own gap.
  useEffect(() => {
    const panel = dialog.current;
    if (!open || !panel) return;
    const root = document.documentElement;
    const resize = new ResizeObserver(() => {
      root.style.setProperty("--consent-height", panel.offsetHeight + "px");
    });
    resize.observe(panel);
    // Browsers can leave a partially visible field behind a fixed overlay.
    const reveal = (event: FocusEvent) => {
      const field = event.target;
      if (!(field instanceof HTMLElement) || !field.matches("input, textarea")) return;
      const edge = panel.getBoundingClientRect().top - 8;
      const rect = field.getBoundingClientRect();
      if (rect.bottom > edge && rect.height < edge - 8) {
        window.scrollBy({ top: rect.bottom - edge, behavior: "instant" });
      }
    };
    document.addEventListener("focusin", reveal);
    return () => {
      resize.disconnect();
      root.style.removeProperty("--consent-height");
      document.removeEventListener("focusin", reveal);
    };
  }, [open]);

  if (!open) return null;

  const choose = (choice: ConsentChoice) => {
    saveConsent(choice);
    setOpen(false);
    trigger.current?.focus();
    trigger.current = null;
  };

  return (
    <section
      role="region"
      ref={dialog}
      tabIndex={-1}
      aria-label={t("label")}
      className="fixed inset-x-3 bottom-20 z-50 mx-auto max-h-[45dvh] max-w-xl overflow-y-auto border border-ink bg-paper p-5 text-[15px] text-ink-2 shadow-[0_20px_40px_-20px_oklch(0.2_0.04_265/0.45)] in-data-[menu=open]:hidden lg:bottom-5"
    >
      <p className="tag">{t("eyebrow")}</p>
      <p className="mt-2">
        {t("text")}{" "}
        <a href={privacy} className="text-ink underline underline-offset-4">
          {t("more")}
        </a>
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => choose("granted")}
          className="btn btn-primary justify-center"
        >
          {t("accept")}
        </button>
        <button
          type="button"
          onClick={() => choose("denied")}
          className="btn btn-ghost justify-center"
        >
          {t("decline")}
        </button>
      </div>
    </section>
  );
}

export function ConsentSettingsButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(CONSENT_OPEN_EVENT))}
      className="hover:text-paper"
    >
      {label}
    </button>
  );
}

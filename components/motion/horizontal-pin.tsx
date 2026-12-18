"use client";

import { useEffect, useRef } from "react";

export function HorizontalPin({
  head,
  children,
  id,
  ruler,
  labelledBy,
  className = "",
  trackClassName = "",
}: {
  head: React.ReactNode;
  children: React.ReactNode;
  id?: string;
  ruler?: string;
  labelledBy?: string;
  className?: string;
  trackClassName?: string;
}) {
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    if (section.current) return bindHorizontal(section.current);
  }, []);

  return (
    <section
      ref={section}
      id={id}
      data-ruler={ruler}
      aria-labelledby={labelledBy}
      className={`hpin relative ${className}`}
    >
      <div className="hpin-sticky">
        {head}
        <div
          className="hpin-viewport"
          tabIndex={0}
          role="group"
          aria-labelledby={labelledBy}
        >
          <div className={`hpin-track ${trackClassName}`}>{children}</div>
        </div>
      </div>
    </section>
  );
}

export function bindHorizontal(outer: HTMLElement) {
  const inner = outer.querySelector<HTMLElement>(".hpin-viewport");
  const row = outer.querySelector<HTMLElement>(".hpin-track");
  if (!row || !inner) return;
  // Short viewports need the full natural height of the cards and headings.
  const wide = window.matchMedia("(min-width: 1024px) and (min-height: 700px)");
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  let distance = 0;
  let sizing = 0;
  let positions: { item: HTMLElement; center: number; width: number }[] = [];

  const items = () => [...row.children] as HTMLElement[];

  const measure = () => {
    cancelAnimationFrame(sizing);
    if (!wide.matches || calm.matches) {
      if (!outer.hasAttribute("data-pinned")) return;
      outer.removeAttribute("data-pinned");
      outer.style.height = "";
      row.style.transform = "";
      items().forEach((item) => item.style.removeProperty("--v"));
      return;
    }
    if (!outer.hasAttribute("data-pinned")) {
      outer.setAttribute("data-pinned", "");
      sizing = requestAnimationFrame(measure);
      return;
    }
    // Measure untransformed cards once per resize. Scrolling then only
    // needs a single geometry read, before writing any transforms.
    const left = inner.getBoundingClientRect().left;
    positions = items().map((item) => {
      const width = item.offsetWidth;
      return { item, width, center: left + item.offsetLeft + width / 2 };
    });
    distance = Math.max(0, row.scrollWidth - inner.clientWidth);
    outer.style.height = `${distance + window.innerHeight}px`;
    request();
  };

  const paint = () => {
    frame = 0;
    if (!outer.hasAttribute("data-pinned")) return;
    const rect = outer.getBoundingClientRect();
    const run = Math.max(1, distance);
    const p = Math.min(1, Math.max(0, -rect.top / run));
    row.style.transform = `translate3d(${-p * distance}px, 0, 0)`;
    const vw = window.innerWidth;
    for (const card of positions) {
      const center = card.center - p * distance;
      const v =
        1 -
        Math.min(
          1,
          Math.max(0, Math.abs(center - vw * 0.5) - card.width * 0.25) / (vw * 0.6),
        );
      card.item.style.setProperty("--v", v.toFixed(3));
    }
  };

  const request = () => {
    if (!frame) frame = requestAnimationFrame(paint);
  };
  // A sliver of the next card can be visible without its link being visible.
  // Move the native scroller to that card, including on a backwards Tab.
  const follow = (event: FocusEvent) => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.matches(":focus-visible")) return;
    const rect = target.getBoundingClientRect();
    if (!outer.hasAttribute("data-pinned")) {
      const bounds = inner.getBoundingClientRect();
      if (rect.left < bounds.left || rect.right > bounds.right) {
        const card = items().find((item) => item.contains(target));
        if (card) inner.scrollTo({ left: card.offsetLeft, behavior: "instant" });
      }
      return;
    }
    // Pinned tracks translate with vertical scrolling instead.
    if (
      rect.left >= 0 &&
      rect.right <= window.innerWidth &&
      rect.top >= 0 &&
      rect.top < window.innerHeight
    )
      return;
    const offset =
      rect.left - row.getBoundingClientRect().left + (rect.width - window.innerWidth) / 2;
    const y =
      window.scrollY +
      outer.getBoundingClientRect().top +
      Math.max(0, Math.min(distance, offset));
    window.scrollTo({ top: y, behavior: "instant" });
    paint();
  };
  row.addEventListener("focusin", follow);
  const ro = new ResizeObserver(measure);
  ro.observe(row);
  ro.observe(inner);
  window.addEventListener("resize", measure);
  window.addEventListener("scroll", request, { passive: true });
  calm.addEventListener("change", measure);
  wide.addEventListener("change", measure);
  return () => {
    cancelAnimationFrame(frame);
    cancelAnimationFrame(sizing);
    window.removeEventListener("resize", measure);
    ro.disconnect();
    row.removeEventListener("focusin", follow);
    window.removeEventListener("scroll", request);
    calm.removeEventListener("change", measure);
    wide.removeEventListener("change", measure);
  };
}

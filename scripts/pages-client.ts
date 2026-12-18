import { h, hydrate, type ComponentType } from "preact";
import { decodeContact } from "@/components/reveal-contact";
import { measure } from "@/lib/analytics";
import { widgets } from "@/components/widgets";
import { bindHorizontal } from "@/components/motion/horizontal-pin";
import { bindProcess } from "@/components/motion/process-pin";
import { bindMenu } from "@/components/mobile-menu";
import { bindFilters } from "@/components/projects/filters";

// Pages uses ordinary links. Attach behavior to the existing HTML without
// downloading the Next router, server component payloads or React DOM.
document.querySelectorAll<HTMLElement>("[data-mobile-nav]").forEach(bindMenu);
document.querySelectorAll<HTMLElement>("[data-filters]").forEach(bindFilters);
document.querySelectorAll<HTMLElement>(".hpin").forEach(bindHorizontal);
document
  .querySelectorAll<HTMLElement>(".process-pin")
  .forEach((section) =>
    bindProcess(section, section.querySelectorAll("[data-step]").length),
  );
for (const root of document.querySelectorAll<HTMLElement>("[data-widget]")) {
  const name = root.dataset.widget as keyof typeof widgets;
  if (!Object.hasOwn(widgets, name)) throw new Error("Unknown widget: " + name);
  const Component = widgets[name] as unknown as ComponentType;
  hydrate(h(Component, JSON.parse(root.dataset.props!)), root);
}

// The public CV must print with a working address. Rendering it here keeps
// Cloudflare's automatic email rewrite from injecting a second, blocked script.
for (const link of document.querySelectorAll<HTMLAnchorElement>("a[data-cv-email]")) {
  const address = decodeContact(link.dataset.cvEmail!);
  link.href = "mailto:" + address;
  link.textContent = address;
  link.addEventListener("click", () =>
    measure({ name: "contact_click", method: "email" }),
  );
}

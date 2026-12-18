import { h, hydrate, type ComponentType } from "preact";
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

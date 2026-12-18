import { measure } from "@/lib/analytics";

export function bindFilters(toolbar: HTMLElement) {
  const buttons = toolbar.querySelectorAll<HTMLButtonElement>("[data-filter]");
  const cards = toolbar.nextElementSibling?.querySelectorAll<HTMLElement>("[data-group]");
  function select(event: MouseEvent) {
    if (!(event.target instanceof Element)) return;
    const filter = event.target.closest<HTMLElement>("[data-filter]")?.dataset.filter;
    if (
      filter !== "all" &&
      filter !== "client" &&
      filter !== "saas" &&
      filter !== "personal"
    )
      return;
    buttons.forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.filter === filter)),
    );
    cards?.forEach((card) => {
      card.hidden = filter !== "all" && card.dataset.group !== filter;
    });
    measure({ name: "project_filter", filter });
  }
  toolbar.addEventListener("click", select);
  return () => toolbar.removeEventListener("click", select);
}

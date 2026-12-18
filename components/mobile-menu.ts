export function bindMenu(root: HTMLElement) {
  const panel = root.querySelector<HTMLDialogElement>("dialog")!;
  const button = root.querySelector<HTMLButtonElement>("[aria-controls]")!;
  const wide = window.matchMedia("(min-width: 1024px)");
  const reset = () => {
    button.setAttribute("aria-expanded", "false");
    delete document.documentElement.dataset.menu;
  };
  const open = () => {
    panel.showModal();
    button.setAttribute("aria-expanded", "true");
    document.documentElement.dataset.menu = "open";
  };
  const close = () => panel.close();
  const navigate = (event: MouseEvent) => {
    if (event.target instanceof Element && event.target.closest("a,[data-dismiss]"))
      close();
  };
  button.addEventListener("click", open);
  panel.addEventListener("close", reset);
  panel.addEventListener("click", navigate);
  wide.addEventListener("change", close);
  return () => {
    reset();
    button.removeEventListener("click", open);
    panel.removeEventListener("close", reset);
    panel.removeEventListener("click", navigate);
    wide.removeEventListener("change", close);
  };
}

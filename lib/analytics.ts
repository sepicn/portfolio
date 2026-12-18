import type { ConsentChoice } from "./consent";

const configured = process.env.NEXT_PUBLIC_GTM_ID ?? "GTM-N8HZMPBW";
export const gtmId =
  process.env.NODE_ENV === "production" && /^GTM-[A-Z0-9]{4,12}$/.test(configured)
    ? configured
    : "";
const measurementId = "G-NT8HP6XPH7";
const disable = `ga-disable-${measurementId}` as const;
const pendingSelection = "sepic-selection";
type TagWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...params: unknown[]) => void;
  [disable]?: boolean;
};
let enabled = false;

export function updateMeasurement(choice: ConsentChoice | null) {
  if (!gtmId) return;
  const w = window as TagWindow;
  const accepted = choice === "granted";
  if (enabled === accepted) return;
  enabled = accepted;
  w[disable] = !accepted;
  const layer = (w.dataLayer ??= []);
  if (!w.gtag) {
    w.gtag = function () {
      // Google tag commands must be pushed as an Arguments object.
      // eslint-disable-next-line prefer-rest-params
      layer.push(arguments);
    };
    w.gtag("consent", "default", {
      analytics_storage: "denied",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    w.gtag("set", "ads_data_redaction", true);
  }
  w.gtag("consent", "update", { analytics_storage: accepted ? "granted" : "denied" });
  if (!accepted) {
    for (const cookie of document.cookie.split(";")) {
      const name = cookie.trim().split("=")[0];
      if (!/^_ga(?:_|$)/.test(name)) continue;
      for (const suffix of ["", "; Domain=sepic.me"]) {
        document.cookie = name + "=; Path=/; Max-Age=0" + suffix;
      }
    }
    return;
  }
  if (document.getElementById("sepic-gtm")) return;
  // The published container initializes the Google tag and owns page_view,
  // file_download and outgoing clicks. A second config would double count.
  layer.push({ "gtm.start": Date.now(), event: "gtm.js" });
  const tag = document.createElement("script");
  tag.id = "sepic-gtm";
  tag.async = true;
  tag.src = "https://www.googletagmanager.com/gtm.js?id=" + gtmId;
  document.head.appendChild(tag);
  recordArrival();
}

type PortfolioEvent =
  | {
      name: "select_content";
      content_type: "navigation" | "project" | "service" | "article" | "language";
      content_id: string;
    }
  | { name: "contact_reveal" | "contact_click"; method: "email" | "phone" | "whatsapp" }
  | { name: "project_filter"; filter: "all" | "client" | "saas" | "personal" }
  | { name: "generate_lead"; topic: "job" | "project" | "marketing" };

export function measure({ name, ...fields }: PortfolioEvent) {
  if (!enabled) return;
  (window as TagWindow).gtag?.("event", name, { send_to: measurementId, ...fields });
}

export function onLinkClick(event: MouseEvent) {
  if (!enabled || !(event.target instanceof Element)) return;
  const a = event.target.closest("a");
  if (
    !a ||
    a.origin !== location.origin ||
    a.hasAttribute("download") ||
    !a.getAttribute("href")?.startsWith("/")
  )
    return;
  const path = a.pathname.replace(/\/$/, "") || "/";
  if (!/^\/[a-z0-9/-]*$/.test(path)) return;
  // A static page unloads before GA can flush batched events. On Pages
  // count a regular link once at its destination without delaying the click.
  if (
    process.env.NEXT_PUBLIC_GITHUB_PAGES === "true" &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey &&
    !event.altKey &&
    !a.target &&
    !event.defaultPrevented &&
    a.pathname !== location.pathname
  ) {
    try {
      sessionStorage.setItem(
        pendingSelection,
        JSON.stringify({ path, language: Boolean(a.hreflang), time: Date.now() }),
      );
      return;
    } catch {
      // In private browsing, fall back to direct measurement.
    }
  }
  selectContent(path, Boolean(a.hreflang));
}

function recordArrival() {
  try {
    const raw = sessionStorage.getItem(pendingSelection);
    if (!raw) return;
    sessionStorage.removeItem(pendingSelection);
    const { path, language, time } = JSON.parse(raw);
    if (typeof time !== "number" || Math.abs(Date.now() - time) > 30000) return;
    if (
      path !== (location.pathname.replace(/\/$/, "") || "/") ||
      !/^\/[a-z0-9/-]*$/.test(path)
    )
      return;
    selectContent(path, language === true);
  } catch {
    // Expired or unavailable session data must never block navigation.
  }
}

function selectContent(path: string, language: boolean) {
  const content_type = language
    ? "language"
    : /^\/(projekti|en\/projects)\//.test(path)
      ? "project"
      : /^\/(usluge|en\/services)\//.test(path)
        ? "service"
        : /^\/(en\/)?blog\//.test(path)
          ? "article"
          : "navigation";
  measure({ name: "select_content", content_type, content_id: path });
}

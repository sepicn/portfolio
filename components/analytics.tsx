"use client";

import { useEffect } from "react";
import { onLinkClick, updateMeasurement } from "@/lib/analytics";
import {
  CONSENT_CHANGE_EVENT,
  CONSENT_KEY,
  readConsent,
  type ConsentChoice,
} from "@/lib/consent";

export function Analytics() {
  useEffect(() => {
    const changed = (event: Event) =>
      updateMeasurement((event as CustomEvent<ConsentChoice>).detail);
    const sync = (event: StorageEvent) => {
      if (event.key === CONSENT_KEY || event.key === null)
        updateMeasurement(readConsent());
    };
    updateMeasurement(readConsent());
    window.addEventListener(CONSENT_CHANGE_EVENT, changed);
    window.addEventListener("storage", sync);
    document.addEventListener("click", onLinkClick, true);
    return () => {
      window.removeEventListener(CONSENT_CHANGE_EVENT, changed);
      window.removeEventListener("storage", sync);
      document.removeEventListener("click", onLinkClick, true);
    };
  }, []);
  return null;
}

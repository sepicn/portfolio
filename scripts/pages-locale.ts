// The interactive widgets use plain translated strings, not ICU formatters.
const messages = JSON.parse(document.body.dataset.messages!);
export function useLocale() {
  return document.documentElement.lang;
}
export function usePathname() {
  return location.pathname;
}
export function useTranslations(namespace: string) {
  return (key: string) => {
    const text = key.split(".").reduce((obj, part) => obj[part], messages[namespace]);
    if (typeof text !== "string")
      throw new Error("Missing translation: " + namespace + "." + key);
    return text;
  };
}

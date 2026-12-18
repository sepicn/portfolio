import "altcha/external";
import "altcha/i18n/sr";
import "altcha/altcha.css";

// The translated HTML footer requires innerHTML. Keep the accessible checkbox
// and logo without granting a site-wide TrustedHTML conversion.
globalThis.$altcha.defaults.set("hideFooter", true);

globalThis.$altcha.algorithms.set(
  "PBKDF2/SHA-256",
  () => new Worker("/altcha-worker.js"),
);

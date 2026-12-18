import { copyFileSync } from "node:fs";

// Serve the packaged worker on our own origin, without a blob URL or CDN.
copyFileSync("node_modules/altcha/dist/workers/pbkdf2.js", "public/altcha-worker.js");

import { cpSync, mkdirSync } from "node:fs";
const out = "dist/MediShip/";
mkdirSync(out, { recursive: true });
for (const file of [
  "sw.js",
  "manifest.webmanifest",
  "index.html",
  "about.html",
  "contact.html",
  "style.css",
  "script.js",
  "catalog.js",
  "medicines.js",
  "medicines.json",
  "clinical.js",
  "ui.js",
  "document.js",
  "logo.svg",
  "empty.svg",
  "vendor",
])
  cpSync(file, out + file, { recursive: true });

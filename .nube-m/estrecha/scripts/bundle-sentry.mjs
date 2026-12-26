#!/usr/bin/env node
/** Empaqueta lo que la app usa de @sentry/browser como IIFE global (Sentry) en public/vendor/ */
import esbuild from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = path.join(root, "public", "vendor", "sentry.bundle.min.js");

/* Solo lo que se usa (24/12/2026). Entrando por el index.js del paquete, el IIFE exportaba TODO y esbuild no
   podía quitar nada: grabación de pantalla, formulario de opiniones y trazas viajaban en cada actualización
   (351 KB) sin que la app los tocara. `init` trae sus integraciones de serie, así que los avisos no cambian.
   La app usa las dos primeras; las demás las necesita tests/logs-privacidad.test.mjs para ensuciar el
   ámbito y comprobar que nada privado sale. Ya van dentro del núcleo: no quitarlas por peso. */
const usado = [
  "init", "captureException",
  "SDK_VERSION", "addBreadcrumb", "close", "flush", "getCurrentScope", "setContext", "setExtra", "setUser",
];

await esbuild.build({
  stdin: { contents: `export { ${usado.join(", ")} } from "@sentry/browser";`, resolveDir: root },
  bundle: true,
  format: "iife",
  globalName: "Sentry",
  outfile: out,
  minify: true,
  sourcemap: false,
  target: ["es2020"],
});
console.log("✅ vendor/sentry.bundle.min.js");

import { defineConfig, devices } from "@playwright/test";
import crypto from "node:crypto";
import { conFreno, frenoRed } from "./scripts/freno-red.mjs";

/* Arnés WebKit a tamaño de iPhone, y de iPad a petición (2026-12-03). Mismo esquema que
   `playwright.config.mjs` (puerto derivado del cwd, `serve public`, precarga que cierra ficheros), pero:
   - motor WebKit con `devices["iPhone 14"]` y SIEMPRE headless;
   - salida y report propios en `test-results-ios/` para no pisar la suite de Chromium.
   OJO: WebKit de Playwright en Windows NO es Safari de iOS. No reproduce el modo «pantalla de
   inicio», ni `env(safe-area-inset-*)` reales, ni el teclado. Lo que pase aquí es un mínimo.

   Por defecto corre `e2e-ios/`. Con `MC_IOS_TESTDIR=e2e` corre specs de la suite normal bajo
   WebKit (p. ej. `MC_IOS_TESTDIR=e2e npx playwright test --config=playwright.ios.config.mjs smoke`).
   El puerto va +300 respecto al de Chromium para no reutilizar su servidor. */
const PUERTO = process.env.MC_E2E_PORT
  ? Number(process.env.MC_E2E_PORT)
  : 4473 + (parseInt(crypto.createHash("sha1").update(process.cwd()).digest("hex").slice(0, 6), 16) % 300);
const BASE = "http://127.0.0.1:" + PUERTO;

export default defineConfig({
  testDir: process.env.MC_IOS_TESTDIR || "e2e-ios",
  timeout: 60_000,
  retries: 0,
  reporter: [["list"], ["json", { outputFile: process.env.MC_E2E_REPORT || "test-results-ios/playwright.json" }], ["./scripts/freno-red.mjs"]],
  outputDir: process.env.MC_E2E_OUTPUT_DIR || "test-results-ios/out",
  use: {
    ...devices["iPhone 14"],
    baseURL: BASE,
    headless: true,
    trace: "off",
    // Ninguna prueba sale de este PC, y aquí es donde pasó: el porqué, en scripts/freno-red.mjs.
    launchOptions: await conFreno(),
    proxy: await frenoRed(),
  },
  webServer: {
    command: "npx --yes serve public -l " + PUERTO,
    env: { ...process.env, NODE_OPTIONS: ((process.env.NODE_OPTIONS || "") + " --require ./scripts/e2e-serve-cierra.cjs").trim() },
    url: BASE,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
  /* `MC_IOS_CONTROL=1` añade un proyecto de control (Chromium con el mismo viewport de iPhone): si
     algo falla en los dos, no es propio de Safari. Sin la variable, solo WebKit.

     `MC_IOS_IPAD=1` añade el iPad en vertical y en horizontal (`devices["iPad (gen 7)"]`, el de
     10,2": 810x1080). Va a petición (`--project=webkit-ipad`). El humo solo escribe en
     `docs/ios/capturas/` con el iPhone; las de los demás proyectos van a `test-results-ios/capturas/`. */
  projects: [
    { name: "webkit", use: { ...devices["iPhone 14"], browserName: "webkit", headless: true } },
    ...(process.env.MC_IOS_CONTROL ? [{ name: "chromium-control", use: { ...devices["iPhone 14"], browserName: "chromium", headless: true } }] : []),
    ...(process.env.MC_IOS_IPAD ? [
      { name: "webkit-ipad", use: { ...devices["iPad (gen 7)"], browserName: "webkit", headless: true } },
      { name: "webkit-ipad-horizontal", use: { ...devices["iPad (gen 7) landscape"], browserName: "webkit", headless: true } },
    ] : []),
  ],
});

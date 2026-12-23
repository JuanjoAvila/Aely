// La config de siempre, con el WebKit de escritorio en vez de Chromium.
import { devices } from "@playwright/test";
import base from "../../playwright.config.mjs";
export default { ...base, testDir: "../../e2e", outputDir: "../../test-results",
  reporter: [["list"]],
  webServer: { ...base.webServer, cwd: "../..", env: { ...process.env } },
  projects: [{ name: "webkit", use: { ...devices["iPhone 14"], browserName: "webkit", locale: "es-ES" } }] };

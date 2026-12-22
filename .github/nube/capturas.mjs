// Capturas de los avisos (datos inventados) en claro y Cyberpunk, y las unitarias que toca el cambio. Con public/ ya construido.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
const sal = path.resolve(process.argv[2]);
fs.writeFileSync("e2e/_capt34.spec.mjs", `
import { test, expect } from "@playwright/test";
import { nubeFalsa } from "./helpers/nube-falsa.mjs";
import { UNO, raiz, pestana, idDe, lista, recarga, cierraAvisos, alta, cierraDesdeFuera } from "./helpers/sesion.mjs";
import { seedLoggedInDashboard } from "./fixtures.mjs";
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: "block", locale: "es-ES" });
test.describe.configure({ timeout: 120000 });
const SAL = ${JSON.stringify(sal)};
const tema = (page, t) => page.evaluate((x) => document.documentElement.setAttribute("data-theme", x), t);
test("avisos", async ({ page, context }) => {
  const nube = await nubeFalsa(context); await alta(page, UNO);
  nube.tablas.bank_links = [{ id: "b1", user_id: idDe(nube, UNO), aspsp_name: "CaixaBank", aspsp_country: "ES", status: "active", valid_until: new Date(Date.now() + 6e9).toISOString(), last_sync: new Date().toISOString(), accounts: [{ uid: "a2" }] }];
  await recarga(page); await cierraDesdeFuera(page, nube, true); await cierraAvisos(page); await pestana(page, "inicio"); await page.waitForTimeout(800);
  for (const t of ["light", "cyber"]) { await tema(page, t); await page.waitForTimeout(500); await page.screenshot({ path: SAL + "/inicio-" + t + ".png" }); }
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: null } }))); await page.waitForTimeout(1200);
  for (const t of ["light", "cyber"]) { await tema(page, t); await page.waitForTimeout(500); await page.screenshot({ path: SAL + "/bancos-" + t + ".png" }); }
});
test("clave", async ({ page }) => {
  await seedLoggedInDashboard(page, { __authEvent: "PASSWORD_RECOVERY" }); await page.goto("/"); await lista(page);
  await expect(page.getByTestId("newpass-aviso")).toBeVisible();
  for (const t of ["light", "cyber"]) { await tema(page, t); await page.waitForTimeout(500); await page.screenshot({ path: SAL + "/clave-" + t + ".png" }); }
});
`);
let mal = 0;
const c = spawnSync("npx", ["playwright", "test", "e2e/_capt34.spec.mjs", "--workers=1", "--reporter=line"], { encoding: "utf8", timeout: 480000 });
console.log("capturas EXIT " + c.status + "\n" + (c.stdout || "").slice(-1500)); if (c.status) mal++;
fs.rmSync("e2e/_capt34.spec.mjs", { force: true });
for (const t of process.env.UNITARIAS ? process.env.UNITARIAS.split(" ") : "pull-historico-entero refund-polarity recibo-domiciliado-sin-acreditar tr-monthly-invest-confirm comercio-alias-754 comercio-alias-754-visible appstate-listener-cleanup auth-disposal auth-disposal-fit bank-rate-client bank-rate-contracts invest-category f10-actualizar-en-curso relevant-tests docs-frescura-history beta-sources i18n-keys security expense-id-cloud versiones-gasto auth-enlace-web presupuesto-rendimiento".split(" ").concat(fs.readdirSync("tests").filter((f) => /^tr-emparejado/.test(f)).map((f) => f.slice(0, -9)))) {
  if (!fs.existsSync("tests/" + t + ".test.mjs")) { console.log("NO EXISTE " + t); continue; }
  const r = spawnSync("node", ["tests/" + t + ".test.mjs"], { encoding: "utf8", timeout: 240000, maxBuffer: 1 << 28 }), txt = (r.stdout || "") + (r.stderr || "");
  console.log("EXIT " + t + " " + r.status); if (r.status !== 0) { mal++; console.log(txt.slice(-1500)); }
}
process.exit(mal ? 1 : 0);

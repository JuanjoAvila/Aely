/* La barra de abajo en Plan (fondo y subiendo) y la bienvenida entera a 360 px. Datos inventados de fixtures. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const out = path.resolve(process.argv[2] || "test-results"); fs.mkdirSync(out, { recursive: true });
const s = fs.readFileSync("e2e/botnav-esconder.spec.mjs", "utf8").replace(/\r/g, "");
const cab = s.slice(0, s.search(/^test\(/m));
fs.writeFileSync("e2e/cap-plan.spec.mjs", cab + `
const OUT = ${JSON.stringify(out)} + "/";
for (const [donde, viewport] of [["movil", { width: 375, height: 812 }], ["ipad", { width: 834, height: 1194 }]])
test("plan " + donde, async ({ page }) => {
  await page.setViewportSize(viewport); await seedLoggedInDashboard(page, { expenses: [GASTO_VIEJO] });
  await page.goto("/"); await appLista(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  const plan = page.locator(".track > .page").nth(2); await expect(plan).toHaveClass(/page-scroll-host/);
  await plan.evaluate((el) => { for (let i = 1; i <= 15; i++) { const r = document.createElement("div"); r.textContent = "fila de relleno " + i; r.style.cssText = "height:100px;flex:none;border-top:1px solid #888"; el.appendChild(r); } });
  await page.waitForTimeout(1500); const cdp = await page.context().newCDPSession(page);
  await page.screenshot({ path: OUT + "plan-" + donde + "-1-arriba.png" });
  for (let i = 0; i < 12; i++) { const a = await alturaScroll(page); if (a.max - a.y <= 4) break; await arrastrar(cdp, page); await page.waitForTimeout(300); }
  await page.waitForTimeout(600); await page.screenshot({ path: OUT + "plan-" + donde + "-2-fondo.png" });
  await arrastrar(cdp, page, { desde: 300, paso: -16, pasos: 10 }); await page.waitForTimeout(700);
  await page.screenshot({ path: OUT + "plan-" + donde + "-3-subiendo.png" });
});
for (const lang of ["es", "en", "ca"])
test("bienvenida " + lang, async ({ browser }) => {
  const c = await browser.newContext({ locale: lang, viewport: { width: 360, height: 780 }, serviceWorkers: "block" }); const page = await c.newPage();
  await page.goto(test.info().project.use.baseURL); await page.locator(".v4-ob-title").waitFor({ timeout: 20000 }); await page.waitForTimeout(1200);
  for (const paso of [1, 2]) { await page.getByRole("button", { name: /→/ }).first().click(); await page.locator('.v4-ob[data-ob-step="' + paso + '"]').waitFor(); await page.waitForTimeout(900);
    await page.screenshot({ path: OUT + "bienvenida-" + lang + "-paso" + (paso + 1) + ".png" }); }
  await c.close();
});`);
const r = spawnSync("npx", ["playwright", "test", "e2e/cap-plan.spec.mjs", "--project=chromium"], { encoding: "utf8", shell: true });
console.log((r.stdout + r.stderr).slice(-4000)); process.exit(r.status);

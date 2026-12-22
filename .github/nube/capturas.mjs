/* Inicio en reposo y bajado bajo una barra de estado de mentira, y la bienvenida a 360 px. Datos inventados de fixtures. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const out = path.resolve(process.argv[2] || "test-results"); fs.mkdirSync(out, { recursive: true });
const s = fs.readFileSync("e2e/inicio-barra-estado.spec.mjs", "utf8").replace(/\r/g, "");
const cab = s.slice(0, s.indexOf("async function compara"));
fs.writeFileSync("e2e/cap-inicio.spec.mjs", cab + `
const OUT = ${JSON.stringify(out)} + "/";
// Hora e iconos pintados encima, como los pone el movil.
const barra = (page) => page.evaluate(() => { const d = document.createElement("div"); d.id = "cap-barra"; d.textContent = "12:00                                            ||| 85 %";
  d.style.cssText = "position:fixed;top:10px;left:24px;right:24px;z-index:99999;font:600 15px sans-serif;white-space:pre;pointer-events:none;color:#888"; document.body.appendChild(d); });
const foto = (page, n) => page.screenshot({ path: OUT + n + ".png", clip: { x: 0, y: 0, width: page.viewportSize().width, height: 330 } });
for (const [n, st, temas] of [["liso", {}, TEMAS], ["navidad", { season: "navidad" }, ["green", "light"]], ["halloween", { season: "halloween" }, ["dark", "light"]]])
test("inicio " + n, async ({ page }) => {
  await abre(page, st); await barra(page);
  for (const t of temas) { await pon(page, "data-theme", t);
    for (const y of [0, 45]) { await baja(page, y); await foto(page, "inicio-" + n + "-" + t + "-" + y); } }
});
test("hoja encima", async ({ page }) => {
  await abre(page); await barra(page); await baja(page, 45);
  await page.locator(".botnav-fab").evaluate((el) => el.click()); await page.waitForTimeout(900);
  await page.screenshot({ path: OUT + "hoja.png" });
});
test("cartera bajada", async ({ page }) => {
  await abre(page); await barra(page);
  await page.locator('.botnav-tab[data-tour="cartera"]').evaluate((el) => el.click()); await page.waitForTimeout(1200);
  await foto(page, "cartera-0"); await page.locator(".page-scroll-host").evaluate((el) => { el.scrollTop = 45; }); await page.waitForTimeout(300); await foto(page, "cartera-45");
});
for (const lang of ["es", "en", "ca"])
test("bienvenida " + lang, async ({ browser }) => {
  const c = await browser.newContext({ locale: lang, viewport: { width: 360, height: 780 }, serviceWorkers: "block" }); const page = await c.newPage();
  await page.goto(test.info().project.use.baseURL); await page.locator(".v4-ob-title").waitFor({ timeout: 20000 }); await page.waitForTimeout(1200);
  await page.screenshot({ path: OUT + "bienvenida-" + lang + ".png" }); await c.close();
});`);
const r = spawnSync("npx", ["playwright", "test", "e2e/cap-inicio.spec.mjs", "--project=chromium"], { encoding: "utf8", shell: true });
console.log((r.stdout + r.stderr).slice(-4000)); process.exit(r.status);

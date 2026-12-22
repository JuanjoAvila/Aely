/* Fotos de la franja y la tarjeta con cifras inventadas, con las ayudas de despensa.spec. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const out = path.resolve(process.argv[2] || "test-results"); fs.mkdirSync(out, { recursive: true });
const s = fs.readFileSync("e2e/despensa.spec.mjs", "utf8").replace(/\r/g, "");
const cab = s.slice(0, s.indexOf("// La cifra de la franja es"));
fs.writeFileSync("e2e/cap-despensa.spec.mjs", cab + `
for (const [n, gasto, lang, ancho] of [["llega", 904, "es", 360], ["mas10", 910, "es", 360], ["justo", 930, "es", 360], ["no-llega", 950, "es", 360], ["en", 910, "en", 360], ["ca", 950, "ca", 360]])
test("foto " + n, async ({ page }) => {
  await page.setViewportSize({ width: ancho, height: 800 });
  await abre(page, cartera(gasto, { settings: { lang } }));
  await expect(franja(page)).toBeVisible(); await tarjeta(page).scrollIntoViewIfNeeded(); await page.waitForTimeout(1200);
  await tarjeta(page).screenshot({ path: ${JSON.stringify(out)} + "/" + n + "-antes.png" });
  await usar(page).tap(); await expect(aviso(page)).toBeVisible({ timeout: 6000 }); await expect.poll(() => recogido(page)).toBe(true);
  await page.screenshot({ path: ${JSON.stringify(out)} + "/" + n + "-despues.png" });
});`);
const r = spawnSync("npx", ["playwright", "test", "e2e/cap-despensa.spec.mjs", "--project=chromium"], { encoding: "utf8", shell: true });
console.log((r.stdout + r.stderr).slice(-3000)); process.exit(r.status);

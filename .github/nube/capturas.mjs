/* «Contar un problema»: ficha con el boton, hoja y Ajustes, en claro y oscuro; y las unidades que piden esbuild (peso y privacidad). Datos inventados. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const out = path.resolve(process.argv[2] || "test-results"); fs.mkdirSync(out, { recursive: true });
const s = fs.readFileSync("e2e/avisos.spec.mjs", "utf8").replace(/\r/g, "");
fs.writeFileSync("e2e/cap-avisos.spec.mjs", s.slice(0, s.indexOf('test("desde la ficha')) + `
const OUT = ${JSON.stringify(out)} + "/";
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
for (const tema of ["dark", "light"]) test("capturas " + tema, async ({ page }) => {
  await abre(page);
  const pon = () => page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), tema);
  const foto = async (n) => { await pon(); await page.waitForTimeout(900); await page.screenshot({ path: OUT + n + "-" + tema + ".png" }); };
  await abreFicha(page); await page.getByTestId("exp-aviso").scrollIntoViewIfNeeded(); await foto("ficha");
  await page.getByTestId("exp-aviso").click(); await page.getByTestId("aviso-importe").click();
  await page.getByTestId("avisos").locator("textarea").fill("Pone 12,40 y eran 2,40"); await foto("hoja");
  await page.getByTestId("aviso-enviar").click(); await expect(page.getByTestId("aviso-estado")).toBeVisible(); await foto("enviado");
  await page.reload(); await expect(page.locator(".botnav")).toBeVisible(); await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page); await abreAjustes(page); await foto("ajustes");
});`);
const r = spawnSync("npx", ["playwright", "test", "e2e/cap-avisos.spec.mjs", "--project=chromium"], { encoding: "utf8", shell: true });
// Al final: Playwright vacia test-results al empezar y se llevaba estas salidas.
let mal = 0;
for (const t of ["presupuesto-rendimiento", "logs-privacidad", "ios-nativa", "avisos", "security"]) {
  const n = spawnSync("node", ["tests/" + t + ".test.mjs"], { encoding: "utf8" });
  fs.writeFileSync(path.join(out, "node-" + t + ".txt"), n.stdout + n.stderr + "\nEXIT " + n.status + "\n"); console.log("EXIT node", t, n.status); if (n.status) mal = 1;
}
console.log((r.stdout + r.stderr).slice(-4000)); process.exit(r.status || mal);

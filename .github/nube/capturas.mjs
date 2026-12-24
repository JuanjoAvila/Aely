/* Capturas de la bienvenida y los dos guiados en es/en/ca, y las unitarias asociadas. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync, spawn } from "node:child_process"; import { pathToFileURL } from "node:url";
const SAL = path.resolve(process.argv[2]); fs.mkdirSync(SAL, { recursive: true });
let mal = 0;
for (const t of ["i18n-keys","sin-cuenta-textos","relevant-tests","docs-frescura","sw-trozos-sin-red","auth-disposal-fit","auth-disposal","presupuesto-rendimiento"]) {
  const r = spawnSync("node", ["tests/" + t + ".test.mjs"], { encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status) mal++; fs.appendFileSync(SAL + "/unitarias.txt", t + " EXIT " + r.status + "\n"); fs.writeFileSync(SAL + "/u-" + t + ".txt", r.stdout + r.stderr);
}
const sv = spawn("npx", ["--yes", "serve", "public", "-l", "4990"], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 9000));
const { chromium } = await import(pathToFileURL(path.resolve("node_modules/@playwright/test/index.mjs")));
const { seedLoggedInDashboard } = await import(pathToFileURL(path.resolve("e2e/fixtures.mjs")));
const b = await chromium.launch(), T = { es: "tutoriales", en: "tutorials", ca: "tutorials" };
for (const lg of ["es", "en", "ca"]) try {
  const abre = async () => { const c = await b.newContext({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 740 }, serviceWorkers: "block", locale: { es: "es-ES", en: "en-GB", ca: "ca-ES" }[lg] }), p = await c.newPage(); p.setDefaultTimeout(20000); p.on("pageerror", (e) => fs.appendFileSync(SAL + "/errores.txt", lg + " " + e.message + "\n")); return p; };
  const foto = (p, n) => p.screenshot({ path: SAL + "/" + lg + "-" + n + ".png" });
  let p = await abre(); await p.goto("http://localhost:4990/"); await p.waitForSelector(".tt-hola .h-bot .btn.pri"); await p.waitForFunction(() => !document.getElementById("mc-load"));
  for (let i = 0; i < 5; i++) { await p.waitForTimeout(2600); await foto(p, "hola" + i); if (i < 4) await p.locator(".tt-hola .h-bot .btn.pri").click(); }
  p = await abre(); await seedLoggedInDashboard(p, { settings: { autoPrices: false, theme: lg === "ca" ? "light" : "green", lang: lg } }); await p.goto("http://localhost:4990/"); await p.waitForFunction(() => !document.getElementById("mc-load"));
  await p.waitForTimeout(1500); await p.locator(".v4-avatar:visible").first().click(); await p.locator('[data-act="perfil-ajustes"]').click();
  await p.locator(".settings-push.open input").first().fill(T[lg]); await p.locator(".settings-push.open").getByText({ es: "Tutoriales", en: "Tutorials", ca: "Tutorials" }[lg], { exact: true }).click();
  for (const [id, n] of [["banco", 7], ["gasto", 4]]) { await p.waitForTimeout(1500); await foto(p, id + "-lista"); await p.locator('.tt [data-tu="' + id + '"]').click();
    for (let i = 0; i < n; i++) { await p.waitForTimeout(3200); await foto(p, id + i); await p.locator(".tt .boc button").last().click(); }
    await p.waitForTimeout(3500); await foto(p, id + "-fin"); }
} catch (e) { mal++; fs.appendFileSync(SAL + "/errores.txt", lg + " " + e.message.slice(0, 500) + "\n"); }
await b.close(); sv.kill(); process.exit(mal ? 1 : 0);

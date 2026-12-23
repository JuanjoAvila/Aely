// Android no se mueve: las mismas hojas en la base (HEAD~1) y en la rama, cajas y foto, byte a byte. Datos inventados.
import { chromium, devices } from "@playwright/test";
import { execSync, spawn } from "node:child_process";
import { seedLoggedInDashboard, dismissNews } from "../../e2e/fixtures.mjs";

execSync("git worktree add --force ../base HEAD~1 && ln -s $PWD/node_modules ../base/node_modules && cd ../base && npm run build", { stdio: "inherit" });
const sirve = (dir, p) => spawn("npx", ["--yes", "serve", "public", "-l", String(p)], { cwd: dir, stdio: "ignore", detached: true });
const servidores = [sirve("../base", 4801), sirve(".", 4802)];
for (const p of [4801, 4802]) for (let i = 0; ; i++) { try { if ((await fetch("http://127.0.0.1:" + p)).ok) break; } catch (e) { if (i > 120) throw e; } await new Promise((r) => setTimeout(r, 1000)); }

const CLASES = ["v4-sheet", "v4-sheet pr6-ficha rp4", "v4-sheet v4-ficha-cat-sheet", "v4-sheet bk-pick otro", "tabsheet bx-sheet", "v4-sheet plan-edit-sheet", "v4-sheet aely-help-sheet", "v4-sheet v4-exp-sheet", "tabsheet"];
const nav = await chromium.launch();
async function mira(puerto, disp, letra) {
  const ctx = await nav.newContext({ ...disp.d, viewport: disp.v, baseURL: "http://127.0.0.1:" + puerto, locale: "es-ES", serviceWorkers: "block", reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date("2026-03-15T12:00:00") }); // fijo no vale: la pantalla de carga espera a que el reloj avance
  await seedLoggedInDashboard(page, { __seedOnce: true, expenses: [], goals: [], debts: [], settings: { autoPrices: false, theme: "green", lang: "es", textSize: letra } });
  await page.goto("/");
  await page.locator(".botnav").waitFor({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await page.addStyleTag({ content: ":root:root:root{--safe-top:40px!important}*{animation:none!important;transition:none!important;caret-color:transparent!important}.ard,.ard-comp,.season-amb{visibility:hidden!important}" });
  const cajas = await page.evaluate((clases) => ({ dvhFijo: document.documentElement.classList.contains("mc-dvh-fijo"), cajas: clases.map((c) => {
    const v = document.createElement("div"), h = document.createElement("div");
    v.className = c.includes("aely") ? "v4-sheet-back aely-help-back" : c === "tabsheet" ? "askback" : "v4-sheet-back";
    h.className = c; h.innerHTML = '<div style="height:3000px;flex:none"></div>'; v.appendChild(h); document.body.appendChild(v);
    const r = h.getBoundingClientRect(); v.remove(); return [c, r.top, r.height, r.width];
  }) }), CLASES);
  const fotos = [];
  for (const [abre, hoja] of [
    [() => page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-help", { detail: {} }))), ".aely-help-sheet"],
    [() => page.locator(".botnav-fab").click(), ".v4-exp-sheet"],
  ]) {
    await abre(); await page.locator(hoja).waitFor(); await page.waitForTimeout(1500);
    fotos.push({ hoja, caja: await page.locator(hoja).boundingBox(), png: await page.screenshot() });
    await page.reload(); await page.locator(".botnav").waitFor({ timeout: 30_000 });
    await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 }); await dismissNews(page);
  }
  await ctx.close();
  return { cajas, fotos };
}
let mal = 0, n = 0;
for (const disp of [{ n: "Pixel 5", d: devices["Pixel 5"], v: { width: 393, height: 851 } }, { n: "móvil bajo", d: devices["Pixel 5"], v: { width: 360, height: 740 } }, { n: "tableta Android", d: devices["Galaxy Tab S4"], v: { width: 1138, height: 712 } }])
  for (const letra of ["small", "normal", "big", "huge"]) {
    const a = await mira(4801, disp, letra), b = await mira(4802, disp, letra);
    const dif = [];
    if (JSON.stringify(a.cajas) !== JSON.stringify(b.cajas)) dif.push("cajas " + JSON.stringify(a.cajas) + " -> " + JSON.stringify(b.cajas));
    a.fotos.forEach((f, i) => { n++; if (JSON.stringify(f.caja) !== JSON.stringify(b.fotos[i].caja)) dif.push(f.hoja + " caja"); if (!f.png.equals(b.fotos[i].png)) dif.push(f.hoja + " foto"); });
    if (dif.length) mal++;
    console.log("ANDROID", disp.n, letra, dif.length ? "DISTINTO " + dif.join(" | ") : "igual");
  }
console.log("ANDROID combinaciones distintas:", mal, "de 12; fotos comparadas:", n);
await nav.close();
for (const s of servidores) try { process.kill(-s.pid); } catch (e) {}
process.exit(mal ? 1 : 0);

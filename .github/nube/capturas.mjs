// Anota fotograma a fotograma la barra tras cada scrollIntoView, como hace el caso :90.
import { chromium, devices } from "@playwright/test";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const out = process.argv[2];
const spec = fs.readFileSync("e2e/inicio-gastos-ronda-d.spec.mjs", "utf8");
const fx = await import(pathToFileURL(path.resolve("e2e/fixtures.mjs")));
const ini = spec.indexOf("const LARGO"), fin = spec.indexOf("const activa");
const { abre } = new Function("installFixtureClock", "seedLoggedInDashboard", "dismissNews", "estadoHeredado", "expect",
  spec.slice(ini, fin) + ";return {abre};")(fx.installFixtureClock, fx.seedLoggedInDashboard, fx.dismissNews, fx.estadoHeredado,
  (l) => ({ toBeVisible: () => l.waitFor({ state: "visible" }) }));
const srv = spawn("npx", ["--yes", "serve", "public", "-l", "4999"], { stdio: "ignore", detached: true });
for (let i = 0; i < 60; i++) { try { await fetch("http://127.0.0.1:4999"); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
const b = await chromium.launch();
const res = [];
for (const espera of [0, 0, 2500, 2500, 2500]) {
  const ctx = await b.newContext({ ...devices["Pixel 5"], locale: "es-ES", baseURL: "http://127.0.0.1:4999", serviceWorkers: "block" });
  const page = await ctx.newPage();
  await abre(page);
  const mide = () => page.evaluate(() => { const h = document.querySelector(".page-scroll-host"), n = document.querySelector(".botnav"), t = document.querySelector('.botnav-tab[data-tour="gastos"]').getBoundingClientRect(), d = document.scrollingElement;
    const e = document.elementFromPoint(t.left + t.width / 2, t.top + t.height / 2);
    return { host: [h.scrollTop, h.scrollHeight, h.clientHeight], oculta: n.classList.contains("botnav-hidden"), tab: [t.top, t.bottom], tocable: !!(e && e.closest('.botnav-tab[data-tour="gastos"]')), doc: [scrollY, d.scrollHeight, innerHeight], vv: visualViewport.height, ancho: document.documentElement.className,
      rise: [...document.querySelectorAll(".page-scroll-host .rise")].map((x) => new DOMMatrix(getComputedStyle(x).transform).m42) }; });
  const r = { espera };
  await page.waitForTimeout(espera);
  r.antes = await mide();
  await page.evaluate(() => { for (const s of [".v42-net-ranges button", '[data-testid="inicio-recent"] .v4-section-h button.link']) document.querySelector(".page-scroll-host " + s).scrollIntoView({ block: "center" }); });
  await page.waitForTimeout(1500); r.bajo = await mide();
  r.quieta = await page.evaluate(async () => { const t = document.querySelector('.botnav-tab[data-tour="gastos"]'), s = new Set(); for (let i = 0; i < 120; i++) { await new Promise(requestAnimationFrame); s.add(t.getBoundingClientRect().top); } return s.size; });
  await page.evaluate(() => { document.querySelector(".page-scroll-host").scrollTop -= 120; });
  await page.waitForTimeout(1000); r.sube = await mide();
  if (espera) {
    await page.setViewportSize({ width: 360, height: 800 }); await page.evaluate(() => { document.querySelector(".page-scroll-host").scrollTop = 0; });
    await page.waitForTimeout(800); r.m360 = await mide();
    await page.locator('.botnav-tab[data-tour="gastos"]').click(); await page.waitForTimeout(800);
    await page.locator(".page-scroll-host .gx-root .searchbar-in").focus(); r.foco = await mide();
    await page.setViewportSize({ width: 360, height: 480 }); await page.waitForTimeout(800); r.teclado = await mide();
    await page.evaluate(() => { document.activeElement.scrollIntoView({ block: "center" }); scrollTo(0, 9999); }); await page.waitForTimeout(800); r.tecladoFuerza = await mide();
    await page.setViewportSize({ width: 360, height: 800 }); await page.waitForTimeout(800); r.cierra = await mide();
  }
  res.push(r); for (const k in r) console.log(k, JSON.stringify(r[k]));
  await ctx.close();
}
fs.writeFileSync(path.join(out, "barra.json"), JSON.stringify(res));
await b.close(); try { process.kill(-srv.pid); } catch {}
process.exit(0);

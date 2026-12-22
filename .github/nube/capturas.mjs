// La barra de abajo a tamaño iPad: con el dedo, en las cuatro pestañas, en vertical, en horizontal y girando.
// Y el caso de inicio-gastos-ronda-d:90 con la CPU frenada, para ver si depende de lo lento que vaya.
import { chromium, devices } from "@playwright/test";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const out = process.argv[2], V = { width: 834, height: 1194 }, H = { width: 1194, height: 834 };
const spec = fs.readFileSync("e2e/inicio-gastos-ronda-d.spec.mjs", "utf8");
const fx = await import(pathToFileURL(path.resolve("e2e/fixtures.mjs")));
const ini = spec.indexOf("const LARGO"), fin = spec.indexOf("const activa");
const { abre } = new Function("installFixtureClock", "seedLoggedInDashboard", "dismissNews", "estadoHeredado", "expect",
  spec.slice(ini, fin) + ";return {abre};")(fx.installFixtureClock, fx.seedLoggedInDashboard, fx.dismissNews, fx.estadoHeredado,
  (l) => ({ toBeVisible: () => l.waitFor({ state: "visible" }) }));
const srv = spawn("npx", ["--yes", "serve", "public", "-l", "4999"], { stdio: "ignore", detached: true });
for (let i = 0; i < 60; i++) { try { await fetch("http://127.0.0.1:4999"); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
const b = await chromium.launch(), res = []; let mal = 0;
const mira = (page) => page.evaluate(() => {
  const n = document.querySelector(".botnav"), h = document.querySelector(".page-scroll-host"), r = n.getBoundingClientRect(), t = [...n.querySelectorAll(".botnav-tab,.botnav-fab")];
  return { oculta: n.classList.contains("botnav-hidden"), dentro: t.every((x) => { const c = x.getBoundingClientRect(); return c.top >= 0 && c.bottom <= innerHeight + 1 && c.left >= 0 && c.right <= innerWidth + 1; }),
    fuera: t.every((x) => x.getBoundingClientRect().top >= innerHeight - 1), arriba: Math.round(r.top), alto: innerHeight, y: Math.round(h.scrollTop), max: h.scrollHeight - h.clientHeight, ancho: document.documentElement.classList.contains("mc-ancho"),
    activa: (n.querySelector(".active") || { dataset: {} }).dataset.tour };
});
const nota = async (page, donde, paso, bien) => { const m = await mira(page), ok = bien(m); if (!ok) mal++; res.push({ donde, paso, ok, ...m }); console.log(ok ? "ok " : "MAL", donde, paso, JSON.stringify(m)); };
const visible = (m) => !m.oculta && m.dentro;
// Solo Plan: tras tocar el fondo, ¿vuelve la barra al subir? Móvil y iPad, dedo en el centro y en el borde, con y sin relleno.
const M = { width: 390, height: 844 };
await Promise.all([["movil centro", M, .5, 1], ["movil sin relleno", M, .5, 0], ["ipad vertical centro", V, .5, 1], ["ipad vertical borde", V, .04, 1], ["ipad horizontal centro", H, .5, 1]].map(async ([donde, vp, fx0, relleno]) => {
  const ctx = await b.newContext({ viewport: vp, hasTouch: true, isMobile: true, locale: "es-ES", baseURL: "http://127.0.0.1:4999", serviceWorkers: "block" });
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page); await abre(page);
  const dedo = async (d) => {
    const x = vp.width * fx0, y0 = vp.height / 2 + d / 2, toca = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y == null ? [] : [{ x, y }] });
    await toca("touchStart", y0); for (let i = 1; i <= 12; i++) { await toca("touchMove", y0 - d * i / 12); await page.waitForTimeout(16); }
    await toca("touchEnd"); await page.waitForTimeout(900);
  };
  await page.locator('.botnav-tab[data-tour="plan"]').click(); await page.waitForTimeout(1200);
  if (relleno) await page.evaluate(() => { const r = document.createElement("div"); r.style.cssText = "height:1500px;flex:none"; document.querySelector(".page-scroll-host").appendChild(r); });
  await nota(page, donde, "al entrar", visible);
  await dedo(300); await nota(page, donde, "bajando", (m) => m.y > 0);
  for (let i = 0; i < 8 && (await mira(page)).y < (await mira(page)).max - 2; i++) await dedo(400);
  await nota(page, donde, "en el fondo", (m) => m.max > 0 && m.y >= m.max - 4);
  await dedo(-120); await nota(page, donde, "subiendo 1", visible); await dedo(-120); await nota(page, donde, "subiendo 2", visible);
  for (let i = 0; i < 10 && (await mira(page)).y > 0; i++) await dedo(-400);
  await page.waitForTimeout(1500); await nota(page, donde, "arriba", (m) => m.y <= 2 && visible(m));
  await ctx.close();
}));
fs.writeFileSync(path.join(out, "barra-ipad.json"), JSON.stringify(res, null, 1));
console.log("MAL:", mal);
await b.close(); try { process.kill(-srv.pid); } catch {}
process.exit(mal ? 1 : 0);

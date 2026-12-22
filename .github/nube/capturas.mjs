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
for (const [nombre, vp, otro] of [["vertical", V, H], ["horizontal", H, V]]) {
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: "es-ES", baseURL: "http://127.0.0.1:4999", serviceWorkers: "block" });
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  await abre(page);
  const dedo = async (d, vel = 1200) => { const s = page.viewportSize(); await cdp.send("Input.synthesizeScrollGesture", { x: s.width / 2, y: s.height / 2, yDistance: d, speed: vel, gestureSourceType: "touch", preventFling: true }); await page.waitForTimeout(900); };
  for (const tour of ["inicio", "gastos", "plan", "cartera"]) {
    const donde = nombre + " " + tour;
    await page.locator('.botnav-tab[data-tour="' + tour + '"]').click(); await page.waitForTimeout(1200);
    await nota(page, donde, "al entrar", (m) => visible(m) && m.activa === tour);
    await page.screenshot({ path: path.join(out, `${nombre}-${tour}-1-entrar.png`) });
    await dedo(-250); const largo = (await mira(page)).max > 300;
    await nota(page, donde, "bajando", (m) => (m.oculta ? m.fuera : m.dentro));
    await page.screenshot({ path: path.join(out, `${nombre}-${tour}-2-bajando.png`) });
    await dedo(150); await nota(page, donde, "subiendo un poco", visible);
    if (largo) { for (let i = 0; i < 6; i++) await dedo(-600, 3000); await nota(page, donde, "en el fondo", (m) => (m.oculta ? m.fuera : m.dentro)); await dedo(200); await nota(page, donde, "subiendo desde el fondo", visible); }
    await dedo(-250); await page.setViewportSize(otro); await page.waitForTimeout(1200);
    await nota(page, donde, "girado tras bajar", (m) => (m.oculta ? m.fuera : m.dentro));
    await dedo(200); await nota(page, donde, "girado y subiendo", visible);
    await page.screenshot({ path: path.join(out, `${nombre}-${tour}-3-girado.png`) });
    await page.setViewportSize(vp); await page.waitForTimeout(1000);
    for (let i = 0; i < 6; i++) await dedo(700, 3000);
    await nota(page, donde, "de vuelta arriba", visible);
  }
  await ctx.close();
}
// El caso :90, tal cual, frenando la CPU; solo informa.
for (const freno of [1, 4, 8]) for (const [quien, op] of [["Pixel 5", devices["Pixel 5"]], ["iPad", { viewport: V, hasTouch: true }]]) {
  const ctx = await b.newContext({ ...op, locale: "es-ES", baseURL: "http://127.0.0.1:4999", serviceWorkers: "block" }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: freno });
  try {
    await abre(page); const pasos = [];
    for (const s of [".v42-net-ranges button", '[data-testid="inicio-recent"] .v4-section-h button.link']) {
      await page.evaluate((s) => document.querySelector(".page-scroll-host " + s).scrollIntoView({ block: "center" }), s); pasos.push(await mira(page));
    }
    await page.waitForTimeout(3000); pasos.push(await mira(page)); res.push({ caso90: quien, freno, pasos });
    console.log("caso90", quien, "x" + freno, pasos.map((m) => `${m.oculta ? "OCULTA" : "visible"} y=${m.y}/${m.max}`).join(" > "));
  } catch (e) { console.log("caso90", quien, "x" + freno, "no llegó:", String(e).slice(0, 160)); }
  await ctx.close();
}
fs.writeFileSync(path.join(out, "barra-ipad.json"), JSON.stringify(res, null, 1));
console.log("MAL:", mal);
await b.close(); try { process.kill(-srv.pid); } catch {}
process.exit(mal ? 1 : 0);

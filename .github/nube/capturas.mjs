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
// Los dos sentidos a la vez. La página se alarga con un relleno: se prueba la barra, no el contenido. Si el dedo no mueve la página, es MAL.
await Promise.all([["vertical", V, H], ["horizontal", H, V]].map(async ([nombre, vp, otro]) => {
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: "es-ES", baseURL: "http://127.0.0.1:4999", serviceWorkers: "block" });
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  await abre(page);
  // d > 0 baja el contenido (el dedo sube).
  const dedo = async (d) => {
    const s = page.viewportSize(), x = 30, y0 = s.height / 2 + d / 2, n = 12, toca = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y == null ? [] : [{ x, y }] });
    await toca("touchStart", y0); for (let i = 1; i <= n; i++) { await toca("touchMove", y0 - d * i / n); await page.waitForTimeout(16); }
    await toca("touchEnd"); await page.waitForTimeout(700);
  };
  const largo = () => page.evaluate(() => { const h = document.querySelector(".page-scroll-host"); if (!h.querySelector("[data-relleno]")) { const r = document.createElement("div"); r.dataset.relleno = 1; r.style.cssText = "height:1500px;flex:none"; h.appendChild(r); } });
  for (const tour of ["inicio", "gastos", "plan", "cartera"]) {
    const donde = nombre + " " + tour, y = async () => (await mira(page)).y;
    await page.locator('.botnav-tab[data-tour="' + tour + '"]').click(); await page.waitForTimeout(900); await largo();
    await nota(page, donde, "al entrar", (m) => visible(m) && m.activa === tour && m.ancho && m.max > 900);
    await page.screenshot({ path: path.join(out, `${nombre}-${tour}-1-entrar.png`) });
    let a = await y(); await dedo(400);
    await nota(page, donde, "bajando se esconde", (m) => m.y > a + 100 && m.oculta && m.fuera);
    await page.screenshot({ path: path.join(out, `${nombre}-${tour}-2-bajando.png`) });
    a = await y(); await dedo(-150); await nota(page, donde, "subiendo un poco vuelve", (m) => m.y < a - 50 && visible(m));
    await dedo(400); for (let i = 0; i < 9 && (await mira(page)).y < (await mira(page)).max - 2; i++) await dedo(500);
    await nota(page, donde, "en el fondo", (m) => m.y >= m.max - 4 && (m.oculta ? m.fuera : m.dentro));
    a = await y(); await dedo(-300); await nota(page, donde, "subiendo desde el fondo vuelve", (m) => m.y < a - 50 && visible(m));
    await dedo(400); await dedo(-400); await dedo(300); const antes = (await mira(page)).oculta;
    await page.setViewportSize(otro); await page.waitForTimeout(900);
    await nota(page, donde, "girado (antes oculta: " + antes + ")", (m) => m.ancho && (m.oculta ? m.fuera : m.dentro));
    a = await y(); await dedo(-200); await nota(page, donde, "girado y subiendo vuelve", (m) => (m.y < a || a === 0) && visible(m));
    await page.screenshot({ path: path.join(out, `${nombre}-${tour}-3-girado.png`) });
    await page.setViewportSize(vp); await page.waitForTimeout(700);
    for (let i = 0; i < 12 && (await y()) > 0; i++) await dedo(-500);
    await nota(page, donde, "de vuelta arriba", (m) => m.y <= 2 && visible(m));
  }
  await ctx.close();
}));
fs.writeFileSync(path.join(out, "barra-ipad.json"), JSON.stringify(res, null, 1));
console.log("MAL:", mal);
await b.close(); try { process.kill(-srv.pid); } catch {}
process.exit(mal ? 1 : 0);

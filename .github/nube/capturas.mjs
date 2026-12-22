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
for (let v = 0; v < 5; v++) {
  const ctx = await b.newContext({ ...devices["Pixel 5"], locale: "es-ES", baseURL: "http://127.0.0.1:4999", serviceWorkers: "block" });
  const page = await ctx.newPage();
  await abre(page);
  const r = await page.evaluate(async () => {
    const host = document.querySelector(".page-scroll-host"), nav = document.querySelector(".botnav"), tab = document.querySelector('.botnav-tab[data-tour="gastos"]');
    const reg = [], ev = []; let t0 = performance.now(), vivo = true;
    const ms = () => Math.round(performance.now() - t0);
    const foto = () => { const r = tab.getBoundingClientRect(), h = document.querySelector(".page-scroll-host");
      return [+r.top.toFixed(2), +r.left.toFixed(2), +r.width.toFixed(2), nav.className.replace("botnav", "").trim(), +h.scrollTop.toFixed(1), h.scrollHeight, h.clientHeight]; };
    let ant = "";
    (function f() { const x = foto(), s = JSON.stringify(x); if (s !== ant) { ant = s; reg.push([ms(), ...x]); } if (vivo) requestAnimationFrame(f); })();
    host.addEventListener("scroll", () => ev.push([ms(), host.scrollTop, host.scrollHeight]), true);
    const mo = new MutationObserver((l) => l.forEach((m) => ev.push([ms(), "clase", m.target.className])));
    mo.observe(nav, { attributes: true, attributeFilter: ["class"] });
    const anims = () => document.getAnimations().filter((a) => a.effect && a.effect.target && nav.contains(a.effect.target)).map((a) => [a.animationName || a.transitionProperty, a.effect.target.className, a.playState]);
    const va = (sel) => document.querySelector(".page-scroll-host " + sel).scrollIntoView({ block: "center" });
    va(".v42-net-ranges button");
    await new Promise((r) => setTimeout(r, 30));
    va('[data-testid="inicio-recent"] .v4-section-h button.link');
    await new Promise((r) => setTimeout(r, 6000));
    vivo = false;
    return { reg: reg.slice(0, 600), n: reg.length, ultimo: reg[reg.length - 1], ev: ev.slice(0, 600), nEv: ev.length, anims: anims() };
  });
  res.push(r); console.log("vuelta", v, "cambios", r.n, "eventos", r.nEv, "ultimo", JSON.stringify(r.ultimo), JSON.stringify(r.anims));
  await ctx.close();
}
fs.writeFileSync(path.join(out, "barra.json"), JSON.stringify(res));
await b.close(); try { process.kill(-srv.pid); } catch {}
process.exit(0);

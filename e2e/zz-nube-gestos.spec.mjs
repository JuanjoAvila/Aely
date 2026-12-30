import { test } from "@playwright/test";
import fs from "node:fs";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";
/* TEMPORAL, solo en claude/nube-gestos-*: no juzga, apunta. Posición del carril en cada fotograma desde que se suelta. */
const RITMO = process.env.RITMO || "prueba", Y = 200;
const LETRAS = { normal: {}, enorme: { textSize: "huge" } };
const REDUCE = ["no", "sistema", "ajuste"];
const espera = (ms) => new Promise((k) => setTimeout(k, ms));
fs.mkdirSync("test-results", { recursive: true });
const apunta = (o) => {
  fs.appendFileSync(`test-results/sonda-${process.pid}.jsonl`, JSON.stringify(o) + "\n");
  const { frames, orden, ...corto } = o; console.log("SONDA " + JSON.stringify(corto));
};
async function abre(page, settings, reduce) {
  await page.addInitScript(() => {
    window.Capacitor = { getPlatform: () => "android", isNativePlatform: () => true, Plugins: {} };
    const S = window.__s = { t0: 0, frames: [], orden: [], clics: [], sube: [], on: false };
    const r1 = (n) => Math.round(n * 10) / 10, ahora = () => r1(performance.now() - S.t0);
    const desc = Object.getOwnPropertyDescriptor(Element.prototype, "scrollLeft"), to = Element.prototype.scrollTo;
    const carril = (e) => e.classList && e.classList.contains("track-nativo");
    Object.defineProperty(Element.prototype, "scrollLeft", { ...desc, set(v) { if (S.on && carril(this)) S.orden.push([ahora(), "left", r1(desc.get.call(this)), r1(v)]); desc.set.call(this, v); } });
    Element.prototype.scrollTo = function (o) { if (S.on && carril(this)) S.orden.push([ahora(), o.behavior || "", r1(desc.get.call(this)), r1(o.left)]); return to.apply(this, arguments); };
    addEventListener("scrollend", (e) => { if (S.on && e.target.nodeType === 1 && carril(e.target)) S.orden.push([ahora(), "scrollend", r1(desc.get.call(e.target))]); }, true);
    addEventListener("touchstart", (e) => { S.ini = e.timeStamp; }, true);
    window.__graba = (ms) => addEventListener("touchend", (e) => {
      S.t0 = performance.now(); S.gesto = r1(e.timeStamp - S.ini); S.on = true;
      const el = document.querySelector(".track-nativo");
      const f = () => {
        S.frames.push([ahora(), r1(desc.get.call(el)), document.querySelector(".botnav-tab.active")?.dataset.tour || "", el.style.scrollSnapType, el.style.overflowX]);
        if (performance.now() - S.t0 < ms) requestAnimationFrame(f); else S.fin = true;
      };
      f();
    }, { capture: true, once: true });
  });
  if (reduce === "sistema") await page.emulateMedia({ reducedMotion: "reduce" });
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, { settings: reduce === "ajuste" ? { ...settings, reduceMotion: true } : settings });
  await page.goto("/");
  await page.locator(".botnav").waitFor({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await page.waitForFunction(() => document.querySelector('.botnav-tab.active[data-tour="gastos"]') && document.querySelector(".track-nativo.scroll-host-park")
    && Math.abs(document.querySelectorAll(".track > .page")[1].getBoundingClientRect().left) < 1);
  await page.waitForTimeout(500);
  const cdp = await page.context().newCDPSession(page);
  return (type, x, y = Y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
}
const donde = (page) => page.evaluate(() => new Promise((k) => requestAnimationFrame(() => requestAnimationFrame(() =>
  k(Math.round(document.querySelectorAll(".track > .page")[1].getBoundingClientRect().left))))));
// prueba: los puntos seguidos, como la prueba roja. rapido y normal: con el paso de un dedo.
const PASO = { prueba: [336, 46, 8, 0], rapido: [336, 46, 8, 12], normal: [336, 206, 8, 14] }[RITMO];
async function pasa(dedo, x0, x1, n, ms) {
  await dedo("touchStart", x0);
  for (let i = 1; i <= n; ++i) { if (ms) await espera(ms); await dedo("touchMove", x0 + (x1 - x0) * i / n); }
  await dedo("touchEnd");
}
const pos = (page) => page.evaluate(() => { const e = document.querySelector(".track-nativo"), a = parseFloat(getComputedStyle(e).width);
  return { izq: Math.round(document.querySelectorAll(".track > .page")[1].getBoundingClientRect().left), pag: Math.round(e.scrollLeft / a * 100) / 100, ancho: a,
    pestana: document.querySelector(".botnav-tab.active")?.dataset.tour, parado: e.classList.contains("scroll-host-park"), top: Math.round(e.scrollTop) }; });

for (const letra of Object.keys(LETRAS)) for (const reduce of REDUCE)
  test(`desliza letra=${letra} reduce=${reduce}`, async ({ page }, info) => {
    const dedo = await abre(page, LETRAS[letra], reduce);
    await page.evaluate(() => window.__graba(1500));
    await pasa(dedo, ...PASO);
    const lee = await donde(page);
    await page.waitForFunction(() => window.__s.fin);
    const a15 = await pos(page); await page.waitForTimeout(1500); const a30 = await pos(page);
    const s = await page.evaluate(() => window.__s), p = s.frames.map((f) => f[1] / a15.ancho);
    apunta({ caso: "desliza", android: process.env.MC_E2E_ANDROID || "0", ritmo: RITMO, letra, reduce, rep: info.repeatEachIndex, gesto: s.gesto, lee,
      max: Math.round(Math.max(...p) * 1000) / 1000, pasaDeLaVecina: p.some((v) => v > 2.005), aTerceraOmas: p.some((v) => v > 2.98),
      pestanas: [...new Set(s.frames.map((f) => f[2]))].join(">"), a15, a30, frames: s.frames, orden: s.orden });
  });

if (RITMO === "prueba") test("barra en pleno viaje", async ({ page }, info) => {
  const dedo = await abre(page, {}, "no");
  await page.evaluate(() => {
    const b = document.querySelector(".botnav"), S = window.__s, r = (n) => Math.round(n * 10) / 10;
    addEventListener("pointerup", (e) => { if (b.contains(e.target)) S.sube.push([r(e.timeStamp), r(performance.now())]); }, true);
    b.addEventListener("click", (e) => S.clics.push([r(performance.now()), e.isTrusted ? "navegador" : "app", e.target.closest(".botnav-tab")?.dataset.tour]), true);
  });
  const vueltas = [];
  for (const [x0, x1] of [[337, 110], [43, 278]]) {
    await pasa(dedo, x0, x1, 8, 0);
    if (x0 === 337) await donde(page);
    await page.locator('.botnav-tab[data-tour="cartera"]').tap();
    await page.waitForTimeout(1500);
    vueltas.push(await pos(page));
  }
  const s = await page.evaluate(() => window.__s);
  apunta({ caso: "barra", android: process.env.MC_E2E_ANDROID || "0", rep: info.repeatEachIndex, n: s.clics.length, clics: s.clics, sube: s.sube, vueltas });
});

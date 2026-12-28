import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, installFixtureClock, dismissNews, esperaNubeQuieta, padTeclea } from "./fixtures.mjs";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

/* LAS DOS ARDILLAS QUE NO CELEBRAN (28/12/2026): la triste, si lo guardado no tapa lo que te has pasado, y la que se guarda la
   bellota, una vez por periodo, al pasarte con la despensa vacía. Aquí, cuál sale, cuándo, y que no deja nada detrás. Cifras
   inventadas: entran 930 €; con 930 de límite no queda nada que dar y con 900 hay 30 guardados. */
test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 800 }, timezoneId: "Europe/Madrid" });

const mov = (n, dia, amount, extra) => ({ id: `550e8400-e29b-41d4-a716-4466554498${String(n).padStart(2, "0")}`, date: `2026-11-${dia}T10:00:00.000Z`, amount, ent: "sabadell", source: "manual", merchant: "Comercio inventado", ...extra });
const cartera = (gastado, budget, settings = {}) => ({
  __seedOnce: true, __cloudPersist: true, budget, accounts: [{ id: "c1", ent: "sabadell", name: "Cuenta sintética", role: "diario", spendFrom: true, value: 2380 }],
  expenses: [mov(1, "03", -930, { category: "ingreso", merchant: "Nómina Empresa SL" }), mov(2, "05", gastado, { category: "super" })],
  settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["sabadell"], ...settings },
});
const VACIA = [950, 930], CORTA = [950, 900], LLEGA = [910, 900];
const tarjeta = (page) => page.locator(".page-live .v4-card.desp:not([data-despensa])");
const guarda = (page) => page.getByTestId("despensa-guarda");
const usar = (page) => page.locator(".page-live").getByTestId("despensa-franja").locator(".btn");
const marca = (page) => page.evaluate(() => mcLoadRaw(mcStateKey()).settings.despEsc ?? null);
// Ni figura, ni copia, ni franja, ni huecos.
const recogido = (page) => page.evaluate(() => { const s = document.querySelector(".v42-cycle-section"), c = s.querySelector(".desp");
  return !s.querySelector("[data-despensa],.desp-guarda") && !s.style.paddingBottom && !c.style.visibility; });
async function lista(page) {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}
async function abre(page, estado, url = "/") {
  const v = { fallos: [], pedido: [] };
  page.on("pageerror", (e) => v.fallos.push(String(e)));
  page.on("request", (r) => { const m = r.url().match(/despensa-(\w+)\.bin/); if (m) v.pedido.push(m[1]); });
  await installFixtureClock(page, Date.parse("2026-11-21T11:00:00Z"));
  await seedLoggedInDashboard(page, estado);
  // Lo que se llega a ver, fotograma a fotograma: esperar desde fuera se pierde lo que dura poco.
  await page.addInitScript(() => {
    window.__ve = { guarda: 0, lienzos: 0, celebra: 0, golpe: 0, alto: 0, calma: 0, avisos: [], juntas: 0 };
    (function mira() {
      const s = document.querySelector(".v42-cycle-section"), v = window.__ve;
      const aviso = document.querySelector(".toast");
      if (aviso && !v.avisos.includes(aviso.textContent)) v.avisos.push(aviso.textContent);
      if (s) {
        if (aviso && s.querySelector(".desp-guarda")) v.juntas++;
        const g = s.querySelector(".desp-guarda"), f = s.querySelector("[data-despensa=figura]"), n = s.querySelector("[data-despensa=copia] .serif");
        if (g && g !== v.ultima) { v.ultima = g; v.guarda++; }
        if (g) v.alto = Math.max(v.alto, g.offsetHeight);
        if (f) { v.lienzos = Math.max(v.lienzos, f.querySelectorAll("canvas").length); v.celebra = Math.max(v.celebra, f.querySelectorAll(".ard-cuerpo").length); }
        if (f && f.querySelector("canvas")) v.calma = Math.max(v.calma, performance.now() - _mcGestoMs);
        if (n) v.golpe = Math.max(v.golpe, new DOMMatrix(getComputedStyle(n).transform).a);
      }
      requestAnimationFrame(mira);
    })();
  });
  await page.goto(url); await lista(page);
  return v;
}
const visto = (page) => page.evaluate(() => { const { ultima, ...v } = window.__ve; return v; });
// ¿Está pintada? Cuenta píxeles con algo en su lienzo.
const pintada = (page) => page.evaluate(() => { const c = document.querySelector("[data-despensa=figura] canvas"); if (!c) return 0;
  const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 40) if (d[i]) n++; return n; });
// Un dedo que empieza a llevarse Inicio y no suelta: sin clic, que ya la saltaría por su cuenta.
async function arrastra(page) {
  const cdp = await page.context().newCDPSession(page), dedo = (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x ? [{ x, y: 200 }] : [] });
  await dedo("touchStart", 320);
  for (let x = 308; x >= 200; x -= 12) { await dedo("touchMove", x); await page.waitForTimeout(16); }
  return () => dedo("touchEnd");
}

test("Te pasas con la despensa vacía: se la guarda, una sola vez en el periodo y sin tocar los gastos", async ({ page }) => {
  const v = await abre(page, cartera(...VACIA));
  const antes = await page.evaluate(() => { const s = mcLoadRaw(mcStateKey()); return JSON.stringify([s.expenses, s.budget, s.reservaLog || [], s.accounts]); });
  const cifras = await tarjeta(page).locator(".v42-cycle").innerText();
  await page.evaluate(() => { const g = Storage.prototype.setItem; window.__gastos = 0; Storage.prototype.setItem = function (k, x) { if (/_exp$/.test(k)) window.__gastos++; return g.call(this, k, x); }; });
  await expect(guarda(page)).toBeVisible({ timeout: 10_000 });
  await expect(guarda(page)).toHaveText("Esta me la guardo:\nes para tus recibos", { useInnerText: true });
  await expect.poll(() => pintada(page)).toBeGreaterThan(500);
  await expect(tarjeta(page).locator(".v42-cycle")).toHaveText(cifras.replace(/\n/g, ""), { useInnerText: false });
  await expect(guarda(page)).toHaveCount(0, { timeout: 5000 });
  expect(await recogido(page)).toBe(true);
  expect(await visto(page)).toMatchObject({ guarda: 1, lienzos: 2, celebra: 0, alto: 104 });
  // Mientras dura, la app la cuenta como movimiento: sus ensayos de recién abierta esperan en vez de pararla a mitad.
  expect((await visto(page)).calma).toBeLessThan(1000);
  await expect.poll(() => marca(page)).toBeGreaterThan(0);
  await esperaNubeQuieta(page);
  expect(await page.evaluate(() => { const s = mcLoadRaw(mcStateKey()); return JSON.stringify([s.expenses, s.budget, s.reservaLog || [], s.accounts]); })).toBe(antes);
  expect(await page.evaluate(() => window.__gastos)).toBe(0);
  await page.reload(); await lista(page);
  await page.waitForTimeout(3000);
  expect((await visto(page)).guarda).toBe(0);
  expect(v.pedido).toEqual(["esconde"]);
  expect(v.fallos).toEqual([]);
});

test("Sale al cruzar el límite, no justo en él ni con el gasto siguiente", async ({ page }) => {
  await abre(page, cartera(920, 930));
  const apunta = async (n) => {
    await page.locator(".botnav-fab").click();
    await padTeclea(page, n);
    await page.locator(".v4-exp-sheet .v4-cta").click();
    // Al guardar se pasa a Gastos: la escena espera a que se vuelva a ver la tarjeta.
    await expect(page.locator(".v4-exp-sheet")).toHaveCount(0);
    await page.locator('.botnav-tab[data-tour="inicio"]').click();
  };
  await apunta("10"); await expect(tarjeta(page).locator(".serif")).toHaveText(/^0\s€$/);
  await page.waitForTimeout(2500);
  expect((await visto(page)).guarda).toBe(0);
  await apunta("5"); await expect(tarjeta(page).locator(".serif")).toHaveText(/^5\s€$/);
  await expect.poll(async () => (await visto(page)).guarda, { timeout: 10_000 }).toBe(1);
  await expect(guarda(page)).toHaveCount(0, { timeout: 5000 });
  await apunta("7"); await expect(tarjeta(page).locator(".serif")).toHaveText(/^12\s€$/);
  await page.waitForTimeout(2500);
  expect((await visto(page)).guarda).toBe(1);
});

test("Un toque la salta y no abre el presupuesto", async ({ page }) => {
  const v = await abre(page, cartera(...VACIA));
  await expect(guarda(page)).toBeVisible({ timeout: 10_000 });
  await tarjeta(page).locator(".v42-cycle").tap();
  await expect(guarda(page)).toHaveCount(0, { timeout: 700 });
  expect(await recogido(page)).toBe(true);
  await expect(page.locator(".v4-budget-sheet")).toHaveCount(0);
  expect(v.fallos).toEqual([]);
});

test("Deslizar o cambiar de pestaña a mitad la corta limpia", async ({ page }) => {
  const v = await abre(page, cartera(...VACIA));
  await expect(guarda(page)).toBeVisible({ timeout: 10_000 });
  const suelta = await arrastra(page);
  await expect(guarda(page)).toHaveCount(0, { timeout: 300 });
  expect(await recogido(page)).toBe(true);
  await suelta();
  await expect(page.locator(".botnav-tab.active")).toHaveAttribute("data-tour", "gastos");
  expect(v.fallos).toEqual([]);
});

test("Si lo guardado no llega, se pone triste: ni salta ni golpea, y no sale luego la otra", async ({ page }) => {
  const v = await abre(page, cartera(...CORTA));
  await expect.poll(() => page.evaluate(() => !!(window.mcDespensa && mcDespensa.lista("triste"))), { timeout: 10_000 }).toBe(true);
  await usar(page).tap();
  await expect.poll(() => pintada(page)).toBeGreaterThan(500);
  await expect(tarjeta(page).locator(".serif")).toHaveText(/^20\s€$/);
  await expect(page.getByTestId("despensa-deshacer")).toContainText(/^30\s€ tapados/, { timeout: 7000 });
  await expect.poll(() => recogido(page)).toBe(true);
  expect(await visto(page)).toMatchObject({ lienzos: 1, celebra: 0, golpe: 1 });
  expect((await visto(page)).calma).toBeLessThan(1000);
  await expect.poll(() => marca(page)).toBeGreaterThan(0);
  await page.waitForTimeout(2500);
  expect((await visto(page)).guarda).toBe(0);
  expect(v.pedido).toEqual(["triste"]);
  expect(v.fallos).toEqual([]);
});

test("Deslizar a mitad de la triste la corta y el dinero queda puesto", async ({ page }) => {
  await abre(page, cartera(...CORTA));
  await expect.poll(() => page.evaluate(() => !!(window.mcDespensa && mcDespensa.lista("triste"))), { timeout: 10_000 }).toBe(true);
  await usar(page).tap();
  await expect.poll(() => pintada(page)).toBeGreaterThan(500);
  const suelta = await arrastra(page);
  await expect.poll(() => recogido(page), { timeout: 300 }).toBe(true);
  await suelta();
  await expect.poll(() => page.evaluate(() => (mcLoadRaw(mcStateKey()).reservaLog || []).filter(esDespensa).map((x) => x.amount))).toEqual([-30]);
});

test("Si lo guardado llega, celebra como siempre y no baja ninguna de las dos", async ({ page }) => {
  const v = await abre(page, cartera(...LLEGA));
  await usar(page).tap();
  await expect(page.getByTestId("despensa-deshacer")).toContainText(/^20\s€ más para gastar/, { timeout: 6000 });
  const x = await visto(page);
  expect(x).toMatchObject({ lienzos: 0, celebra: 1, guarda: 0 }); expect(x.golpe).toBeGreaterThan(1.05);
  expect(v.pedido).toEqual([]);
});

test("Con «reducir movimiento», quietas: ni lienzo ni descarga", async ({ page, browser }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const v = await abre(page, cartera(...VACIA));
  await expect(guarda(page)).toContainText("Esta me la guardo", { timeout: 10_000 });
  await expect(guarda(page).locator(".ard-cuerpo")).toBeAttached();
  await expect(guarda(page)).toHaveCount(0, { timeout: 5000 });
  expect(await recogido(page)).toBe(true);
  expect((await visto(page)).lienzos).toBe(0); expect(v.pedido).toEqual([]);
  const ctx = await browser.newContext({ hasTouch: true, isMobile: true, reducedMotion: "reduce", viewport: { width: 360, height: 800 }, timezoneId: "Europe/Madrid", locale: "es-ES", baseURL: test.info().project.use.baseURL });
  const p = await ctx.newPage(), w = await abre(p, cartera(...CORTA));
  await usar(p).tap();
  await expect(p.getByTestId("despensa-deshacer")).toContainText(/^30\s€ tapados/, { timeout: 2000 });
  expect(await visto(p)).toMatchObject({ lienzos: 0, celebra: 0, golpe: 1 }); expect(w.pedido).toEqual([]);
  await ctx.close();
});

test("Si sus posturas no llegan, ni celebra ni se da por vista", async ({ page, browser }) => {
  for (const [caso, tipo] of [[VACIA, "guarda"], [CORTA, "triste"]]) {
    const ctx = await browser.newContext({ serviceWorkers: "block", hasTouch: true, isMobile: true, viewport: { width: 360, height: 800 }, timezoneId: "Europe/Madrid", locale: "es-ES", baseURL: test.info().project.use.baseURL });
    const p = await ctx.newPage();
    // Lo que da el servidor cuando un fichero no está: una página. Sin su copia guardada, que lo taparía.
    await p.route("**/despensa-*.bin*", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Aely</title>" }));
    const v = await abre(p, cartera(...caso));
    if (tipo === "guarda") { await p.waitForTimeout(4000); expect((await visto(p)).guarda).toBe(0); expect(await marca(p)).toBe(null); }
    else { await usar(p).tap(); await expect(p.getByTestId("despensa-deshacer")).toContainText(/^30\s€ tapados/, { timeout: 3000 }); expect(await visto(p)).toMatchObject({ lienzos: 0, celebra: 0, golpe: 1 });
      await expect.poll(() => p.evaluate(() => (mcLoadRaw(mcStateKey()).reservaLog || []).filter(esDespensa).map((x) => x.amount))).toEqual([-30]); }
    expect(v.fallos).toEqual([]);
    await ctx.close();
  }
});

// Sin service worker, que taparía lo que se le hace a la red. `red.va`, qué se hace con cada petición de un dibujo.
async function conRed(browser, va) {
  const ctx = await browser.newContext({ serviceWorkers: "block", hasTouch: true, isMobile: true, viewport: { width: 360, height: 800 }, timezoneId: "Europe/Madrid", locale: "es-ES", baseURL: test.info().project.use.baseURL });
  const page = await ctx.newPage(), red = { va };
  await page.route("**/despensa-*.bin*", (r) => red.va(r));
  return { ctx, page, red };
}
const pestana = async (page, cual) => { await page.locator(`.botnav-tab[data-tour="${cual}"]`).click(); await expect(page.locator(".botnav-tab.active")).toHaveAttribute("data-tour", cual); };

test("Sin red no sale nada ni se da por vista; al volver a Inicio con ella, sí", async ({ browser }) => {
  const { ctx, page, red } = await conRed(browser, (r) => r.abort());
  const v = await abre(page, cartera(...VACIA));
  await expect.poll(() => v.pedido.length, { timeout: 15_000 }).toBeGreaterThan(2);
  await page.waitForTimeout(2500);
  expect(v.pedido.length, "tres intentos y se queda quieta").toBe(3);
  expect((await visto(page)).guarda).toBe(0); expect(await marca(page)).toBe(null); expect(await recogido(page)).toBe(true);
  red.va = (r) => r.continue();
  await pestana(page, "gastos"); await page.waitForTimeout(600); await pestana(page, "inicio");
  await expect.poll(async () => (await visto(page)).guarda, { timeout: 10_000 }).toBe(1);
  await expect.poll(() => marca(page)).toBeGreaterThan(0);
  expect(v.fallos).toEqual([]); await ctx.close();
});

test("Si tarda, no salta cuando ya estás a otra cosa: sale la próxima vez, sin volver a bajarla", async ({ browser }) => {
  let suelta; const espera = new Promise((ok) => { suelta = ok; });
  const { ctx, page } = await conRed(browser, (r) => espera.then(() => r.continue()));
  const v = await abre(page, cartera(...VACIA));
  await expect.poll(() => v.pedido.length, { timeout: 15_000 }).toBe(1);
  await page.waitForTimeout(9000);
  const llega = page.waitForResponse(/despensa-esconde\.bin/); suelta(); await llega;
  await page.waitForTimeout(2500);
  expect((await visto(page)).guarda).toBe(0); expect(await marca(page)).toBe(null); expect(await recogido(page)).toBe(true);
  await pestana(page, "gastos"); await page.waitForTimeout(600); await pestana(page, "inicio");
  await expect.poll(async () => (await visto(page)).guarda, { timeout: 10_000 }).toBe(1);
  expect(v.pedido).toEqual(["esconde"]); expect(v.fallos).toEqual([]); await ctx.close();
});

test("Una versión nueva no baja los dibujos: ni a quien no los necesita, ni otra vez a quien ya los tiene", async ({ page }) => {
  test.setTimeout(120_000);
  // Servidor propio: `page.route` no ve lo que pide el service worker.
  const s = { nueva: false, sinRed: false, bin: [] }, raiz = path.resolve("public"), TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json" };
  const srv = http.createServer((req, res) => {
    const ruta = new URL(req.url, "http://x").pathname.replace(/\/$/, "/index.html"), f = path.join(raiz, decodeURIComponent(ruta));
    if (s.sinRed) { req.socket.destroy(); return; }
    if (ruta.endsWith(".bin")) s.bin.push(ruta.slice(10, -4));
    if (!f.startsWith(raiz) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
    let cuerpo = fs.readFileSync(f);
    if (ruta === "/sw.js" && s.nueva) cuerpo = cuerpo.toString("utf8").replace(/const VERSION = "[^"]+";/, 'const VERSION = "9.99.999-otra";');
    res.writeHead(200, { "content-type": TIPOS[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" }); res.end(cuerpo);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const cajas = () => page.evaluate(() => caches.keys());
  const manda = (v) => expect.poll(async () => (await cajas()).filter((k) => k.startsWith("micartera-")).join(), { timeout: 40_000 }).toMatch(v);
  try {
    await abre(page, cartera(...CORTA), `http://127.0.0.1:${srv.address().port}/`);
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 40_000 });
    await expect.poll(() => page.evaluate(() => !!(window.mcDespensa && mcDespensa.lista("triste"))), { timeout: 10_000 }).toBe(true);
    expect(s.bin, "solo la que puede salir, y una vez").toEqual(["triste"]);
    await expect.poll(async () => (await cajas()).filter((k) => k.startsWith("aely-dibujo-")).length).toBe(1);

    s.nueva = true;
    await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
    await expect.poll(() => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); if (r.waiting) r.waiting.postMessage("skipWaiting"); return (await caches.keys()).filter((k) => k.startsWith("micartera-")).join(); }).catch(() => ""), { timeout: 40_000 }).toBe("micartera-9.99.999-otra");
    s.sinRed = true;
    await page.reload(); await lista(page); await manda(/^micartera-9\.99\.999-otra$/);
    await expect.poll(() => page.evaluate(() => !!(window.mcDespensa && mcDespensa.lista("triste"))), { timeout: 15_000 }).toBe(true);
    expect(s.bin).toEqual(["triste"]);
    await usar(page).tap();
    await expect.poll(() => pintada(page)).toBeGreaterThan(500);
  } finally { await page.close(); srv.closeAllConnections(); await new Promise((ok) => srv.close(ok)); }
});

test("Al abrir ya pasado, espera a que se vaya «Presupuesto del mes agotado»", async ({ page }) => {
  await abre(page, cartera(...VACIA));
  await expect.poll(async () => (await visto(page)).guarda, { timeout: 15_000 }).toBe(1);
  await expect(guarda(page)).toHaveCount(0, { timeout: 5000 });
  const x = await visto(page);
  expect(x.avisos.join(), "el aviso tiene que haber salido").toContain("Presupuesto del mes agotado");
  expect(x.juntas, "fotogramas con el aviso y ella a la vez").toBe(0);
});

test("Con el candado puesto ni sale ni se baja; al abrirlo, una vez", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("bio_cred", "1"));
  const v = { pedido: [] }; page.on("request", (r) => { if (/despensa-\w+\.bin/.test(r.url())) v.pedido.push(r.url()); });
  await installFixtureClock(page, Date.parse("2026-11-21T11:00:00Z"));
  await seedLoggedInDashboard(page, cartera(...VACIA));
  await page.goto("/");
  const candado = page.getByRole("button", { name: /^Desbloquear/ });
  await expect(candado).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await page.waitForTimeout(4000);
  await expect(guarda(page)).toHaveCount(0); expect(v.pedido).toEqual([]); expect(await marca(page)).toBe(null);
  await page.evaluate(() => { bio.unlock = () => Promise.resolve(); });
  await candado.click(); await lista(page);
  await expect(guarda(page)).toBeVisible({ timeout: 15_000 });
  await expect(guarda(page)).toHaveCount(0, { timeout: 5000 });
  await page.waitForTimeout(1500); await expect(guarda(page)).toHaveCount(0); expect(v.pedido.length).toBe(1);
});

test("En el banco de pruebas también sale, y la cartera real ni se da por vista ni cambia", async ({ page }) => {
  await abre(page, cartera(500, 930));
  const real = () => page.evaluate(() => { const s = mcLoadRaw("micartera_v3"); return JSON.stringify([s.expenses, s.budget, s.reservaLog || [], s.settings]); }), antes = await real();
  await page.evaluate(() => { const s = mcLoadRaw("micartera_v3"); s.expenses.find((x) => x.amount === 500).amount = 950; mcSaveRaw("micartera_sandbox", s); mcEnterSandbox(); });
  await page.reload(); await lista(page);
  expect(await page.evaluate(() => mcStateKey())).toBe("micartera_sandbox");
  await expect(guarda(page)).toBeVisible({ timeout: 10_000 });
  await expect.poll(() => marca(page)).toBeGreaterThan(0);
  expect(await real()).toBe(antes);
});

for (const [lang, dice] of [["en", "I'm keeping this one:\nit's for your bills"], ["ca", "Aquesta me la guardo:\nés per als teus rebuts"]]) test("En " + lang, async ({ page }) => {
  await abre(page, cartera(...VACIA, { lang }));
  await expect(guarda(page)).toHaveText(dice, { timeout: 10_000, useInnerText: true });
});

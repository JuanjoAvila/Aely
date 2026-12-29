// Medida de la causa 397: el mismo recorrido que modo-inicial:94, con la hora de cada guardado y de las dos fotos.
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
const RATE = Number(process.env.M_RATE || 1), SONDA = process.env.M_SONDA || "ligera", N = Number(process.env.M_N || 5), CAR = process.env.M_V;
for (let i = 0; i < N; i++) test("medida " + i, async ({ page }, info) => {
  await page.route(/frankfurter/, async (r) => { await new Promise((x) => setTimeout(x, 50)); await r.fulfill({ json: { amount: 1, base: "EUR", date: "2026-12-28", rates: { USD: 1.0677, GBP: 0.87 } }, headers: { "access-control-allow-origin": "*" } }); });
  if (RATE > 1) { const c = await page.context().newCDPSession(page); await c.send("Emulation.setCPUThrottlingRate", { rate: RATE }); }
  if (SONDA !== "no") await page.addInitScript((llena) => {
    const S = (window.__sonda = { w: [], m: [] }), ya = () => performance.now(), pon = Storage.prototype.setItem;
    const copia = [];
    Storage.prototype.setItem = function (k, v) { if (k === "micartera_v3") { S.w.push(ya()); if (llena) copia.push([String(v), new Error().stack]); } return pon.apply(this, arguments); };
    let vuelo; Object.defineProperty(window, "__mcVuelo", { configurable: true, get() { return vuelo; }, set(v) { vuelo = v; S.m.push([ya(), "v" + v]); } });
    ["mc-boot-ready", "mc-posada", "mc-open-settings"].forEach((n) => window.addEventListener(n, () => S.m.push([ya(), n])));
  }, SONDA === "llena");
  await seedLoggedInDashboard(page, { budget: 777, accounts: [{ id: "a1", ent: "sabadell", name: "Banco", value: 4321 }] });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  await expect(page.locator(".set-card").first()).toBeVisible({ timeout: 10_000 });
  await page.evaluate(() => {
    const real = mcLoadRaw("micartera_v3") || {};
    real.expenses = [{ id: "r1", amount: 40, cat: "casa", date: "2026-09-02" }];
    if (window.__sonda) window.__sonda.prueba = window.__sonda.w.length; // esta escritura es de la prueba, no de la app
    mcSaveRaw("micartera_v3", real);
  });
  const foto = () => page.evaluate(() => { const t = performance.now(); return [t, JSON.stringify(mcLoadRaw("micartera_v3"))]; });
  const antes = await foto();
  await page.evaluate(() => mcSaveRaw("micartera_sandbox", { _dataVer: 6, onboarded: true, budget: 1000, accounts: [{ id: "x", ent: "revolut", name: "R", value: 99 }],
    expenses: [{ id: "g1", amount: 12.5, cat: "comida", date: "2026-09-01" }, { id: "g2", amount: 2.4, cat: "comida", date: "2026-09-10" }] }));
  expect(await page.evaluate(() => mcLoadRaw("micartera_sandbox").expenses.length)).toBe(2);
  await page.evaluate(() => mcSeedSandboxVacio());
  const despues = await foto();
  // Ya comparadas: se espera a la divisa tambien sin sonda, para que la carga del equipo sea la misma con y sin ella.
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem("micartera_v3")).fx || 0) > 0.93, null, { timeout: 15000 });
  const S = SONDA === "no" ? null : await page.evaluate(() => window.__sonda);
  const a = JSON.parse(antes[1]), d = JSON.parse(despues[1]);
  const camb = [...new Set([...Object.keys(a), ...Object.keys(d)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(d[k]));
  fs.appendFileSync(process.env.M_OUT, JSON.stringify({ v: CAR, rate: RATE, sonda: SONDA, traza: process.env.M_TRAZA || "", antes: antes[0], despues: despues[0], roja: antes[1] !== despues[1], camb, S }) + "\n");
});

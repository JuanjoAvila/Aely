import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, esperaNubeQuieta } from "./fixtures.mjs";

/* CRUZAR EL MES CON LA APP ABIERTA (23/12/2026). El mes solo se cerraba al cargar o al bajar otra cartera de
   la nube: quien cruzaba la medianoche con la app viva veía el saldo de principio del mes anterior, sin su neto,
   y el histórico guardaba esa cifra en el día 1. Las cifras esperadas van a mano y, además, tienen que ser las
   de la propia app recargada a esa hora. */
const gasto = (id, date, amount, ent) => ({ id, date, amount, category: "super", merchant: "Tienda " + id, ent, source: "manual" });
/* Diaria a mano: 5.000 al empezar noviembre, 300 de gasto en noviembre y 40 en diciembre.
   Recibos a mano: 2.000 y una cuota de luz de 50 el día 10 de cada mes. */
const estado = (extra) => Object.assign({
  __seedOnce: true, __cloudPersist: true, budget: 900, lastBackup: Date.now(), trAnchor: "2026-11",
  _netoUnaCuenta: true, _dynBalAnchored: true,
  accounts: [
    { id: "diaria", ent: "revolut", name: "Diaria", role: "diario", spendFrom: true, value: 5000 },
    { id: "recibos", ent: "sabadell", name: "Recibos", role: "fijos", value: 2000 },
  ],
  fixed: [{ id: "luz", name: "Luz sintética", amount: 50, freq: "mes", day: 10, account: "sabadell", cat: "luz" }],
  goals: [], accountBalanceHistory: {},
  expenses: [gasto("a", "2026-11-05T12:00:00", 120, "revolut"), gasto("b", "2026-11-20T12:00:00", 180, "revolut")],
  settings: { lang: "es", autoPrices: false, theme: "green", expenseBanks: ["revolut"], reservaRules: [] },
}, extra);

async function visible(page, si) {
  await page.evaluate((v) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (v ? "visible" : "hidden") });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => !v });
    document.dispatchEvent(new Event("visibilitychange"));
  }, si);
}
const abre = async (page) => { await page.waitForFunction(() => !document.getElementById("mc-load")); await dismissNews(page); };
const cartera = async (page) => { await page.locator('.botnav-tab[data-tour="cartera"]').click(); await page.waitForTimeout(1500); };
const textos = (page) => page.evaluate(() => {
  const w = document.createTreeWalker(document.querySelector(".page-scroll-host"), NodeFilter.SHOW_TEXT), r = [];
  while (w.nextNode()) { const x = w.currentNode.nodeValue.trim(); if (x) r.push(x); }
  return r;
});
// Lo guardado, lo que se pinta en la fila de la cuenta y el histórico.
const foto = async (page) => {
  await page.waitForTimeout(1200);
  return page.evaluate(() => {
    const s = mcLoadRaw(mcStateKey()), de = (id) => (s.accounts.find((a) => a.id === id) || {}).value;
    const fila = (id) => { const f = document.querySelector('.page [data-account-id="' + id + '"]'); return f ? (f.textContent.match(/-?[\d.]+,\d\d/) || [null])[0] : null; };
    const hist = {}; Object.keys(s.accountBalanceHistory || {}).forEach((k) => { hist[k] = s.accountBalanceHistory[k].map((p) => p.day + " " + p.value); });
    return { mes: s.trAnchor, diaria: de("diaria"), recibos: de("recibos"), pinta: [fila("diaria"), fila("recibos")], hist };
  });
};
async function empieza(page, ini, extra) {
  await page.clock.install({ time: new Date(ini) });
  await seedLoggedInDashboard(page, estado(extra));
  await page.goto("/"); await abre(page);
  if (!extra || !extra.__cloudErrors) await esperaNubeQuieta(page);
  await cartera(page);
}
async function comoRecargar(page, f, t) {
  await page.context().setOffline(false);
  await page.reload(); await abre(page); await cartera(page);
  expect(await foto(page)).toEqual(f);
  expect(t).toEqual(await textos(page));
}
const ultimo = (f, id) => f.hist["acc:" + id].at(-1);

test.describe("Madrid", () => {
  test.use({ timezoneId: "Europe/Madrid" });
  test("abierta y a la vista a medianoche", async ({ page }) => {
    await empieza(page, "2026-11-30T22:55:00Z");
    const antes = await foto(page);
    expect(antes).toMatchObject({ mes: "2026-11", diaria: 5000, recibos: 2000, pinta: ["4.700,00", "1.950,00"] });
    await page.clock.fastForward("00:06:00");
    await page.waitForTimeout(1500);
    const f = await foto(page), t = await textos(page);
    expect(f).toMatchObject({ mes: "2026-12", diaria: 4700, recibos: 1950, pinta: ["4.700,00", "1.950,00"] });
    expect(ultimo(f, "diaria")).toBe("2026-12-01 4700");
    expect(ultimo(f, "recibos")).toBe("2026-12-01 1950");
    await comoRecargar(page, f, t);
  });
  for (const sinRed of [false, true]) test("escondida y vuelve ya en el mes nuevo" + (sinRed ? ", sin conexión" : ""), async ({ page }) => {
    await empieza(page, "2026-11-30T20:00:00Z", sinRed ? { __cloudErrors: { app_state: "Failed to fetch", expenses: "Failed to fetch" } } : {});
    await visible(page, false);
    if (sinRed) await page.context().setOffline(true);
    await page.clock.fastForward("12:00:00");
    await visible(page, true);
    await page.waitForTimeout(3000);
    const f = await foto(page), t = await textos(page);
    expect(f).toMatchObject({ mes: "2026-12", diaria: 4700, recibos: 1950, pinta: ["4.700,00", "1.950,00"] });
    expect(ultimo(f, "diaria")).toBe("2026-12-01 4700");
    expect(ultimo(f, "recibos")).toBe("2026-12-01 1950");
    await comoRecargar(page, f, t);
  });
  test("vuelve con dos meses por medio", async ({ page }) => {
    await empieza(page, "2026-11-30T20:00:00Z");
    await visible(page, false);
    for (let i = 0; i < 3; i++) await page.clock.fastForward(21 * 864e5);   // 63 días en tres veces: de golpe no cabe
    await visible(page, true);
    await page.waitForTimeout(3000);
    const f = await foto(page), t = await textos(page);
    expect(f).toMatchObject({ mes: "2027-02", diaria: 4700, recibos: 1850, pinta: ["4.700,00", "1.850,00"] });
    expect(ultimo(f, "recibos")).toBe("2027-02-01 1850");
    await comoRecargar(page, f, t);
  });
  test("corregir el saldo justo después de medianoche parte del mes ya cerrado", async ({ page }) => {
    await empieza(page, "2026-11-30T22:55:00Z");
    await page.clock.fastForward("00:06:00");
    await page.locator('.page [data-account-id="recibos"]').click();
    const ficha = page.locator(".v4-sheet");
    await ficha.getByRole("button", { name: /Corregir saldo/i }).click();
    for (const n of ["7", "7", "7"]) await ficha.locator(".v4-keys button").filter({ hasText: new RegExp("^" + n + "$") }).click();
    await page.locator(".v4-sheet-back").click({ position: { x: 10, y: 10 } });
    await expect(ficha).toHaveCount(0);
    const f = await foto(page);
    expect(f).toMatchObject({ mes: "2026-12", diaria: 4700, recibos: 777, pinta: ["4.700,00", "777,00"] });
    expect(ultimo(f, "recibos")).toBe("2026-12-01 777");
  });
});
test.describe("Canarias", () => {
  test.use({ timezoneId: "Atlantic/Canary" });
  // El histórico va por el día de Madrid y el mes por el reloj del aparato: hay una hora en que no coinciden.
  test("la medianoche de Madrid no cierra el mes; la suya sí", async ({ page }) => {
    await empieza(page, "2026-11-30T22:55:00Z");
    await page.clock.fastForward("00:06:00");   // 23:01 en Canarias, ya día 1 en Madrid
    await page.waitForTimeout(1500);
    const a = await foto(page);
    expect(a).toMatchObject({ mes: "2026-11", diaria: 5000, recibos: 2000, pinta: ["4.700,00", "1.950,00"] });
    expect(ultimo(a, "diaria")).toBe("2026-12-01 4700");
    await page.clock.fastForward("01:00:00");   // 00:01 en Canarias
    await page.waitForTimeout(1500);
    const f = await foto(page), t = await textos(page);
    expect(f).toMatchObject({ mes: "2026-12", diaria: 4700, recibos: 1950, pinta: ["4.700,00", "1.950,00"] });
    expect(ultimo(f, "diaria")).toBe("2026-12-01 4700");
    await comoRecargar(page, f, t);
  });
});

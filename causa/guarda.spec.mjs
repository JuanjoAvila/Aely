// Punto 2: lo que guarda la app sola a los 5 s de arrancar, en cada fecha del caso, con lo que ella misma dejo en la fecha anterior.
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { seedLoggedInDashboard, estadoHeredado } from "./fixtures.mjs";
test.use({ timezoneId: "Europe/Madrid" });
const CAR = process.env.M_V, SAL = process.env.G_OUT, SOLO = process.env.G_SOLO;
const u = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const f = (n, ent, d, amount, merchant, category, mas) => ({ id: u(n), ent, date: d + "T12:00:00.000Z", amount, merchant, obName: merchant, category, source: "ob", status: "BOOK", extId: "ref-" + n, ...mas });
const NOM = f(1, "sabadell", "2026-12-22", -1400, "NOMINA ACME SL", "ingreso", { obAcc: "S1" });
const LUZ = f(2, "sabadell", "2026-12-20", 48, "ENERGIA EJEMPLO SA", "casa", { obAcc: "S1" });
const PRE = f(3, "sabadell", "2026-12-24", 197, "PRESTAMO COCHE EJEMPLO", "deudas", { obAcc: "S1" });
const HIP = f(4, "caixabank", "2026-12-01", 660.85, "HIPOTECA EJEMPLO", "deudas", { obAcc: "C1" });
const SUP = f(5, "trade_republic", "2026-12-23", 61.2, "Super Ejemplo", "super");
const GIM = f(6, "caixabank", "2026-12-24", 30, "GIMNASIO EJEMPLO", "ocio", { obAcc: "C1" });
const NO2 = f(7, "caixabank", "2026-11-27", -1250.5, "NOMINA OTRA EMPRESA", "ingreso", { obAcc: "C1" });
const movs = [NOM, LUZ, PRE, HIP, SUP, GIM, NO2];
const btx = movs.filter((e) => e.source === "ob" && e.ent !== "trade_republic").map((e) => ({ id: "b" + e.id, ent: e.ent, date: e.date.slice(0, 10), amount: e.amount, merchant: e.merchant, status: "BOOK", obAcc: e.obAcc }));
const M = 2026 * 12 + 11;
const perfil = { autoPrices: false, theme: "green", gTotalMode: "net", expenseBanks: ["sabadell", "trade_republic", "caixabank"], profile: { fullName: "Ana Ejemplo Prueba" } };
const rica = (leida) => ({
  budget: 1200, settings: perfil, trAnchor: "2026-12",
  accounts: [
    { id: "sb", ent: "sabadell", name: "Cuenta nomina", role: "fijos", value: 1500, balSaldo: 1500, bankIban: "S1", anclaReglas: { r: 240, v: 1500, t: leida } },
    { id: "cx", ent: "caixabank", name: "Cuenta casa", role: "ambos", value: 2210.4, balSaldo: 2210.4, bankIban: "C1", anclaReglas: { r: 240, v: 2210.4, t: leida } },
    { id: "tr", ent: "trade_republic", name: "Efectivo TR", role: "diario", spendFrom: true, value: 900 },
    { id: "ef", ent: "efectivo", name: "Sobre", role: "fijos", value: 120 }],
  obAccounts: [{ id: "ob-rv", ent: "revolut", name: "Revolut inventada", value: 340, cur: "EUR" }],
  obBalAt: { "Banco de Sabadell": leida, CaixaBank: leida },
  flows: [{ id: "nom", kind: "income", name: "Nomina", amount: 1400, to: "sabadell", day: 31 }, { id: "nom2", kind: "income", name: "Nomina Otra", amount: 1250.5, to: "caixabank", day: 28 },
    { id: "tra", kind: "transfer", name: "A gastos", amount: 300, from: "sabadell", to: "trade_republic", day: 2 }],
  fixed: [{ id: "luz", name: "Energia Ejemplo", amount: 48, freq: "mes", day: 20, account: "sabadell" }, { id: "gim", name: "Gimnasio Ejemplo", amount: 30, freq: "mes", day: 26, account: "caixabank" },
    { id: "seg", name: "Seguro Ejemplo", amount: 312, freq: "ano", month: 1, day: 5, account: "sabadell" }],
  debts: [
    { id: "hipo", ent: "familia", name: "Hipoteca Ejemplo", value: 120000, original: 180000, monthly: 660.85, day: 1, asOf: M, account: "caixabank" },
    { id: "coche", ent: "familia", name: "Prestamo coche Ejemplo", value: 5400, original: 15000, monthly: 197, day: 26, asOf: M, account: "sabadell" },
    { id: "fin", ent: "familia", name: "Financiacion Ejemplo", value: 300, original: 900, monthly: 100, amort: 100, months: 3, day: 29, asOf: M - 1, account: "sabadell" }],
  goals: [{ id: "g1", name: "Viaje inventado", emoji: "V", target: 3000, saved: 400, monthly: 50, deadline: "2027-08" }, { id: "col", kind: "emergencia", meses: 6, name: "Colchon", emoji: "C", target: 6000, saved: 900, monthly: 0, deadline: null, done: false }],
  oneoffs: [{ id: "o1", name: "Pago suelto", amount: 85, account: "sabadell", year: 2026, month: 12, day: 30 }],
  investments: [{ id: "fund", ent: "trade_republic", name: "Fondo inventado", value: 5200, cost: 4800 }, { id: "usd", ent: "revolut", name: "Accion inventada", value: 700, units: 3, cur: "USD" }],
  assets: [{ id: "home", name: "Piso inventado", kind: "piso", value: 180000 }], aportaciones: [{ id: "ap", name: "Fondo inventado", amount: 100, day: 3, invId: "fund", account: "trade_republic", active: true }],
  shared: [{ id: "vj1", name: "Viaje compartido", emoji: "V", people: ["Yo", "Eva"], items: [] }],
  expenses: movs, bankTx: btx,
});
const links = [{ aspsp_name: "Banco de Sabadell", status: "active" }, { aspsp_name: "CaixaBank", status: "active" }];
const CASOS = {
  minima: { dias: ["2026-12-29", "2027-01-01"], s: { budget: 777, accounts: [{ id: "a1", ent: "sabadell", name: "Banco", value: 4321 }] } },
  "heredada-octubre": { dias: ["2026-10-13", "2026-11-01", "2026-12-29"], s: estadoHeredado("2026-10-13") },
  "heredada-fin-de-ano": { dias: ["2026-12-31", "2027-01-01", "2027-02-03"], s: estadoHeredado("2026-12-31") },
  "rica-leida-este-mes": { dias: ["2026-12-25", "2026-12-31", "2027-01-01", "2027-01-05"], s: rica("2026-12-25T10:00:00.000Z") },
  "rica-leida-el-mes-pasado": { dias: ["2026-12-29", "2027-01-01"], s: rica("2026-11-28T10:00:00.000Z") },
  "rica-con-nube": { dias: ["2026-12-29", "2027-01-01"], s: { ...rica("2026-12-28T10:00:00.000Z"), __cloudPersist: true, __cloudRows: { bank_links: links } } },
};
for (const [nombre, c] of Object.entries(CASOS)) if (!SOLO || SOLO.split(",").includes(nombre)) test("guarda " + nombre, async ({ page }) => {
  test.setTimeout(120_000);
  const t0 = c.dias.map((d) => Date.parse(d + "T10:30:00Z"));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => /frankfurter/.test(r.request().url())
    ? r.fulfill({ json: { amount: 1, base: "EUR", date: "2026-12-28", rates: { USD: 1.0677, GBP: 0.87 } }, headers: { "access-control-allow-origin": "*" } }) : r.abort());
  await page.addInitScript((primero) => {
    // Reloj del caso (corre) e identificadores contados: asi dos pasadas de la misma version salen iguales.
    const N = Date, off = Number(sessionStorage.getItem("__reloj") || primero) - N.now();
    function F(...a) { const v = a.length ? a : [N.now() + off]; return new.target ? Reflect.construct(N, v, new.target) : new N(N.now() + off).toString(); }
    Object.setPrototypeOf(F, N); F.prototype = N.prototype; F.now = () => N.now() + off; window.Date = F;
    let n = 0, x = 7; const dia = String(Math.floor(F.now() / 864e5)); crypto.randomUUID = () => "99999999-0000-4000-8000-" + dia + String(++n).padStart(7, "0");
    Math.random = () => (x = (x * 16807) % 2147483647) / 2147483647;
  }, t0[0]);
  await seedLoggedInDashboard(page, { __seedOnce: true, ...JSON.parse(JSON.stringify(c.s)) });
  for (let i = 0; i < t0.length; i++) {
    if (i) { await page.evaluate((t) => sessionStorage.setItem("__reloj", String(t)), t0[i]); await page.reload(); } else await page.goto("/");
    await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
    for (const seg of [5, 9]) {
      await page.waitForFunction((ms) => performance.now() >= ms, seg * 1000, { polling: 100 });
      const g = await page.evaluate(() => {
        const o = {}; for (let k = 0; k < localStorage.length; k++) { const q = localStorage.key(k); o[q] = localStorage.getItem(q); }
        return { o, nube: JSON.parse(JSON.stringify(window.__e2eCloudRows || {})), junta: mcLoadRaw("micartera_v3") };
      });
      fs.appendFileSync(SAL, JSON.stringify({ v: CAR, caso: nombre, dia: c.dias[i], seg, t: t0[i], ...g }) + "\n");
    }
  }
});

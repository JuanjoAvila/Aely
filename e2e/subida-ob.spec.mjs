import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, FIXTURE_NOW, installFixtureClock } from "./fixtures.mjs";

/* LO QUE TRAE EL BANCO SE SUBE AL MOMENTO (14/12/2026). Las subidas se leían justo tras `set()`; con el
   móvil cargado React aún no había ejecutado el updater y ni el alta, ni la marca de recibo, ni la
   recategorización salían hacia la nube. Aquí React va frenado a propósito (`__freno`, ms que tarda su
   planificador en atender), que es el móvil cargado pero siempre igual. */
const day = (n) => new Date(FIXTURE_NOW + n * 864e5).toISOString().slice(0, 10);
const DIA = day(-2);
const LLOGUER = { id: "00000000-0000-4000-8000-000000000796", date: DIA + "T11:00:00.000Z", amount: 600, merchant: "Lloguer", obName: "Movimiento",
  category: "recibos", source: "ob", ent: "trade_republic", obAcc: "ES00TR", status: "BOOK" };
const SALIDA = { id: "00000000-0000-4000-8000-000000000797", date: DIA + "T12:00:00.000Z", amount: 5, merchant: "Movimiento", obName: "Movimiento",
  category: "otros", source: "ob", ent: "trade_republic", obAcc: "ES00TR", status: "BOOK" };
const enNube = (e) => ({ id: e.id, user_id: "e2e-user", fecha: e.date, importe: e.amount, comercio: e.merchant, cat: e.category, source: "ob:" + e.ent, ob_name: e.obName });
const respuesta = (txs) => ({ data: { ok: true, links: [{ aspsp: "Trade Republic", ok: true, ack: "acuse-sintetico",
  accounts: [{ uid: "ES00TR", ok: true, balances: [], transactions: txs }] }] }, error: null });
const CAFE = { date: day(-1), amount: 3.2, merchant: "Panaderia Ejemplo", status: "BOOK" };

async function abre(page, { expenses = [], txs = [CAFE], estado = {} } = {}) {
  await installFixtureClock(page);
  await page.addInitScript(() => {
    const MC = window.MessageChannel;
    window.MessageChannel = function () {
      const c = new MC(), post = c.port2.postMessage.bind(c.port2);
      c.port2.postMessage = (m) => (window.__freno ? setTimeout(() => post(m), window.__freno) : post(m));
      return c;
    };
  });
  await seedLoggedInDashboard(page, Object.assign({ __seedOnce: true, __cloudPersist: true, _historyOwner: "e2e-user", budget: 350, hasBankLink: true,
    accounts: [{ id: "tr", ent: "trade_republic", role: "diario", value: 3000 }],
    settings: { autoPrices: false, theme: "green", expenseBanks: ["trade_republic"] },
    expenses, gemelos: [], bankTx: [], deleted: [], fixed: [], debts: [], oneoffs: [], flows: [], goals: [],
    __cloudRows: { expenses: expenses.map(enNube), bank_links: [{ aspsp_name: "Trade Republic", aspsp_country: "DE", status: "active", valid_until: "2027-01-01T00:00:00Z", accounts: [{ uid: "ES00TR" }] }] },
    __cloudFns: { "bank-sync": respuesta(txs) } }, estado));
  await page.goto("/"); await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load")); await dismissNews(page);
  await espia(page);
  await page.waitForTimeout(1500);
}
const espia = (page) => page.evaluate(() => {
  window.__sube = [];
  const pon = (n, f) => { const o = cloud[n]; cloud[n] = function (e, ...a) {
    window.__sube.push(Object.assign({ que: n, id: e.id, guardado: (JSON.parse(localStorage.getItem("micartera_v3_exp") || "[]")).some((x) => x.id === e.id) }, f(e, ...a)));
    return o.call(cloud, e, ...a); }; };
  pon("addExpense", (e) => ({ comercio: e.merchant, source: expenseSourceForCloud(e) }));
  pon("setExpenseRecibo", (e) => ({ recibo: e.reciboId || null }));
  pon("setExpenseCat", (e, cat) => ({ cat }));
  pon("setExpenseDeuda", (e) => ({ deuda: e.debtId }));
  pon("setExpenseMeta", (e) => ({ meta: e.goalId || null }));
});
const sube = (page, que) => page.evaluate((q) => window.__sube.filter((x) => !q || x.que === q), que);
const sync = (page, ms = 400) => page.evaluate((f) => { window.__freno = f; window.dispatchEvent(new CustomEvent("mc-bank-role-changed")); }, ms);
const nube = (page) => page.evaluate(() => window.__e2eCloudRows.expenses.map((r) => ({ id: r.id, comercio: r.comercio, source: r.source, cat: r.cat })));
// El `set` de la app, el mismo que usa la hoja de la cuenta al cambiar su rol.
const cambia = (page, fn) => page.evaluate((src) => {
  const n = document.querySelector(".botnav"), k = Object.keys(n).find((x) => x.startsWith("__reactFiber"));
  let raiz = n[k]; while (raiz.return) raiz = raiz.return;
  const pila = [raiz]; let set = null;
  while (pila.length && !set) { const f = pila.pop(); if (!f) continue; const p = f.memoizedProps;
    if (p && typeof p.set === "function" && p.state && p.state.accounts) set = p.set; pila.push(f.sibling, f.child); }
  if (!set) throw new Error("no se encuentra el set de la app");
  set((0, eval)("(" + src + ")"));
}, fn.toString());

test("con el móvil cargado, lo importado sube una vez, ya guardado, y se avisa", async ({ page }) => {
  await abre(page); await sync(page);
  await expect(page.getByText(/^💳|1 (compra|movimiento|gasto)/).first()).toBeVisible({ timeout: 8000 });
  await page.waitForTimeout(1500);
  const altas = await sube(page, "addExpense");
  expect(altas.map((x) => [x.comercio, x.guardado])).toEqual([["Panaderia Ejemplo", true]]);
  expect((await nube(page)).map((r) => r.comercio)).toEqual(["Panaderia Ejemplo"]);
});

test("la marca de recibo que pone la importación llega a la nube", async ({ page }) => {
  await abre(page, { expenses: [LLOGUER], txs: [], estado: {
    accounts: [{ id: "tr", ent: "trade_republic", role: "fijos", value: 3000 }], settings: { autoPrices: false, theme: "green", expenseBanks: [] },
    fixed: [{ id: "llog", day: Number(DIA.slice(8)), freq: "mes", name: "Lloguer", amount: 600, account: "trade_republic", category: "hogar" }] } });
  // Enlazado a mano cuando su cuenta no era de gasto: no contaba y la fila se quedó sin marca.
  await cambia(page, (s) => { const d = new Date(); return linkFixedPayment(s, s.expenses.find((e) => e.amount === 600).id, "llog", d.getFullYear(), d.getMonth() + 1, d.getDate()); });
  await page.waitForTimeout(600);
  expect((await nube(page))[0].source).toBe("ob:trade_republic");
  // Pasa a ser de gasto: cambiar el rol lee el banco, y con el móvil cargado las dos cosas entran en
  // el mismo commit. La fila ya sale marcada de la importación y el efecto del #796 no tiene qué subir.
  await page.evaluate(() => { window.__freno = 400; });
  await cambia(page, (s) => Object.assign({}, s, { accounts: s.accounts.map((a) => Object.assign({}, a, { role: "diario" })), settings: Object.assign({}, s.settings, { expenseBanks: ["trade_republic"] }) }));
  await sync(page);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3_exp"))[0].reciboId)).toBe("llog");
  await expect.poll(async () => (await nube(page))[0].source, { timeout: 4000 }).toContain("~recibo.llog");
  expect((await sube(page, "setExpenseRecibo")).map((x) => [x.recibo, x.guardado])).toEqual([["llog", true]]);
});

test("lo que la importación recategoriza llega a la nube", async ({ page }) => {
  await abre(page, { expenses: [SALIDA], txs: [{ date: DIA, amount: -5, merchant: "Ingreso", status: "BOOK" }],
    estado: { accounts: [{ id: "tr", ent: "trade_republic", role: "diario", value: 3000, rewardInv: "fondo" }] } });
  await sync(page);
  await expect.poll(() => page.evaluate((id) => JSON.parse(localStorage.getItem("micartera_v3_exp")).find((e) => e.id === id).category, SALIDA.id)).toBe("inversion");
  await expect.poll(async () => (await nube(page)).find((r) => r.id === SALIDA.id).cat, { timeout: 4000 }).toBe("inversion");
  expect((await sube(page, "setExpenseCat")).map((x) => [x.id, x.cat])).toEqual([[SALIDA.id, "inversion"]]);
});

test("si la app muere con el alta a medio subir, al reabrir queda una fila en el móvil y una en la nube", async ({ page }) => {
  await abre(page);
  // La petición sale y no llega nunca: es la app que se cierra entre guardar y subir.
  await page.evaluate(() => { cloud.addExpense = function (e) { window.__colgada = e.id; return new Promise(() => {}); }; });
  await sync(page);
  await expect.poll(() => page.evaluate(() => window.__colgada || null)).not.toBeNull();
  const id = await page.evaluate(() => window.__colgada);
  expect(await nube(page)).toEqual([]);
  await page.reload(); await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await expect.poll(async () => (await nube(page)).map((r) => [r.id, r.comercio]), { timeout: 8000 }).toEqual([[id, "Panaderia Ejemplo"]]);
  // Y volver a leer el mismo movimiento del banco no la repite en ningún lado.
  await espia(page); await sync(page, 0); await page.waitForTimeout(2500);
  const movil = await page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3_exp")).map((e) => e.id));
  expect(movil).toEqual([id]);
  expect((await nube(page)).map((r) => r.id)).toEqual([id]);
  expect(await sube(page, "addExpense")).toEqual([]);
});

/* Cada toque sube UNA vez (14/12/2026): con el móvil cargado React ejecuta dos veces el updater y la cuota y
   la meta salían dos veces hacia la nube. */
const CARGO = { id: "00000000-0000-4000-8000-000000000798", date: DIA + "T12:00:00.000Z", amount: 250, merchant: "Cargo Ejemplo", obName: "Cargo Ejemplo",
  category: "otros", source: "ob", ent: "trade_republic", obAcc: "ES00TR", status: "BOOK" };
for (const ms of [400, 0]) for (const que of ["cuota", "meta"]) test("marcar la " + que + " sube una sola vez" + (ms ? " con el móvil cargado" : ""), async ({ page }) => {
  await abre(page, { expenses: [CARGO], txs: [], estado: {
    debts: [{ id: "coche", name: "Coche", value: 4000, original: 8000, monthly: 200, months: 20, day: 5, account: "trade_republic", asOf: 2026 * 12 + 8 }],
    goals: [{ id: "viaje", name: "Viaje", target: 1000, saved: 0, done: false, createdAt: "2026-08-01T10:00:00Z" }] } });
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await page.locator("button.v4-mov:visible").filter({ hasText: "Cargo Ejemplo" }).first().click();
  await page.getByTestId(que === "meta" ? "exp-meta" : "exp-debt").click();
  if (que === "meta") {
    await page.getByTestId("exp-meta-viaje").click();
    await page.evaluate((f) => { window.__freno = f; }, ms);
    await page.getByRole("dialog").getByRole("button", { name: "Sí, es para la meta" }).click();
  } else {
    const coche = page.getByTestId("exp-cuota-de").getByRole("button", { name: /Coche/ }); await expect(coche).toBeVisible();
    await page.evaluate((f) => { window.__freno = f; }, ms);
    // Con otro cambio aún en cola (una bajada de la nube), React atiende el toque y luego rehace los dos en orden.
    if (ms) await cambia(page, (s) => Object.assign({}, s, { lastSync: Date.now() }));
    await coche.evaluate((b) => b.click());
  }
  const puerta = que === "meta" ? "setExpenseMeta" : "setExpenseDeuda";
  await expect.poll(async () => (await sube(page, puerta)).length, { timeout: 8000 }).toBeGreaterThan(0);
  await page.waitForTimeout(2500);
  expect((await sube(page, puerta)).map((x) => [x.id, x.meta || x.deuda])).toEqual([[CARGO.id, que === "meta" ? "viaje" : "coche"]]);
  expect((await nube(page))[0].source).toContain(que === "meta" ? "~meta.viaje" : "~deuda.coche");
});

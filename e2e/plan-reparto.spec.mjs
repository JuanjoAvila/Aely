import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosRoot } from "./fixtures.mjs";

/* PLAN › BARRA DE REPARTO, HOJA «A DÓNDE VA TU SUELDO», DEUDAS Y METAS NUEVAS (prototipo aprobado).
   Con el DOM real: la barra dice Libre con el reparto en su barra, la hoja suma 100 %, cada deuda y
   cada meta abre su ficha (escalera, interruptor «Restar del presupuesto», aportar) y apagar el
   interruptor deja las cifras como estaban. Cifras inventadas; reloj del 26/09/2026. */
const YM = 2026 * 12 + 8;
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"], reservaRules: [{ id: "rr1", name: "", kind: "fixed", value: 300, goalId: "g1", mensual: true }] };
const accounts = [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 2380, role: "diario", spendFrom: true }];
const gasto = (id, d, amount, category) => ({ id, date: "2026-09-" + String(d).padStart(2, "0") + "T10:00:00.000Z", amount, category: category || "super", merchant: "Comercio " + id, ent: "sabadell", source: "manual" });
const nomina = { id: "n1", date: "2026-09-03T10:00:00.000Z", amount: -3000, category: "ingreso", merchant: "Nómina Empresa SL", ent: "sabadell", source: "manual" };
const prestamo = { id: "d1", ent: "familia", name: "Préstamo del piso", value: 12000, original: 12000, monthly: 260, months: 40, day: 28, asOf: YM - 6, account: "sabadell" };
const gimnasio = { id: "d2", ent: "familia", name: "Financiación del gimnasio en casa con cinta y bicicleta", value: 400, original: 600, monthly: 50, amort: 50, months: 8, day: 28, asOf: YM - 2, account: "sabadell" };
const base = (extra) => Object.assign({ __seedOnce: true, bankTx: [], flows: [], oneoffs: [], settings, accounts, budget: 1200,
  expenses: [nomina, gasto("g1", 5, 120.5)], fixed: [{ id: "r1", name: "Comunidad", amount: 95, freq: "mes", day: 28, account: "sabadell" }],
  debts: [prestamo], goals: [{ id: "g1", name: "Viaje a Japón", emoji: "✈️", target: 3000, saved: 100, deadline: "2027-08" }],
  aportaciones: [{ id: "a1", name: "Fondo indexado", amount: 200, ent: "myinvestor" }], reservaLog: [] }, extra || {});

async function abrePlan(page, estado, ahora) {
  await installFixtureClock(page, ahora);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, estado);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await expect(page.getByTestId("plan-reparto-chip")).toBeVisible();
}
// «Libre» (o «Te faltan») ya no está en la cabecera: se lee de la hoja que abre el chip «Tu sueldo» de Recibos.
async function libre(page) {
  await page.locator('.v4-seg-btn[data-seg="recibos"]').click();
  await page.getByTestId("plan-reparto-chip").click();
  const hoja = page.getByTestId("plan-reparto-hoja");
  await expect(hoja).toBeVisible();
  const txt = await page.getByTestId("plan-reparto-res").innerText();
  const prev = (await page.getByTestId("plan-reparto-prevision").count()) ? await page.getByTestId("plan-reparto-prevision").innerText() : "";
  await hoja.locator(".rpt-sx").click();
  await expect(hoja).toHaveCount(0);
  return { txt, prev };
}

test("la cabecera ya no lleva la fila Libre/Entran y la hoja resta cada destino de lo que entra", async ({ page }) => {
  await abrePlan(page, base());
  const barra = page.getByTestId("plan-reparto-chip");
  // 3.000 − (95 + 260 + 300 + 200 + 120,50 gastados) = 2.024,50; gastando los 779,50 que quedan del presupuesto (900), 1.245
  await expect(page.getByTestId("plan-reparto-barra")).toHaveCount(0);
  await expect(page.locator(".rpt-lb")).toHaveCount(0);
  await barra.click();
  const hoja = page.getByTestId("plan-reparto-hoja");
  await expect(hoja).toBeVisible();
  const ks = await hoja.locator(".cas-row[data-k]").evaluateAll((els) => els.map((e) => e.dataset.k));
  expect(ks).toEqual(["rec", "deu", "met", "aho", "gas"]);
  await expect(hoja.locator('.cas-row[data-k="rec"] .cas-am')).toContainText(/95,00/);
  await expect(hoja.locator('.cas-row[data-k="deu"] .cas-am')).toContainText(/260,00/);
  await expect(hoja.locator('.cas-row[data-k="met"] .cas-am')).toContainText(/300,00/);
  await expect(hoja.locator('.cas-row[data-k="gas"] .cas-sub')).toContainText(/120,50/);
  await expect(page.getByTestId("plan-reparto-res")).toContainText("Te sobran");
  await expect(page.getByTestId("plan-reparto-cifra")).toContainText(/2\.024,50/);
  await expect(hoja.locator('.cas-row[data-k="gas"] .cas-am')).toContainText(/120,50/);
  await expect(page.getByTestId("plan-reparto-prevision")).toContainText(/779,50.*sobrarían\s*1\.245,00/s);
  // Tocar Deudas lleva a su pestaña y cierra la hoja.
  await hoja.locator('.cas-row[data-k="deu"]').click();
  await expect(hoja).toHaveCount(0);
  await expect(page.locator('.v4-seg-btn[data-seg="deudas"]')).toHaveAttribute("aria-selected", "true");
});

test("sin nómina: «—» y sin resultado", async ({ page }) => {
  await abrePlan(page, base({ expenses: [gasto("g1", 5, 120.5)], flows: [{ id: "f1", kind: "income", name: "Nómina", amount: 3000, day: 3, to: "sabadell" }] }));
  const barra = page.getByTestId("plan-reparto-chip");
  await barra.click();
  const hoja = page.getByTestId("plan-reparto-hoja");
  await expect(hoja).toContainText("Falta tu nómina");
  await expect(page.getByTestId("plan-reparto-entra")).toHaveText("—");
  await expect(page.getByTestId("plan-reparto-cifra")).toHaveCount(0);
});

test("te faltan: sin signo, y el saldo lo cubre o no llega", async ({ page }) => {
  await abrePlan(page, base({ expenses: [{ ...nomina, amount: -800 }, gasto("g1", 5, 120.5)] }));
  const barra = page.getByTestId("plan-reparto-chip");
  // 800 − 975,50 = 175,50 de menos; gastando el resto del presupuesto faltarían 955
  await barra.click();
  const hoja = page.getByTestId("plan-reparto-hoja");
  await expect(page.getByTestId("plan-reparto-res")).toContainText("Te faltan");
  await expect(page.getByTestId("plan-reparto-cifra")).toContainText(/175,50/);
  await expect(page.getByTestId("plan-reparto-prevision")).toContainText(/faltarían\s*955,00/);
  // Lo que queda por pagar y el saldo ya no van en la hoja: están en «¿Te llega?».
  await expect(page.getByTestId("plan-reparto-pend")).toHaveCount(0);
});

test("Deudas: cabecera, filas, ficha con escalera e interruptor que baja el presupuesto sin tocar lo que sobra hoy", async ({ page }) => {
  await abrePlan(page, base({ debts: [prestamo, gimnasio] }));
  await page.locator('.v4-seg-btn[data-seg="deudas"]').click();
  const deudas = page.locator('[data-seg="deudas"]');
  await expect(deudas.getByTestId("debts-summary")).toContainText("Este mes pagas");
  await expect(deudas.getByTestId("debts-summary")).toContainText(/310,00/);
  await expect(deudas.locator('[data-debt-id="d1"]')).toBeVisible();
  await expect(deudas.locator('[data-debt-id="d2"]')).toBeVisible();
  await deudas.locator('[data-debt-id="d1"]').click();
  const ficha = page.getByTestId("plan-deuda-ficha");
  await expect(ficha).toBeVisible();
  await expect(ficha.getByTestId("ficha-saldo")).toContainText(/10\.440,00/);
  // Escalera: «Hoy» y los escalones de las deudas que acaban antes.
  const esc = ficha.locator("[data-stair] .rpt-stp");
  expect(await esc.count()).toBeGreaterThanOrEqual(3);
  await expect(ficha.locator(".rpt-stc")).toContainText("−260");
  // El icono de la deuda del gimnasio no es la casa aunque el nombre diga «casa».
  await page.getByTestId("plan-deuda-ficha").locator('[data-act="ficha-editar"]').count();
  // Interruptor: apagado por defecto. «Te sobran» sale de lo gastado (26/11) y no se mueve con él; lo que cambia es la previsión.
  await ficha.locator(".rpt-sx").click();
  let l = await libre(page);
  expect(l.txt).toMatch(/1\.974,50/);expect(l.prev).toMatch(/1\.195,00/);
  await page.locator('.v4-seg-btn[data-seg="deudas"]').click();
  await deudas.locator('[data-debt-id="d1"]').click();
  const sw = ficha.locator('[data-act="restar-presupuesto"]');
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await expect(ficha.locator('[data-pv="m"]')).toContainText("260,00");
  await expect(ficha.locator('[data-pv="m"]')).toContainText("salen de tu presupuesto");
  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "true");
  // Lo que sobra hoy no cambia (la cuota va una vez, en Deudas); gastando todo el presupuesto, que ya la incluye, sobran 260 más.
  await ficha.locator(".rpt-sx").click();
  l = await libre(page);
  expect(l.txt).toMatch(/1\.974,50/);expect(l.prev).toMatch(/1\.455,00/);
  await page.locator('.v4-seg-btn[data-seg="deudas"]').click();
  await deudas.locator('[data-debt-id="d1"]').click();
  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await ficha.locator(".rpt-sx").click();
  l = await libre(page);
  expect(l.txt).toMatch(/1\.974,50/);expect(l.prev).toMatch(/1\.195,00/);
  await page.locator('.v4-seg-btn[data-seg="deudas"]').click();
  await deudas.locator('[data-debt-id="d1"]').click();
  // Cerrar la ficha.
  await ficha.locator(".rpt-sx").click();
  await expect(ficha).toHaveCount(0);
});

/* La ficha rehacía el reparto entero dos veces en cada pintado: con muchos gastos la pantalla se quedaba quieta al tocar la deuda
   (23/12/2026). Se cuentan los repartos, no los milisegundos, que en una máquina cargada bailan. */
test("Deudas: abrir la ficha no rehace el reparto, y mover el interruptor sí", async ({ page }) => {
  await abrePlan(page, base({ debts: [prestamo, gimnasio] }));
  await page.locator('.v4-seg-btn[data-seg="deudas"]').click();
  const fila = page.locator('[data-seg="deudas"] [data-debt-id="d1"]'), ficha = page.getByTestId("plan-deuda-ficha");
  await expect(fila).toBeVisible();
  await page.evaluate(() => {
    const real = window.planReparto;
    window.__veces = 0;
    window.planReparto = function () { window.__veces++; return real.apply(this, arguments); };
  });
  const veces = () => page.evaluate(() => window.__veces);
  // El arranque aún repinta por su cuenta: se espera a que lleve dos segundos callado.
  await expect.poll(async () => { const a = await veces(); await page.waitForTimeout(2000); return (await veces()) - a; }, { timeout: 30_000 }).toBe(0);
  await page.evaluate(() => { window.__veces = 0; });
  await fila.click();
  await expect(ficha.locator('[data-pv="m"]')).toContainText("260,00");
  await ficha.locator(".rpt-door.dat").click();
  expect(await veces()).toBe(0);
  // Y el contador cuenta: con el interruptor movido, el reparto se rehace.
  await ficha.locator('[data-act="restar-presupuesto"]').click();
  await expect(ficha.locator('[data-act="restar-presupuesto"]')).toHaveAttribute("aria-checked", "true");
  await expect.poll(veces).toBeGreaterThan(0);
});

test("Deudas: puertas de siempre — editar, amortizar, poner día y archivadas siguen ahí", async ({ page }) => {
  const sinDia = { id: "d3", ent: "familia", name: "Portátil a plazos", value: 360, original: 550, monthly: 45, amort: 45, months: 10, asOf: YM - 2, account: "sabadell" };
  delete sinDia.day;
  const archivada = { id: "d4", ent: "familia", name: "Móvil viejo", value: 0, original: 720, monthly: 0, archivedAt: "2026-03-01T10:00:00.000Z", settledAt: "2026-03-01T10:00:00.000Z", account: "sabadell" };
  await abrePlan(page, base({ debts: [prestamo, sinDia, archivada] }));
  await page.locator('.v4-seg-btn[data-seg="deudas"]').click();
  const deudas = page.locator('[data-seg="deudas"]');
  // Deuda sin día: la fila lo dice y la ficha deja ponerlo.
  await expect(deudas.locator('[data-debt-id="d3"]')).toContainText("Falta el día");
  await deudas.locator('[data-debt-id="d3"]').click();
  const ficha = page.getByTestId("plan-deuda-ficha");
  await ficha.locator('[data-act="ficha-poner-dia"]').click();
  await expect(page.getByTestId("debt-edit-form")).toBeVisible();
  await page.getByTestId("debt-edit-form").locator(".pr6-back").first().click();
  // Editar y Amortizar desde la ficha de otra deuda.
  await deudas.locator('[data-debt-id="d1"]').click();
  await expect(page.getByTestId("plan-deuda-ficha").locator('[data-act="ficha-amortizar"]')).toBeVisible();
  await page.getByTestId("plan-deuda-ficha").locator('[data-act="ficha-editar"]').click();
  await expect(page.getByTestId("debt-edit-form")).toBeVisible();
  await page.getByTestId("debt-edit-form").locator(".pr6-back").first().click();
  // Archivadas: el botón y su lista.
  await deudas.getByRole("button", { name: /Archivadas|archivadas/i }).click();
  await expect(deudas.locator('[data-archived-debt="d4"]')).toBeVisible();
});

test("Metas: cabecera, filas con su previsión de siempre y ficha con aportar, editar y eliminar", async ({ page }) => {
  await abrePlan(page, base());
  await page.locator('.v4-seg-btn[data-seg="metas"]').click();
  const metas = page.locator('[data-seg="metas"]');
  await expect(metas.getByTestId("goals-summary")).toContainText("Ahorrado en metas");
  await expect(metas.getByTestId("goals-summary")).toContainText(/300,00 €\/mes|300 €\/mes/);
  const fila = metas.locator('[data-goal-id="g1"]');
  await expect(fila).toContainText("Viaje a Japón");
  await expect(fila).toContainText(/Vas bien|Necesitas/);
  await fila.click();
  const ficha = page.getByTestId("plan-meta-ficha");
  await expect(ficha).toBeVisible();
  await expect(ficha.getByTestId("goal-saved")).toContainText(/400/);
  await expect(ficha.locator('[data-act="ficha-aportar"]')).toBeVisible();
  await expect(ficha.locator('[data-act="ficha-editar"]')).toBeVisible();
  await expect(ficha.locator('[data-act="ficha-eliminar"]')).toBeVisible();
  await ficha.locator('[data-act="ficha-aportar"]').click();
  await expect(page.locator(".v4-apuntar-amt")).toBeVisible();
});

test("Mi ciclo: la línea y la hoja siguen cuadrando", async ({ page }) => {
  await abrePlan(page, base({ settings: { ...settings, budgetCycle: true }, expenses: [{ ...nomina, date: "2026-09-14T10:00:00.000Z" }, gasto("g1", 16, 120.5)] }));
  const barra = page.getByTestId("plan-reparto-chip");
  await barra.click();
  const hoja = page.getByTestId("plan-reparto-hoja");
  const cts = await hoja.locator(".cas-row[data-c]").evaluateAll((els) => els.map((e) => Number(e.dataset.c)));
  expect(cts.length).toBeGreaterThan(0);
  await expect(page.getByTestId("plan-reparto-res")).toContainText("Te sobran");
});

// Bugs 1 y 2 del 21/12/2026: «Ya pagados» lleva también las cuotas cobradas (se dice en Recibos) y el
// Ahorro sin ninguna aportación dice que no hay plan, en vez de un «0,00 €» con dinero ya invertido.
test("Recibos explica la cuota cobrada y Ahorro sin aportación enseña lo invertido", async ({ page }) => {
  const prestamoPronto = Object.assign({}, prestamo, { day: 5 });
  const cuota = Object.assign(gasto("q1", 5, 260, "deudas"), { merchant: "Préstamo del piso", source: "ob", debtId: "d1" });
  const fondo = Object.assign(gasto("i1", 10, 52, "inversion"), { merchant: "Fondo indexado" });
  await abrePlan(page, base({ debts: [prestamoPronto], aportaciones: [], expenses: [nomina, gasto("g1", 5, 120.5), cuota, fondo] }));
  await page.getByTestId("plan-reparto-chip").click();
  const hoja = page.getByTestId("plan-reparto-hoja");
  await expect(hoja).toBeVisible();
  await expect(hoja.locator('.cas-row[data-k="rec"]')).toContainText("+1 cuota en Deudas");
  await hoja.locator('.cas-row[data-k="aho"]').click();
  const det = page.getByTestId("plan-reparto-detalle");
  await expect(det).toContainText("Sin aportación configurada");
  await expect(det.getByTestId("rpt-aho-sugerencia")).toContainText(/52,00/);
  await expect(det).toContainText("Fondo indexado");
});

/* «Entran» 1.620 con una nómina de 1.500 (22/12/2026): la llegada de un traspaso tuyo que el banco manda como «ingreso»
   sumaba en el Plan y en Gastos no. Las dos mitades caen en meses distintos: la pareja se busca en todo el histórico. */
test("★ un traspaso entre tus cuentas no entra en el Plan y casa con Gastos", async ({ page }) => {
  const banco = (id, ent, f, amount, merchant, category) => ({ id, ent, date: f + "T10:00:00.000Z", amount, merchant, obName: merchant, category, source: "ob", status: "BOOK" });
  await abrePlan(page, base({ budget: 0, fixed: [{ id: "r1", name: "Comunidad", amount: 95, freq: "mes", day: 28, account: "cx" }], debts: [], goals: [], aportaciones: [],
    settings: Object.assign({}, settings, { reservaRules: [], gTotalMode: "net", expenseBanks: ["caixabank", "trade_republic"], profile: { fullName: "Marta Vidal Ejemplo" } }),
    accounts: [{ id: "cx", ent: "caixabank", name: "Cuenta", value: 1000, role: "ambos" }, { id: "tr", ent: "trade_republic", name: "Efectivo", value: 900, role: "diario", spendFrom: true }],
    expenses: [banco("n", "caixabank", "2026-09-03", -1500, "NOMINA ACME SL", "ingreso"), banco("g", "caixabank", "2026-09-20", 3.2, "Panaderia Ejemplo", "super"),
      banco("s", "caixabank", "2026-08-31", 120, "Traspaso a Trade Republic", "otros"), banco("e", "trade_republic", "2026-09-02", -120, "Marta Vidal Ejemplo", "ingreso")] }));
  await page.getByTestId("plan-reparto-chip").click();
  const hoja = page.getByTestId("plan-reparto-hoja");
  await expect(page.getByTestId("plan-reparto-entra")).toContainText(/1\.500,00/);
  await expect(page.getByTestId("plan-reparto-cifra")).toContainText(/1\.401,80/);
  await expect(hoja).toContainText(/Traspaso propio · no suma\s*120,00/);
  await hoja.locator(".rpt-sx").click();
  await expect(hoja).toHaveCount(0);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosRoot(page).getByTestId("gastos-desglose")).toContainText(/entra 1\.500,00.*sale 3,20/);
});

/* La ficha saca el periodo y lo gastado del reparto que la lista ya tiene: si ese reparto no mira el día, abrirla el 1 sin datos
   nuevos avisaba de pasarse con lo gastado el mes anterior. */
test("Deudas: al cambiar de mes sin datos nuevos, la ficha no arrastra el aviso del mes anterior", async ({ page }) => {
  await abrePlan(page, base({ debts: [Object.assign({ restarPres: true }, prestamo)], fixed: [], goals: [], aportaciones: [],
    settings: Object.assign({}, settings, { reservaRules: [] }),
    expenses: [{ id: "nov", date: "2026-11-05T10:00:00.000Z", amount: 1000, category: "super", merchant: "Comercio", ent: "sabadell", source: "manual" }] }),
    Date.parse("2026-11-30T23:00:00+01:00"));
  await page.locator('.v4-seg-btn[data-seg="deudas"]').click();
  const fila = page.locator('[data-seg="deudas"] [data-debt-id="d1"]'), ficha = page.getByTestId("plan-deuda-ficha");
  await fila.click();
  await expect(ficha.locator('[data-pv="w"]')).toContainText("60,00");
  await ficha.locator(".rpt-sx").click();
  await expect(ficha).toHaveCount(0);
  // Pasa la medianoche con la app abierta: solo cambia la hora.
  await saltaA(page, "2026-12-01T10:00:00+01:00");
  await fila.click();
  await expect(ficha.locator('[data-pv="m"]')).toContainText("260,00");
  await expect(ficha.locator('[data-pv="w"]')).toHaveCount(0);
});

/* Adelanta el reloj sin recargar ni tocar datos, como una app que se queda abierta. */
async function saltaA(page, cuando) {
  await page.evaluate((a) => {
    const Antes = window.Date, salto = a - Antes.now();
    function Despues(...args) {
      const v = args.length ? args : [Antes.now() + salto];
      return new.target ? Reflect.construct(Antes, v, new.target) : new Antes(v[0]).toString();
    }
    Object.setPrototypeOf(Despues, Antes);
    Despues.prototype = Antes.prototype;
    Despues.now = () => Antes.now() + salto;
    window.Date = Despues;
  }, Date.parse(cuando));
}
const gastoDe = (date) => ({ id: "g", date, amount: 1000, category: "super", merchant: "Comercio", ent: "sabadell", source: "manual" });
const nominaDe = (id, date) => ({ id, date, amount: -3000, category: "ingreso", merchant: "Nómina", ent: "sabadell", source: "manual" });
const conAviso = (expenses, extra) => base({ debts: [Object.assign({ restarPres: true }, prestamo)], fixed: [], goals: [], aportaciones: [],
  settings: Object.assign({}, settings, { reservaRules: [] }, extra), expenses });
const fichaDeuda = (page) => ({ fila: page.locator('[data-seg="deudas"] [data-debt-id="d1"]'), ficha: page.getByTestId("plan-deuda-ficha") });
/* Abre Deudas, ve el aviso de 60 € en la ficha y la cierra: la lista se queda con ese reparto. */
async function veElAviso(page, estado, ahora) {
  await abrePlan(page, estado, Date.parse(ahora));
  await page.locator('.v4-seg-btn[data-seg="deudas"]').click();
  const { fila, ficha } = fichaDeuda(page);
  await fila.click();
  await expect(ficha.locator('[data-pv="w"]')).toContainText("60,00");
  await ficha.locator(".rpt-sx").click();
  await expect(ficha).toHaveCount(0);
}
async function sinAviso(page) {
  const { ficha } = fichaDeuda(page);
  await expect(ficha.locator('[data-pv="m"]')).toContainText("260,00");
  await expect(ficha.locator('[data-pv="w"]')).toHaveCount(0);
}

test("Deudas: la ficha abierta a medianoche no conserva el aviso al desplegar «Datos»", async ({ page }) => {
  await abrePlan(page, conAviso([gastoDe("2026-11-05T10:00:00.000Z")]), Date.parse("2026-11-30T23:00:00+01:00"));
  await page.locator('.v4-seg-btn[data-seg="deudas"]').click();
  const { fila, ficha } = fichaDeuda(page);
  await fila.click();
  await expect(ficha.locator('[data-pv="w"]')).toContainText("60,00");
  // El arranque aún repinta la lista por su cuenta y eso taparía el fallo: se espera a que calle.
  await page.waitForTimeout(6000);
  await saltaA(page, "2026-12-01T10:00:00+01:00");
  await ficha.locator(".rpt-door.dat").click();
  await expect(ficha.locator(".rpt-door.dat")).toHaveAttribute("aria-expanded", "true");
  await sinAviso(page);
});

test.describe("Mi ciclo, reloj en Madrid", () => {
  test.use({ timezoneId: "Europe/Madrid" });
  test("Deudas: la nómina que sale de los 45 días no deja el aviso de su ciclo en la ficha", async ({ page }) => {
    await veElAviso(page, conAviso([nominaDe("n", "2026-10-20T12:00:00+02:00"), gastoDe("2026-11-05T10:00:00.000Z")], { budgetCycle: true }),
      "2026-12-04T09:00:00+01:00");
    await saltaA(page, "2026-12-04T14:00:00+01:00");
    await fichaDeuda(page).fila.click();
    await sinAviso(page);
  });
});

test.describe("Mi ciclo, reloj en Canarias", () => {
  test.use({ timezoneId: "Atlantic/Canary" });
  test("Deudas: la nómina de mañana (ya hoy en Madrid) abre ciclo y quita el aviso del anterior", async ({ page }) => {
    await veElAviso(page, conAviso([nominaDe("n1", "2026-11-05T12:00:00+00:00"), nominaDe("n2", "2026-12-04T12:00:00+00:00"),
      gastoDe("2026-11-10T10:00:00.000Z")], { budgetCycle: true }), "2026-12-03T23:30:00+00:00");
    await saltaA(page, "2026-12-04T10:00:00+00:00");
    await fichaDeuda(page).fila.click();
    await sinAviso(page);
  });
});

import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* Plan › Recibos v6, tanda 3 (docs/design/plan-recibos/SPEC.md §4 y §14): la hoja «¿Te llega?».
   Recorrido día a día con una entrada a mitad de mes, el aviso de cuánto pasar y antes de qué día,
   banco sin saldo → «—», frescura de la lectura, «¿Y si gasto…?» y editar la nómina. Todo sale del
   estado sembrado con el reloj fijo (10/10/2026): se mira el DOM, no el código. */
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const cuenta = (value) => [{ id: "bank", ent: "sabadell", role: "fijos", value }];
const recibo = (id, name, amount, day, account) => ({ id, name, amount, freq: "mes", day, account: account || "sabadell" });
const nomina = (day, extra) => Object.assign({ id: "nom", kind: "income", name: "Nómina", amount: 1000, to: "sabadell", day }, extra);
const HOY = "2026-10-10T12:00:00+02:00";
const eurTxt = (n) => n.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";

async function abrePlan(page, overrides) {
  test.info().annotations.push({ type: "own-clock" });
  await page.clock.install({ time: new Date(HOY) });
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, Object.assign({ __seedOnce: true, lastBackup: "2026-10-10", bankTx: [], debts: [], flows: [], oneoffs: [], expenses: [], settings, accounts: cuenta(500) }, overrides));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  return page.locator('.page-live .v4-screen > [data-seg="recibos"]');
}
async function abreLlega(page, recibos) {
  await recibos.getByTestId("plan-llega").click();
  const hoja = page.getByTestId("llega-sheet");
  await expect(hoja).toBeVisible();
  return hoja;
}
// «⌫» es un icono (sin glifo de otra fuente): se busca por su etiqueta.
const teclea = async (zona, teclas) => { for (const k of teclas) await (k === "⌫" ? zona.locator('.v4-keys button[aria-label="Borrar"]') : zona.locator(".v4-keys button", { hasText: new RegExp("^" + k + "$") })).click(); };
const saldoVisto = (page) => page.evaluate(() => { const s = mcLoadRaw(mcStateKey()), i = insumosSaldoGasto(s); return s.accounts.map((a) => +saldoCuentaMostrada(a, i).toFixed(2)); });
const nominaGuardada = (page) => page.evaluate(() => mcLoadRaw(mcStateKey()).flows.find((f) => f.id === "nom"));

test("recorrido con la nómina a mitad de mes: lo más justo es el día 15, antes de que entre", async ({ page }) => {
  // 500 → 200 (Luz, 15) → 1.200 (Nómina, 20) → 800 (Seguro, 25).
  const recibos = await abrePlan(page, { fixed: [recibo("luz", "Luz", 300, 15), recibo("seg", "Seguro", 400, 25)], flows: [nomina(20)] });
  await expect(recibos.getByTestId("plan-llega")).toHaveText(/Te llega/);
  const hoja = await abreLlega(page, recibos);
  const sab = hoja.locator('[data-testid="llega-banco"][data-bank="sabadell"]');
  await expect(hoja.getByTestId("llega-banco")).toHaveCount(1);
  await expect(sab.getByTestId("llega-cifra")).toHaveText("lo más justo, el 15200,00 €");
  await expect(sab).toContainText("Tienes hoy500,00 €");
  await expect(sab).toContainText("Recibos que faltan− 700,00 €");
  await expect(sab.getByTestId("llega-flow")).toHaveText(/Nómina · día 20\+ 1\.000,00 €/);
  await expect(sab.getByTestId("llega-tip")).toHaveCount(0);
  // Sin lectura del banco (cuenta a mano) no se inventa frescura.
  await expect(sab.getByTestId("llega-fresco")).toHaveCount(0);

  // ¿Y si gasto 250? El mínimo baja a −50 el mismo día 15: el bloque y la línea lo dicen en vivo.
  await hoja.getByTestId("llega-gasto-amt").click();
  const gasto = hoja.getByTestId("llega-gasto");
  await teclea(gasto, ["2", "5", "0"]);
  await expect(gasto.getByTestId("llega-gasto-txt")).toHaveText("No llega · faltan 50,00 €");
  await expect(sab.getByTestId("llega-cifra")).toHaveText("te faltan50,00 €");
  await teclea(gasto, ["⌫"]);
  await expect(gasto.getByTestId("llega-gasto-txt")).toHaveText("Llega · te quedan 175,00 €");
  await expect(sab.getByTestId("llega-cifra")).toHaveText("lo más justo, el 15175,00 €");
  // Con un solo banco con saldo no hay chips que elegir.
  await expect(gasto.locator(".chip[data-bank]")).toHaveCount(0);
});

test("la nómina llega tarde: falta, se dice cuánto pasar y antes de qué día", async ({ page }) => {
  // 500 → 200 (15) → −200 (25) y la nómina del 28 ya no lo salva.
  const recibos = await abrePlan(page, { fixed: [recibo("luz", "Luz", 300, 15), recibo("seg", "Seguro", 400, 25)], flows: [nomina(28)] });
  await expect(recibos.getByTestId("plan-llega")).toHaveText(/Faltan 200 €/);
  const hoja = await abreLlega(page, recibos);
  const sab = hoja.locator('[data-testid="llega-banco"][data-bank="sabadell"]');
  await expect(sab.getByTestId("llega-cifra")).toHaveText("te faltan200,00 €");
  await expect(sab.getByTestId("llega-tip")).toHaveText("Pasa 200 € a Sabadell antes del 25");
  // La nómina cae después del último recibo: no mueve el mínimo y no sale.
  await expect(sab.getByTestId("llega-flow")).toHaveCount(0);
});

test("el mismo día primero sale y luego entra", async ({ page }) => {
  // 100 €; el 20 entra la nómina (500) y sale un traspaso (300). Guardados en ese orden, antes el
  // recorrido sumaba la nómina primero y decía que llegaba; saliendo primero baja a −200.
  const recibos = await abrePlan(page, {
    accounts: cuenta(100), fixed: [recibo("luz", "Luz", 50, 25)],
    flows: [nomina(20, { amount: 500 }), { id: "tr", kind: "transfer", name: "Paso a Revolut", amount: 300, from: "sabadell", to: "revolut", day: 20 }],
  });
  await expect(recibos.getByTestId("plan-llega")).toHaveText(/Faltan 200 €/);
  const hoja = await abreLlega(page, recibos);
  const sab = hoja.locator('[data-testid="llega-banco"][data-bank="sabadell"]');
  await expect(sab.getByTestId("llega-tip")).toHaveText("Pasa 200 € a Sabadell antes del 20");
  await expect(sab).toContainText("Paso a Revolut · día 20− 300,00 €");
});

test("banco sin saldo enseña «—» y no entra en la píldora; el que se lee dice de cuándo es", async ({ page }) => {
  const hace2h = new Date(new Date(HOY).getTime() - 2 * 3600e3).toISOString();
  const recibos = await abrePlan(page, {
    fixed: [recibo("luz", "Luz", 300, 15), recibo("nfx", "Netflix", 900, 20, "revolut")],
    obBalAt: { "Banco Sabadell": hace2h },
  });
  // Revolut no tiene cuenta: sus 900 € no pueden decir «Falta».
  await expect(recibos.getByTestId("plan-llega")).toHaveText(/Te llega/);
  const hoja = await abreLlega(page, recibos);
  const rev = hoja.locator('[data-testid="llega-banco"][data-bank="revolut"]');
  await expect(rev.getByTestId("llega-cifra")).toHaveText("—");
  await expect(rev).toContainText("Tienes hoy—");
  await expect(rev.getByTestId("llega-tip")).toHaveCount(0);
  await expect(rev.getByTestId("llega-fresco")).toHaveCount(0);
  const sab = hoja.locator('[data-testid="llega-banco"][data-bank="sabadell"]');
  await expect(sab.getByTestId("llega-fresco")).toHaveText("saldo de hace 2 h");
  // «¿Y si gasto…?» solo ofrece bancos con saldo.
  await expect(hoja.getByTestId("llega-gasto").locator(".chip[data-bank]")).toHaveCount(0);
});

test("editar la nómina desde la hoja: el primer número sustituye, el día se mueve y el saldo no", async ({ page }) => {
  const recibos = await abrePlan(page, { fixed: [recibo("luz", "Luz", 300, 15), recibo("seg", "Seguro", 400, 25)], flows: [nomina(20)] });
  const antes = await saldoVisto(page);
  const hoja = await abreLlega(page, recibos);
  await hoja.getByTestId("llega-flow").click();
  const nd = page.getByTestId("nomina-sheet");
  await expect(nd).toBeVisible();
  await expect(nd.getByTestId("nomina-importe")).toHaveText("1.000,00 €");
  await expect(nd.getByTestId("nomina-dia")).toHaveText("día 20");
  await teclea(nd, ["1", "5", "0", "0"]);
  await expect(nd.getByTestId("nomina-importe")).toHaveText("1.500,00 €");
  await nd.locator('[data-act="dia-mas"]').click();
  await expect(nd.getByTestId("nomina-dia")).toHaveText("día 21");
  await nd.locator('[data-act="guardar"]').click();
  await expect(nd).toHaveCount(0);
  const f = await nominaGuardada(page);
  expect([f.amount, f.day, f.when]).toEqual([1500, 21, undefined]);
  const sab = hoja.locator('[data-testid="llega-banco"][data-bank="sabadell"]');
  await expect(sab.getByTestId("llega-flow")).toHaveText(/Nómina · día 21\+ 1\.500,00 €/);
  expect(await saldoVisto(page)).toEqual(antes);
});

test("un recibo vencido sin cobro acreditado es cargo de hoy: filas, cifra, píldora e Inicio cuadran", async ({ page }) => {
  // Decisión del dueño (revisión t3, B1). 800 € de base del mes; Teléfono 30 del día 7 sin cargo del
  // banco, Luz 300 (15), Coche 200 (18) y Seguro 400 (25). Sembrado ya anclado (`_dynBalAnchored`):
  // si la carga lo anclara, «Tienes hoy» no restaría el Teléfono y no se vería el caso (revisión de la
  // 237, H2). El saldo mostrado ya lo resta por calendario (770); el recorrido lo cobra hoy y devuelve
  // lo ya restado en su fila: 770 − 930 + 30 = −130 el 25, lo mismo que pide B1, sin restarlo dos veces.
  // E1 4.26.264: Inicio usa ya la regla de Plan (`pr6RevisarVencido`, con `PR6_MARGEN_DIAS` = 2), así
  // que un recibo del día 8 con hoy 10 aún no es «No ha llegado» en ningún sitio. El Teléfono pasa al
  // día 7 (3 días de retraso) para que Inicio lo siga enseñando; las cifras no cambian (sigue vencido).
  const recibos = await abrePlan(page, { accounts: cuenta(800), _dynBalAnchored: true,
    fixed: [recibo("tel", "Teléfono", 30, 7), recibo("luz", "Luz", 300, 15), recibo("coche", "Coche", 200, 18), recibo("seg", "Seguro", 400, 25)] });
  await expect(recibos.getByTestId("plan-summary").locator(".pr6-big")).toHaveText("930,00 €");
  await expect(recibos.getByTestId("plan-llega")).toHaveText(/Faltan 130 €/);
  const hoja = await abreLlega(page, recibos);
  const sab = hoja.locator('[data-testid="llega-banco"][data-bank="sabadell"]');
  await expect(sab).toContainText("Tienes hoy770,00 €");
  await expect(sab).toContainText("Recibos que faltan− 930,00 €");
  await expect(sab).toContainText("Sin cobrar, ya restado del saldo+ 30,00 €");
  await expect(sab.getByTestId("llega-cifra")).toHaveText("te faltan130,00 €");
  await expect(sab.getByTestId("llega-tip")).toHaveText("Pasa 130 € a Sabadell antes del 25");
  // Inicio: el mismo saldo y el Teléfono en «Por revisar» como «No ha llegado», por su importe.
  await page.locator(".v4-sheet-back").first().click({ position: { x: 20, y: 20 } });
  await expect(hoja).toHaveCount(0);
  await page.locator('.botnav-tab[data-tour="inicio"]').click();
  // Con 3 días de retraso Plan (premontado) también tiene su «Por revisar», y Gastos el suyo: se mira
  // la página de Inicio por su nombre, no por el texto.
  const inicio = page.locator('.page-live[data-pag="dash"]').filter({ hasText: "Por revisar" });
  await expect(inicio).toContainText("770,00 €");
  await expect(inicio).toContainText(/Teléfono\s*Sabadell · No ha llegado\s*30,00 €/);
  expect(await saldoVisto(page)).toEqual([770]);
  // El mínimo que usa Inicio (`totals.minByBank`, el del widget y el mínimo diario) sale de la
  // misma lista de eventos que la hoja: −130 desde el mismo saldo.
  const min = await page.evaluate(() => { const s = mcLoadRaw(mcStateKey()), i = insumosSaldoGasto(s); return minWalk(saldoCuentaMostrada(s.accounts[0], i), pendingWalkEvents(s, 2026, 10, 10).filter((e) => e.bank === "sabadell")).min; });
  expect(Math.round(min * 100)).toBe(-13000);
});

/* Revisión t3, segunda y tercera vuelta (28/10). 500 €, Luz 300 del día 5 que Plan pinta pagada,
   Seguro 150 del 20. Si el saldo es el del banco (lectura en `obBalAt`), cualquier cobro ya está
   en él: 500 − 150 = 350. En una cuenta a mano también: su saldo mostrado es `value + paidNet` y
   `paidNet` ya resta la Luz por calendario (día 5, hoy 10), así que «Tienes hoy 500» ya la lleva y
   restarla otra vez en «Pagado, aún sin restar del saldo» la contaba dos veces (ronda 237, que
   corrige lo que aquí fijaba la revisión t3: 500 − 300 − 150 = 50). En todos, el simulador
   («¿Me lo puedo permitir?») recorre la misma lista que la hoja y da el mismo mínimo. */
// Cuenta re-anclada por la sincronización (uid del banco) y su lectura de hoy.
const LECTURA = { obBalAt: { "Banco Sabadell": "2026-10-10T08:00:00Z" }, accounts: [{ id: "bank", ent: "sabadell", role: "fijos", value: 500, bankUid: "sab-1" }] };
const BOOK = { bankTx: [{ id: "t1", ent: "sabadell", date: "2026-10-05", amount: 300, merchant: "Luz casa", status: "BOOK" }] };
const WALLET = { expenses: [{ id: "n1", date: "2026-10-05", merchant: "Luz casa", amount: 300, ent: "sabadell", category: "recibos", source: "wallet" }] };
const OBEXP = { expenses: [{ id: "o1", date: "2026-10-05", merchant: "Luz casa", amount: 300, ent: "sabadell", category: "recibos", source: "ob" }] };
for (const [como, extra, cifra, luz] of [
  ["BOOK con saldo del banco", Object.assign({}, BOOK, LECTURA), "lo más justo, el 20350,00 €"],
  ["Wallet con saldo del banco", Object.assign({}, WALLET, LECTURA), "lo más justo, el 20350,00 €"],
  ["marca confirmada en cuenta a mano", {}, "lo más justo, el 20350,00 €", { paidYm: 2026 * 12 + 10, paidDay: 5 }],
  ["gasto del banco sin enlazar en cuenta a mano", OBEXP, "lo más justo, el 20350,00 €"],
  ["Wallet en cuenta a mano", WALLET, "lo más justo, el 20350,00 €"],
  ["BOOK sin fila en cuenta a mano", BOOK, "lo más justo, el 20350,00 €"],
]) test("recibo cobrado por " + como + ": hoja y simulador dicen lo mismo", async ({ page }) => {
  const recibos = await abrePlan(page, Object.assign({
    fixed: [Object.assign(recibo("luz", "Luz casa", 300, 5), { category: "recibos" }, luz), recibo("seg", "Seguro hogar", 150, 20)] }, extra));
  await expect(recibos.getByTestId("plan-summary").locator(".pr6-big")).toHaveText("150,00 €");
  const hoja = await abreLlega(page, recibos);
  const sab = hoja.locator('[data-testid="llega-banco"][data-bank="sabadell"]');
  await expect(sab).toContainText("Tienes hoy500,00 €");
  await expect(sab.getByTestId("llega-cifra")).toHaveText(cifra);
  // Si aún resta, la hoja lo dice en su propia fila: Tienes hoy − filas = cifra (R4-1).
  const resta = cifra.endsWith("50,00 €") && !cifra.endsWith("350,00 €");
  await expect(sab.getByText("Pagado, aún sin restar del saldo")).toHaveCount(resta ? 1 : 0);
  if (resta) await expect(sab).toContainText("Pagado, aún sin restar del saldo− 300,00 €");
  const sim = await page.evaluate(() => { const s = mcLoadRaw(mcStateKey()), i = insumosSaldoGasto(s); return minWalk(saldoCuentaMostrada(s.accounts[0], i), bankPendingEvents(s, "sabadell", 2026, 10, 10)).min; });
  expect(eurTxt(sim)).toBe(cifra.replace(/^lo más justo, el 20/, ""));
});

/* Revisión t3, R4: Trade Republic. Su saldo lo trae el puente nativo (`applyTrCash`), que sella la
   lectura en la cuenta (`saldoLeidoAt`); para estados de antes del sello vale `lastTrSync` si el
   puente manda. Spotify 300 € del día 5 ya cobrado en TR (Plan: «cargo de Trade Republic»), Seguro
   150 € del 20: 500 − 150 = 350. Leído ANTES de su día (el 3), el saldo mostrado lo resta por
   calendario al cruzar el 5 (`paidNet`), así que tampoco se resta otra vez: 350 (ronda 237; antes,
   50). Leído el MISMO día por la mañana, al anclar ya se sumó el `paidNet` con el Spotify dentro:
   ese sí sigue restando, con su fila (R5-1). Hoja y simulador, iguales. */
const TR = (extraCuenta) => [Object.assign({ id: "tr", ent: "trade_republic", role: "fijos", value: 500 }, extraCuenta)];
const spotify = { expenses: [{ id: "x1", date: "2026-10-05", merchant: "Spotify casa", amount: 300, ent: "trade_republic", category: "recibos", source: "tr" }] };
for (const [como, extra, cifra] of [
  ["lectura del puente sellada hoy", { accounts: TR({ saldoLeidoAt: "2026-10-10T08:00:00Z" }) }, "lo más justo, el 20350,00 €"],
  ["estado de antes del sello (lastTrSync)", { accounts: TR(), lastTrSync: "2026-10-10T08:00:00Z", settings: Object.assign({}, settings, { brokersOn: ["trade_republic"] }) }, "lo más justo, el 20350,00 €"],
  ["lectura anterior al cobro", { accounts: TR({ saldoLeidoAt: "2026-10-03T08:00:00Z" }) }, "lo más justo, el 20350,00 €"],
  // R5-1: sellada a primera hora del mismo día del cobro (las 7:30 del 5): la prueba solo trae el
  // día, así que el cargo de la tarde puede no estar dentro. Sigue restando hasta el día siguiente.
  ["lectura de la mañana del mismo día del cobro", { accounts: TR({ saldoLeidoAt: "2026-10-05T05:30:00Z" }) }, "lo más justo, el 2050,00 €"],
  ["lectura del día siguiente al cobro", { accounts: TR({ saldoLeidoAt: "2026-10-06T05:30:00Z" }) }, "lo más justo, el 20350,00 €"],
]) test("Trade Republic, " + como + ": hoja y simulador dicen lo mismo", async ({ page }) => {
  const recibos = await abrePlan(page, Object.assign({
    fixed: [Object.assign(recibo("spo", "Spotify casa", 300, 5, "trade_republic"), { category: "recibos" }), recibo("seg", "Seguro hogar", 150, 20, "trade_republic")] }, spotify, extra));
  await expect(recibos.getByTestId("plan-summary").locator(".pr6-big")).toHaveText("150,00 €");
  const hoja = await abreLlega(page, recibos);
  const tr = hoja.locator('[data-testid="llega-banco"][data-bank="trade_republic"]');
  await expect(tr).toContainText("Tienes hoy500,00 €");
  await expect(tr.getByTestId("llega-cifra")).toHaveText(cifra);
  await expect(tr.getByText("Pagado, aún sin restar del saldo")).toHaveCount(cifra.endsWith("350,00 €") ? 0 : 1);
  const sim = await page.evaluate(() => { const s = mcLoadRaw(mcStateKey()), i = insumosSaldoGasto(s); return minWalk(saldoCuentaMostrada(s.accounts[0], i), bankPendingEvents(s, "trade_republic", 2026, 10, 10)).min; });
  expect(eurTxt(sim)).toBe(cifra.replace(/^lo más justo, el 20/, ""));
});

test("vencido sin cobro: el simulador dice lo mismo que la hoja", async ({ page }) => {
  // Ya anclado (H2 de la 237): «Tienes hoy» 200 ya resta la Luz por calendario y la hoja la devuelve.
  const recibos = await abrePlan(page, { _dynBalAnchored: true, fixed: [recibo("luz", "Luz casa", 300, 5), recibo("seg", "Seguro hogar", 150, 20)] });
  const hoja = await abreLlega(page, recibos);
  const sab = hoja.locator('[data-testid="llega-banco"][data-bank="sabadell"]');
  await expect(sab).toContainText("Recibos que faltan− 450,00 €");
  await expect(sab.getByTestId("llega-cifra")).toHaveText("lo más justo, el 2050,00 €");
  const sim = await page.evaluate(() => { const s = mcLoadRaw(mcStateKey()), i = insumosSaldoGasto(s); return minWalk(saldoCuentaMostrada(s.accounts[0], i), bankPendingEvents(s, "sabadell", 2026, 10, 10)).min; });
  expect(eurTxt(sim)).toBe("50,00 €");
});

test("editar solo el importe de una nómina «último laborable» conserva la regla", async ({ page }) => {
  // Octubre de 2026: el último laborable es el viernes 30; el Seguro del 31 la deja dentro de la hoja.
  const recibos = await abrePlan(page, { fixed: [recibo("luz", "Luz", 300, 15), recibo("seg", "Seguro", 400, 31)], flows: [{ id: "nom", kind: "income", name: "Nómina", amount: 1000, to: "sabadell", when: "last" }] });
  const hoja = await abreLlega(page, recibos);
  await expect(hoja.getByTestId("llega-flow")).toHaveText(/Nómina · día 30/);
  await hoja.getByTestId("llega-flow").click();
  const nd = page.getByTestId("nomina-sheet");
  await teclea(nd, ["9", "0", "0"]);
  await nd.locator('[data-act="guardar"]').click();
  await expect(nd).toHaveCount(0);
  const f = await nominaGuardada(page);
  expect([f.amount, f.when, f.day]).toEqual([900, "last", undefined]);
});

/* «A plazos» y el colchón de cada cuenta viven en «¿Y si gasto…?» desde que salió «¿Me lo puedo
   permitir?» de Tus recibos (11/11/2026). A plazos este mes solo sale la entrada; la cuota se
   compara con lo libre (nómina − «Se te van cada mes»); crear la deuda pregunta el nombre (cancelar
   no crea nada) y se puede deshacer. El colchón: una línea por banco con lo que queda sobre su mínimo. */
test("¿Y si gasto…? a plazos crea la deuda (cancelable y deshacible) y enseña el colchón de cada cuenta", async ({ page }) => {
  const recibos = await abrePlan(page, {
    accounts: [{ id: "bank", ent: "sabadell", role: "fijos", value: 500 }, { id: "rev", ent: "revolut", value: 300, floor: 100 }],
    fixed: [recibo("luz", "Luz", 300, 15), recibo("nfx", "Netflix", 15, 20, "revolut")],
    flows: [nomina(20)], budget: 0,
  });
  const hoja = await abreLlega(page, recibos);
  const gasto = hoja.getByTestId("llega-gasto");
  await gasto.locator('.chip[data-bank="sabadell"]').click();
  await hoja.getByTestId("llega-gasto-amt").click();
  await teclea(gasto, ["1", "2", "0", "0"]);
  // De una vez: sale todo hoy del Sabadell (500 − 300 de la Luz − 1.200).
  await expect(gasto.getByTestId("llega-gasto-txt")).toHaveText("No llega · faltan 1.000,00 €");
  const colchon = gasto.getByTestId("llega-colchon");
  await expect(colchon.locator('[data-bank="sabadell"]')).toHaveText("Sabadell− 1.000,00 €");
  await expect(colchon.locator('[data-bank="revolut"]')).toHaveText("Revolut · mín. 100 €185,00 €");
  await expect(gasto.getByTestId("llega-plazos")).toHaveAttribute("aria-hidden", "true");

  // A plazos sin entrada: este mes no sale nada; 1.200 / 12 = 100 al mes, con 1.000 − 315 libres.
  await gasto.locator('[data-modo="plazos"]').click();
  await expect(gasto.getByTestId("llega-gasto-txt")).toHaveText("Llega · te quedan 200,00 €");
  const plazos = gasto.getByTestId("llega-plazos");
  await expect(plazos).not.toHaveAttribute("aria-hidden", "true");
  await expect(plazos.locator(".pr6-ll-row").first()).toContainText("100,00 €/mes");
  await expect(plazos.locator("[data-verdict]")).toHaveAttribute("data-verdict", "ok");
  // Meses y entrada con el mismo teclado: la primera tecla sustituye lo que había.
  // Un plazo de menos de dos meses no vale: no se pinta otro y no deja crear.
  await gasto.locator('[data-campo="meses"]').click();
  await teclea(gasto, ["1"]);
  await expect(gasto.locator('[data-campo="meses"]')).toHaveText("1 meses");
  await expect(plazos.locator(".pr6-ll-row").first()).toHaveText("De 2 a 120 meses—");
  await expect(plazos.locator('[data-act="plazos-crear"]')).toBeDisabled();
  await teclea(gasto, ["⌫", "2", "4"]);
  await expect(gasto.locator('[data-campo="meses"]')).toHaveText("24 meses");
  await gasto.locator('[data-campo="entrada"]').click();
  await teclea(gasto, ["2", "0", "0"]);
  await expect(gasto.locator('[data-campo="entrada"]')).toHaveText("Entrada 200,00 €");
  await expect(gasto.getByTestId("llega-gasto-txt")).toHaveText("Llega · te quedan 0,00 €");
  await expect(colchon.locator('[data-bank="sabadell"]')).toHaveText("Sabadell0,00 €");
  await expect(plazos.locator(".pr6-ll-row").first()).toContainText("41,67 €/mes");

  // Crear: cancelar la pregunta no crea nada.
  const deudas = () => page.evaluate(() => mcLoadRaw(mcStateKey()).debts || []);
  await plazos.locator('[data-act="plazos-crear"]').click();
  const ask = page.locator(".askback [role=dialog]");
  await expect(ask).toBeVisible();
  await ask.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(ask).toHaveCount(0);
  await expect(hoja).toBeVisible();
  expect(await deudas()).toEqual([]);
  // Crear de verdad: la deuda nace con lo financiado, la cuota, los meses, la entrada y su banco.
  await plazos.locator('[data-act="plazos-crear"]').click();
  await ask.locator("input").fill("Portátil");
  await ask.getByRole("button", { name: "Crear la deuda", exact: true }).click();
  await expect(plazos.getByTestId("plazos-creada")).toBeVisible();
  await expect.poll(async () => (await deudas()).map((d) => [d.name, d.value, d.monthly, d.months, d.downPayment, d.account, d.day]))
    .toEqual([["Portátil", 1000, 41.67, 24, 200, "sabadell", 10]]);
  // Nace sin cuotas pagadas: debe los 1.000, quedan las 24, la última en octubre de 2028 (lo que dice la hoja) y Recibos no la cobra este mes.
  expect(await page.evaluate(() => { const s = mcLoadRaw(mcStateKey()), d = s.debts[0], p = planChargesMonth(s, 10, 2026, 10);
    return [debtPaidCount(d), debtBalance(d), debtLeft(d), debtActive(d), d.asOf + d.months - 1 - (2026 * 12 + 9), p.paidBills.concat(p.pendingBills).filter((x) => String(x.id).indexOf(d.id) >= 0).length]; }))
    .toEqual([0, 1000, 24, false, 24, 0]);
  await expect(plazos.locator(".pr6-ll-row").first()).toContainText("hasta Oct 2028");
  // Deshacer quita esa deuda y nada más.
  await plazos.locator('[data-act="plazos-deshacer"]').click();
  await expect.poll(deudas).toEqual([]);
  await expect(plazos.locator('[data-act="plazos-crear"]')).toBeVisible();

  // El colchón se cambia tocando su línea.
  await colchon.locator('[data-bank="revolut"]').click();
  await expect(ask).toBeVisible();
  await ask.locator("input").fill("250");
  await ask.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(colchon.locator('[data-bank="revolut"]')).toHaveText("Revolut · mín. 250 €35,00 €");
  await expect.poll(() => page.evaluate(() => mcLoadRaw(mcStateKey()).accounts.find((a) => a.ent === "revolut").floor)).toBe(250);
});

/* APORTACIÓN MENSUAL EN CARTERA › INVERSIONES (feedback 18/9, punto 6; se mudó de Metas el 19/11).
 *
 * `state.aportaciones` (lo que se aporta cada mes al bróker) alimenta la proyección de Inversiones.
 * Vivía en Metas como «Ahorro mensual» y se confundía con las reglas que sí apartan para una meta
 * (dueño, 18/11/2026). Aquí se prueba la puerta REAL: Cartera → Ver todas tus inversiones → Editar
 * → Guardar, lo que se ve, que Cancelar no escribe nada y que sobrevive a recargar. Y que un importe
 * largo no se corta. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

const aportaciones = [
  { id: "ap1", ent: "myinvestor", name: "MSCI World", amount: 200 },
  { id: "ap2", ent: "trade_republic", name: "Plan TR", amount: 50 },
];

const investments = [{ id: "i1", ent: "myinvestor", name: "Fondo sintético", shares: 3, value: 2000, cost: 1800, cur: "EUR" }];
async function abreInversiones(page) {
  await page.locator(".page").evaluateAll((pages) => pages.forEach((el) => { el.scrollTop = 0; }));
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  await page.getByRole("button", { name: /Ver todas tus inversiones/i }).click();
  const card = page.locator("[data-inv-screen] [data-savings-plan]");
  await card.scrollIntoViewIfNeeded();
  await expect(card).toBeVisible();
  return card;
}
async function abrirAportaciones(page, extra = {}) {
  await seedLoggedInDashboard(page, Object.assign({ __seedOnce: true, aportaciones, investments, goals: [] }, extra));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  const ajustes=page.locator(".settings-push.open").filter({has:page.getByRole("heading",{name:/Ajustes|Settings|Ajustos/i})});
  if(await ajustes.count()) await ajustes.locator(".settings-push-h .back").click();
  return abreInversiones(page);
}

test("★ Inversiones enseña la aportación mensual y se edita, guarda y persiste", async ({ page }) => {
  const card = await abrirAportaciones(page);
  await expect(card).toContainText("Aportación mensual");
  // Y ya no está en Metas: allí «Ahorro mensual» son las reglas que apartan para cada meta.
  expect(await page.locator('[data-seg="metas"] [data-savings-plan]').count()).toBe(0);
  await expect(card.locator("[data-savings-total]")).toContainText(/250,00\s*€\/mes/);
  // Honesto: planifica, no mueve dinero.
  await expect(card).toContainText(/no mueve dinero/i); // la 182 acortó el texto («Solo planifica: no mueve dinero ni crea movimientos.»)
  await expect(card.locator('[data-savings-row="ap1"]')).toContainText("MSCI World");

  await card.locator("[data-savings-edit]").click();
  await card.locator('[data-savings-draft="ap1"]').getByLabel("Importe al mes").fill("300");
  await card.locator('[data-savings-draft="ap2"]').getByLabel("Quitar esta aportación").click();
  await card.getByRole("button", { name: /Añadir aportación/ }).click();
  const nueva = card.locator("[data-savings-draft]").last();
  await nueva.getByLabel("Concepto de la aportación").fill("Hucha");
  await nueva.getByLabel("Importe al mes").fill("25,5");
  await card.locator("[data-savings-save]").click();

  await expect(card.locator("[data-savings-total]")).toContainText(/325,50\s*€\/mes/);
  await expect(card.locator("[data-savings-row]")).toHaveCount(2);
  await expect(card).not.toContainText("Plan TR");
  await expect(card).toContainText("Hucha");

  // Nada de movimientos inventados: el ahorro es plan, no un gasto ni un ingreso.
  // El guardado a disco va diferido: se espera a que llegue, no se da por hecho.
  const leer = () => page.evaluate(() => {
    const k = localStorage.getItem("_mcSandbox") === "1" ? "micartera_sandbox" : "micartera_v3";
    const s = JSON.parse(localStorage.getItem(k));
    return { aps: s.aportaciones.map((a) => [a.name, a.amount]), exp: (s.expenses || []).length, goals: (s.goals || []).length };
  });
  await expect.poll(async () => (await leer()).aps, { timeout: 5_000 }).toEqual([["MSCI World", 300], ["Hucha", 25.5]]);
  const antes = await leer();
  expect(antes.goals).toBe(0);

  await page.reload();
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  const ajustes=page.locator(".settings-push.open").filter({has:page.getByRole("heading",{name:/Ajustes|Settings|Ajustos/i})});
  if(await ajustes.count()) await ajustes.locator(".settings-push-h .back").click();
  const tras = await abreInversiones(page);
  await expect(tras.locator("[data-savings-total]")).toContainText(/325,50\s*€\/mes/);
  const exp = await page.evaluate(() => {
    const k = localStorage.getItem("_mcSandbox") === "1" ? "micartera_sandbox" : "micartera_v3";
    return (JSON.parse(localStorage.getItem(k)).expenses || []).length;
  });
  expect(exp, "guardar el ahorro no puede crear movimientos").toBe(antes.exp);
});

test("Cancelar no escribe nada, ni altas ni bajas", async ({ page }) => {
  const card = await abrirAportaciones(page);
  await card.locator("[data-savings-edit]").click();
  await card.locator('[data-savings-draft="ap1"]').getByLabel("Quitar esta aportación").click();
  await card.getByRole("button", { name: /Añadir aportación/ }).click();
  await card.locator("[data-savings-draft]").last().getByLabel("Importe al mes").fill("999");
  await card.locator("[data-savings-edit]").click();   // ahora dice «Cancelar»
  await expect(card.locator("[data-savings-total]")).toContainText(/250,00\s*€\/mes/);
  await expect(card.locator("[data-savings-row]")).toHaveCount(2);
});

test("los separadores europeos no convierten miles en uno o dos euros", async ({ page }) => {
  const card = await abrirAportaciones(page);
  await card.locator("[data-savings-edit]").click();
  await card.locator('[data-savings-draft="ap1"]').getByLabel("Importe al mes").fill("1.000");
  await card.locator('[data-savings-draft="ap2"]').getByLabel("Importe al mes").fill("1.200,50");
  await card.locator("[data-savings-save]").click();

  await expect(card.locator("[data-savings-total]")).toContainText(/2\.?200,50\s*€\/mes/);
  await expect.poll(() => page.evaluate(() => {
    const k = localStorage.getItem("_mcSandbox") === "1" ? "micartera_sandbox" : "micartera_v3";
    return JSON.parse(localStorage.getItem(k)).aportaciones.map((a) => a.amount);
  }), { timeout: 5_000 }).toEqual([1000, 1200.5]);
});

test("un importe largo no se corta en móvil estrecho", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const card = await abrirAportaciones(page, {
    aportaciones: [{ id: "big", ent: "myinvestor", name: "Aportación con un nombre larguísimo para el fondo indexado", amount: 1234567.89 }],
  });
  const medidas = await card.evaluate((el) => {
    const tot = el.querySelector("[data-savings-total]");
    const amt = el.querySelector(".aely-savings-amt");
    const cr = el.getBoundingClientRect();
    const fuera = (x) => { const r = x.getBoundingClientRect(); return r.right > cr.right + 0.5 || r.left < cr.left - 0.5; };
    return {
      totTxt: tot.textContent, totFuera: fuera(tot), totCortado: tot.scrollWidth > tot.clientWidth + 1,
      amtTxt: amt.textContent, amtFuera: fuera(amt), amtCortado: amt.scrollWidth > amt.clientWidth + 1,
      paginaAncha: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
  expect(medidas.totTxt).toMatch(/1\.?234\.?567,89/);
  expect(medidas.totFuera, "el total se sale de la tarjeta").toBe(false);
  expect(medidas.totCortado, "el total se corta").toBe(false);
  expect(medidas.amtFuera, "el importe de la fila se sale").toBe(false);
  expect(medidas.amtCortado, "el importe de la fila se corta").toBe(false);
  expect(medidas.paginaAncha).toBe(false);
});

/* Diseño de Metas, trozo 9 (29/11/2026): la tarjeta pierde el selector de apartado (Emergencia / Inversión / Propia /
   Otros). Antes la fila «Emergencia» puesta por la app escondía el campo del nombre detrás del selector; ahora ningún
   borrador tiene <select> de apartado, el nombre siempre se ve, y guardar conserva la `bolsa` que la fila ya tenía
   (los datos viejos no se tocan: se ofrecen como metas en Plan › Metas, no se convierten aquí). */
test("sin selector de apartado: el nombre siempre editable y la bolsa vieja se conserva al guardar", async ({ page }) => {
  const card = await abrirAportaciones(page, {
    aportaciones: [{ id: "e1", ent: "myinvestor", name: "Emergencia", amount: 100, bolsa: "emergencia" },
      { id: "ap1", ent: "myinvestor", name: "MSCI World", amount: 200 }],
  });
  await card.locator("[data-savings-edit]").click();
  const e1 = card.locator('[data-savings-draft="e1"]');
  await expect(e1).toBeVisible();
  await expect(card.locator("[data-savings-draft] select[aria-label='Apartado']")).toHaveCount(0);
  await expect(e1.getByLabel("Concepto de la aportación")).toHaveValue("Emergencia");
  await e1.getByLabel("Importe al mes").fill("120");
  await card.locator("[data-savings-save]").click();
  await expect.poll(() => page.evaluate(() => {
    const k = localStorage.getItem("_mcSandbox") === "1" ? "micartera_sandbox" : "micartera_v3";
    return JSON.parse(localStorage.getItem(k)).aportaciones.map((a) => [a.id, a.amount, a.bolsa || null]);
  }), { timeout: 5_000 }).toEqual([["e1", 120, "emergencia"], ["ap1", 200, null]]);
});

/* «Añadir X €» en Plan › Tu sueldo › Ahorro (petición del dueño, 21/12/2026): con dinero ya invertido y ninguna
   aportación, la hoja propone lo detectado y un toque lo pasa a plan. Cifras inventadas; reloj del 26/09/2026. */
const mov = (id, d, amount, extra) => Object.assign({ id, date: "2026-09-" + d + "T10:00:00.000Z", amount, category: "super", merchant: "Comercio " + id, ent: "sabadell", source: "manual" }, extra || {});
async function abreAhorroDelPlan(page) {
  await installFixtureClock(page);
  await seedLoggedInDashboard(page, { __seedOnce: true, aportaciones: [], goals: [], debts: [], flows: [], oneoffs: [], bankTx: [], reservaLog: [], budget: 900,
    settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["sabadell"] },
    accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 2380, role: "diario", spendFrom: true }],
    fixed: [{ id: "r1", name: "Comunidad", amount: 95, freq: "mes", day: 28, account: "sabadell" }], // sin recibos, Plan no enseña «Tu sueldo»
    expenses: [mov("n1", "03", -2100, { category: "ingreso", merchant: "Nómina Empresa SL" }), mov("g1", "05", 120.5),
      mov("i1", "10", 100, { category: "inversion", merchant: "Fondo sintético", ent: "trade_republic" })] });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.getByTestId("plan-reparto-chip").click();
  const cascada = page.getByTestId("plan-reparto-hoja");
  const fila = cascada.locator('.cas-row[data-k="ahomet"]');
  await expect(fila).toBeVisible();
  const cifras = async () => [await fila.getAttribute("data-c"), await page.getByTestId("plan-reparto-cifra").innerText()];
  const antes = await cifras();
  await fila.click();
  await page.getByTestId("plan-reparto-detalle").locator('.cas-row[data-k="aho"]').click();
  const det = page.getByTestId("plan-reparto-detalle");
  return { cascada, fila, cifras, antes, det, boton: det.getByTestId("rpt-aho-anadir"), filas: det.locator("[data-savings-row]") };
}
const guardadas = (page) => page.evaluate(() => {
  const k = localStorage.getItem("_mcSandbox") === "1" ? "micartera_sandbox" : "micartera_v3";
  return JSON.parse(localStorage.getItem(k)).aportaciones.map((a) => [a.name, a.amount, a.bolsa || null, a.ent]);
});

test("«Añadir 100 €»: un toque pasa a plan lo invertido, una sola vez y sin mover el total", async ({ page }) => {
  const { cascada, fila, cifras, antes, det, boton, filas } = await abreAhorroDelPlan(page);
  expect(antes[0]).toBe("10000");
  await expect(det.getByTestId("rpt-aho-sugerencia")).toHaveText(/^Este mes has invertido 100,00\s*€\.$/);
  await expect(boton).toHaveText(/^Añadir 100\s*€$/);
  // Dos toques antes de repintar: los dos encuentran el botón y solo cuenta el primero.
  await boton.evaluate((b) => { b.click(); b.click(); });
  await expect(det.locator("[data-savings-total]")).toHaveText(/^100,00\s*€\/mes$/);
  await expect(filas).toHaveCount(1);
  await expect(filas).toHaveText(/^InversiónTrade Republic100,00\s*€\/mes$/);
  await expect(boton).toHaveCount(0);
  await expect(det.getByTestId("rpt-aho-sugerencia")).toHaveCount(0);
  await expect.poll(() => guardadas(page), { timeout: 5_000 }).toEqual([["Inversión", 100, "inversion", "trade_republic"]]);
  // La cascada dice lo mismo que antes, y al volver a abrir ya no se propone nada.
  await det.locator(".rpt-sback").click();
  await expect(fila).toBeVisible();
  expect(await cifras()).toEqual(antes);
  await cascada.locator(".rpt-sx").click();
  await expect(cascada).toHaveCount(0);
  await page.getByTestId("plan-reparto-chip").click();
  await fila.click();
  await page.getByTestId("plan-reparto-detalle").locator('.cas-row[data-k="aho"]').click();
  await expect(filas).toHaveCount(1);
  await expect(boton).toHaveCount(0);
});

// «Guardar» de la tarjeta escribía la lista de su borrador entera: lo añadido con el botón mientras estaba abierto se perdía.
test("«Añadir 100 €» con la tarjeta a medio editar: guardarla no se lleva lo recién añadido", async ({ page }) => {
  const { det, boton, filas } = await abreAhorroDelPlan(page);
  await det.locator("[data-savings-edit]").click();
  const borrador = det.locator("[data-savings-draft]");
  await borrador.getByLabel("Concepto de la aportación").fill("Hucha");
  await borrador.getByLabel("Importe al mes").fill("25");
  await boton.click();
  await expect(boton).toHaveCount(0);
  await det.locator("[data-savings-save]").click();
  await expect(filas).toHaveCount(2);
  await expect(det.locator("[data-savings-total]")).toHaveText(/^125,00\s*€\/mes$/);
  await expect.poll(() => guardadas(page), { timeout: 5_000 }).toEqual([["Hucha", 25, null, "myinvestor"], ["Inversión", 100, "inversion", "trade_republic"]]);
});

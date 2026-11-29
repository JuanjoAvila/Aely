import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* AHORRO POR BOLSAS a 375 px. Reloj 26/09/2026; cifras inventadas.
   PORTADO al diseño de Metas (29/11/2026, docs en coord-notas/diseno-metas.md §8.11). Antes: la hoja de Presupuesto de
   Inicio desplegaba el ahorro en bolsas (budget-ahorro-toggle, budget-bolsas, budget-bolsa-add) y la cascada lo partía
   en líneas .cas-bolsa. Ahora el ahorro es un solo número (`state.ahorroMes`) con un campo en la hoja; las bolsas se
   reparten en Metas. Lo que estas pruebas siguen guardando: el ahorro de antes (la suma de las aportaciones) no se
   pierde ni se cambia sin avisar, la cascada enseña la misma cifra al céntimo, el teclado no tapa ni el campo ni
   Guardar, y los importes con decimales no se cortan con letra grande (también en el plan por bróker de Cartera). */
test.use({ viewport: { width: 375, height: 760 } });
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const estado = { __seedOnce: true, bankTx: [], flows: [], oneoffs: [], settings, budget: 1200, fixed: [{ id: "r1", name: "Comunidad", amount: 95, freq: "mes", day: 28, account: "sabadell" }], debts: [], goals: [], reservaLog: [],
  accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 2380, role: "diario", spendFrom: true }],
  expenses: [{ id: "n1", date: "2026-09-03T10:00:00.000Z", amount: -3000, category: "ingreso", merchant: "Nómina Empresa SL", ent: "sabadell", source: "manual" }],
  aportaciones: [{ id: "a1", name: "Fondo indexado", amount: 200, ent: "myinvestor" }] };
const foto = async (page, nombre) => { if (process.env.CAPTURAS) { await page.waitForTimeout(700); await page.screenshot({ path: process.env.CAPTURAS + "/" + nombre + ".png" }); } };
const aps = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem("micartera_v3") || "{}").aportaciones || []).map((a) => [a.bolsa || "otros", a.amount]));
const ahorroMes = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3") || "{}").ahorroMes);
async function abre(page, extra) {
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, Object.assign({}, estado, extra || {}));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}
async function abreAhorroDelPlan(page) {
  await page.locator(".page-live").evaluateAll((l) => l.forEach((e) => { e.scrollTop = 0; }));
  await expect(page.locator(".botnav")).not.toHaveClass(/botnav-hidden/);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.getByTestId("plan-reparto-chip").click();
  return page.getByTestId("plan-reparto-hoja");
}

// Antes: «repartir el ahorro en bolsas desde Inicio» (4 bolsas, 230,50 y 4 líneas .cas-bolsa). Ahora el mismo 230,50 se
// fija en el campo único y la cascada lo dice entero; las aportaciones de Cartera no se tocan.
test("fijar el ahorro desde Inicio y verlo en la cascada", async ({ page }) => {
  await abre(page);
  await page.locator(".v4-budget").first().click();
  const bs = page.locator(".v4-budget-sheet");
  const campo = bs.getByTestId("budget-ahorro-campo");
  await expect(campo).toHaveValue("200");
  await expect(bs.getByTestId("budget-bolsas")).toHaveCount(0);
  await expect(bs.getByTestId("budget-ahorro-toggle")).toHaveCount(0);
  await campo.fill("230,50");
  await foto(page, "bolsas-inicio");
  await bs.locator(".v4-cta").click();
  await expect(bs).toHaveCount(0);
  await expect.poll(() => ahorroMes(page)).toBe(230.5);
  expect(await aps(page)).toEqual([["otros", 200]]);

  const hoja = await abreAhorroDelPlan(page);
  const fila = hoja.locator('.cas-row[data-k="aho"]');
  await expect(fila).toHaveAttribute("data-c", "23050");
  await expect(hoja.locator(".cas-bolsa")).toHaveCount(0);
  await foto(page, "bolsas-cascada");
  await fila.click();
  const det = page.getByTestId("plan-reparto-detalle");
  await expect(det.locator(".rpt-kv").first()).toContainText("Ahorro al mes");
  await expect(det.locator(".rpt-kv").first()).toContainText("230,50");
  await expect(det.locator("[data-savings-row]")).toHaveCount(1);
  await det.locator("[data-savings-edit]").click();
  await foto(page, "bolsas-cartera-editar");
});

/* Muchas aportaciones (antes «muchas bolsas»): la hoja sigue con un campo que suma todo, el teclado no tapa nada y
   guardar sin tocar el ahorro no pierde ninguna aportación. Lo de «bolsa nueva sin importe» (alerta «Falta el
   importe») ya no existe: las bolsas se crean en Metas. */
const muchas = [["e1", "Emergencia", 150, "emergencia"], ["i1", "Inversión", 1250.75, "inversion"], ["p1", "Vacaciones", 80, "propia"], ["p2", "Coche nuevo", 120, "propia"],
  ["p3", "Regalos de Navidad y cumpleaños", 40, "propia"], ["p4", "Obra de casa", 0, "propia"], ["o1", "Fondo indexado", 20, ""], ["o2", "Plan", 30, ""]]
  .map(([id, name, amount, bolsa]) => Object.assign({ id, name, amount, ent: bolsa === "inversion" || !bolsa ? "myinvestor" : "" }, bolsa ? { bolsa } : {}));
const dentro = async (loc, alto) => { const r = await loc.boundingBox(); expect(r.y).toBeGreaterThanOrEqual(0); expect(r.y + r.height).toBeLessThanOrEqual(alto + 1); };

test("muchas aportaciones, un campo y teclado", async ({ page }) => {
  await abre(page, { aportaciones: muchas });
  // Sin media transición en la captura: se espera a que acaben las animaciones de entrada.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect.getComputedTiming().iterations === Infinity));
  await foto(page, "bolsas-inicio-exterior");
  await expect.poll(() => ahorroMes(page)).toBe(1690.75);
  await page.locator(".v4-budget").first().click();
  const bs = page.locator(".v4-budget-sheet");
  // Antes el toque al desplegable daba tiempo a que la hoja subiera; ahora se espera a que acabe de subir.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect.getComputedTiming().iterations === Infinity));
  await foto(page, "bolsas-hoja-muchas");
  await dentro(bs.locator(".v4-cta"), 760);
  // Sin foco, con punto de millar; con foco, sin él; al salir, vuelve.
  const campo = bs.getByTestId("budget-ahorro-campo");
  await expect(bs.locator(".v4-bud-aho input")).toHaveCount(1);
  await expect(campo).toHaveValue("1.690,75");
  await campo.focus();
  await expect(campo).toHaveValue("1690,75");
  await campo.blur();
  await expect(campo).toHaveValue("1.690,75");
  // Teclado que encoge la ventana.
  await campo.focus();
  await page.setViewportSize({ width: 375, height: 430 });
  await campo.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await dentro(bs.locator(".v4-cta"), 430);
  await dentro(campo, 430);
  await foto(page, "bolsas-teclado-encoge");
  await page.setViewportSize({ width: 375, height: 760 });
  // Teclado superpuesto: solo encoge el visualViewport.
  await page.evaluate(() => { Object.defineProperty(window.visualViewport, "height", { configurable: true, get: () => 430 }); window.visualViewport.dispatchEvent(new Event("resize")); });
  await page.waitForTimeout(600);
  await dentro(bs.locator(".v4-cta"), 430);
  await dentro(campo, 430);
  await foto(page, "bolsas-teclado-encima");
  await page.evaluate(() => { delete window.visualViewport.height; window.visualViewport.dispatchEvent(new Event("resize")); });
  await campo.blur();
  await bs.locator(".v4-cta").click();
  await expect(bs).toHaveCount(0);
  expect(await ahorroMes(page)).toBe(1690.75);
  expect(await page.evaluate(() => (JSON.parse(localStorage.getItem("micartera_v3") || "{}").aportaciones || []).map((a) => a.name))).toEqual(
    ["Emergencia", "Inversión", "Vacaciones", "Coche nuevo", "Regalos de Navidad y cumpleaños", "Obra de casa", "Fondo indexado", "Plan"]);

  // Al abrir la hoja la página bajó y la barra se esconde (como al deslizar): se sube para volver a verla.
  const hoja = await abreAhorroDelPlan(page);
  await expect(hoja.locator('.cas-row[data-k="aho"]')).toHaveAttribute("data-c", "169075");
  await foto(page, "bolsas-cascada-plegada");
  await hoja.locator('.cas-row[data-k="aho"]').click();
  const det = page.getByTestId("plan-reparto-detalle");
  await foto(page, "bolsas-cartera-tarjeta");
  await det.locator("[data-savings-edit]").click();
  await foto(page, "bolsas-cartera-editar");
  await det.locator("[data-savings-save]").scrollIntoViewIfNeeded();
  await foto(page, "bolsas-cartera-editar-final");
});

/* Segunda mirada de diseño (26/11): el «€» dentro del campo se comía el último dígito con letra grande, y 30,5 salía
   con un solo decimal. Portado: en Inicio ya no hay campo por bolsa (el campo único lo prueba presupuesto-ahorro-uno);
   aquí queda el campo único con la suma y el editor del plan por bróker de Cartera, que sigue teniendo uno por fila. */
for (const [ancho, letra] of [[360, "big"], [412, "huge"], [360, "huge"]]) {
  test("importe entero y con dos decimales a " + ancho + " px, letra " + letra, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 800 });
    const aportaciones = [{ id: "i1", name: "Inversión", amount: 12500.75, ent: "trade_republic", bolsa: "inversion" },
      { id: "p1", name: "Moto", amount: 30.5, ent: "", bolsa: "propia" }];
    await abre(page, { aportaciones, settings: Object.assign({}, settings, { textSize: letra }) });
    await page.locator(".v4-budget").first().click();
    const bs = page.locator(".v4-budget-sheet");
    const campo = bs.getByTestId("budget-ahorro-campo");
    await expect.soft(campo).toHaveValue("12.531,25");
    // +1: con letra big el ancho sale fraccionario y scrollWidth redondea arriba y clientWidth abajo.
    expect(await campo.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    await bs.locator(".v4-cta").click();
    await expect(bs).toHaveCount(0);
    await expect.poll(() => aps(page)).toEqual([["inversion", 12500.75], ["propia", 30.5]]);

    const hoja = await abreAhorroDelPlan(page);
    await hoja.locator('.cas-row[data-k="aho"]').click();
    const det = page.getByTestId("plan-reparto-detalle");
    await det.locator("[data-savings-edit]").click();
    const campos = det.locator("[data-savings-draft] input.num");
    await expect(campos).toHaveCount(2);
    await expect.soft(campos.nth(1)).toHaveValue("30,50");
    await campos.first().scrollIntoViewIfNeeded();
    await foto(page, "bolsas-cartera-campo-" + ancho + "-" + letra);
    const cortados = await campos.evaluateAll((l) => l.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.value + " " + e.scrollWidth + "/" + e.clientWidth));
    expect(cortados).toEqual([]);
  });
}

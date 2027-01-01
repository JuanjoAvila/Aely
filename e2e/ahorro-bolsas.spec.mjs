import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* AHORRO POR BOLSAS a 375 px. Reloj 26/09/2026; cifras inventadas.
   Historia: la hoja de Presupuesto de Inicio desplegó el ahorro en bolsas (26/11), luego en un solo campo «Ahorro al
   mes» (`state.ahorroMes`, diseño de Metas 29/11) y el 30/11/2026 el dueño lo quitó de ahí: el ahorro se lleva en Metas
   y la fila Ahorro del Plan vuelve a ser la suma de las aportaciones. Lo que estas pruebas siguen guardando: el ahorro
   (la suma de las aportaciones) no se pierde ni se cambia sin avisar, la cascada enseña la misma cifra al céntimo aunque
   haya un `ahorroMes` guardado, guardar el presupuesto no toca ninguna aportación, y los importes con decimales no se
   cortan con letra grande en el plan por bróker de Cartera. */
test.use({ viewport: { width: 375, height: 760 } });
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const estado = { __seedOnce: true, bankTx: [], flows: [], oneoffs: [], settings, budget: 1200, fixed: [{ id: "r1", name: "Comunidad", amount: 95, freq: "mes", day: 28, account: "sabadell" }], debts: [], goals: [], reservaLog: [],
  accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 2380, role: "diario", spendFrom: true }],
  expenses: [{ id: "n1", date: "2026-09-03T10:00:00.000Z", amount: -3000, category: "ingreso", merchant: "Nómina Empresa SL", ent: "sabadell", source: "manual" }],
  aportaciones: [{ id: "a1", name: "Fondo indexado", amount: 200, ent: "myinvestor" }] };
const foto = async (page, nombre) => { if (process.env.CAPTURAS) { await page.waitForTimeout(700); await page.screenshot({ path: process.env.CAPTURAS + "/" + nombre + ".png" }); } };
const aps = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem("micartera_v3") || "{}").aportaciones || []).map((a) => [a.bolsa || "otros", a.amount]));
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
  await page.getByTestId("plan-reparto-hoja").locator('.cas-row[data-k="ahomet"]').click();
  return page.getByTestId("plan-reparto-detalle");
}

// Antes: «fijar el ahorro desde Inicio» (230,50 en el campo). Ahora no hay campo: con 230,50 guardados en `ahorroMes` por
// la versión anterior, la cascada sigue diciendo los 200 € de las aportaciones y su hoja los explica.
test("la cascada dice la suma de las aportaciones aunque haya un ahorro al mes guardado", async ({ page }) => {
  await abre(page, { ahorroMes: 230.5 });
  const hoja = await abreAhorroDelPlan(page);
  const fila = hoja.locator('.cas-row[data-k="aho"]');
  await expect(fila).toHaveAttribute("data-c", "20000");
  await expect(hoja.locator(".cas-bolsa")).toHaveCount(0);
  await foto(page, "bolsas-cascada");
  await fila.click();
  const det = page.getByTestId("plan-reparto-detalle");
  await expect(det.locator(".rpt-kv").first()).toContainText("Ahorro al mes");
  await expect(det.locator(".rpt-kv").first()).toContainText("200");
  await expect(det.locator("[data-savings-row]")).toHaveCount(1);
  await det.locator("[data-savings-edit]").click();
  await foto(page, "bolsas-cartera-editar");
  expect(await aps(page)).toEqual([["otros", 200]]);
});

/* Muchas aportaciones (antes «muchas bolsas»): guardar el presupuesto no pierde ninguna y la cascada las suma todas. Lo
   del teclado sobre el campo de la hoja se fue con el campo (la hoja ya no tiene nada que escribir). */
const muchas = [["e1", "Emergencia", 150, "emergencia"], ["i1", "Inversión", 1250.75, "inversion"], ["p1", "Vacaciones", 80, "propia"], ["p2", "Coche nuevo", 120, "propia"],
  ["p3", "Regalos de Navidad y cumpleaños", 40, "propia"], ["p4", "Obra de casa", 0, "propia"], ["o1", "Fondo indexado", 20, ""], ["o2", "Plan", 30, ""]]
  .map(([id, name, amount, bolsa]) => Object.assign({ id, name, amount, ent: bolsa === "inversion" || !bolsa ? "myinvestor" : "" }, bolsa ? { bolsa } : {}));

test("muchas aportaciones: guardar el presupuesto no pierde ninguna y la cascada las suma", async ({ page }) => {
  await abre(page, { aportaciones: muchas });
  // Sin media transición en la captura: se espera a que acaben las animaciones de entrada.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect.getComputedTiming().iterations === Infinity));
  await foto(page, "bolsas-inicio-exterior");
  await page.locator(".v4-budget").first().click();
  const bs = page.locator(".v4-budget-sheet");
  await bs.getByRole("button", { name: "+", exact: true }).click();
  await bs.locator(".v4-cta").click();
  await expect(bs).toHaveCount(0);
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
   con un solo decimal. En Inicio ya no hay campo; queda el editor del plan por bróker de Cartera, uno por fila. */
for (const [ancho, letra] of [[360, "big"], [412, "huge"], [360, "huge"]]) {
  test("importe entero y con dos decimales a " + ancho + " px, letra " + letra, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 800 });
    const aportaciones = [{ id: "i1", name: "Inversión", amount: 12500.75, ent: "trade_republic", bolsa: "inversion" },
      { id: "p1", name: "Moto", amount: 30.5, ent: "", bolsa: "propia" }];
    await abre(page, { aportaciones, settings: Object.assign({}, settings, { textSize: letra }) });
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

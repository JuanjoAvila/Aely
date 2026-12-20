import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* «TU PRESUPUESTO DEL MES» SIN AHORRO (30/11/2026). Del 29 al 30/11 la hoja de Presupuesto de Inicio llevaba un campo
   «Ahorro al mes» (`state.ahorroMes`) y un enlace «Repártelo en Metas»; el dueño lo quitó («que se deje como estaba
   antes, que ya la zona de metas me va molando muchísimo más»). Lo que se guarda aquí: la hoja vuelve a ser solo el
   presupuesto, guardarlo no toca ni el `ahorroMes` que ya tuviera ni las aportaciones, y la fila Ahorro del Plan vuelve a
   ser la suma de las aportaciones aunque haya un `ahorroMes` guardado distinto. Reloj 26/09/2026; cifras inventadas. */
test.use({ viewport: { width: 375, height: 760 } });
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const aportaciones = [{ id: "a1", name: "Fondo indexado", amount: 200, ent: "myinvestor" },
  { id: "e1", name: "Colchón", amount: 50.5, ent: "", bolsa: "emergencia" }];
// 600 € fijados con la versión del campo: el dato es suyo y se queda, pero ya no manda en ninguna cifra.
const estado = { __seedOnce: true, bankTx: [], flows: [], oneoffs: [], settings, budget: 1200, ahorroMes: 600,
  fixed: [{ id: "r1", name: "Comunidad", amount: 95, freq: "mes", day: 28, account: "sabadell" }], debts: [], goals: [], reservaLog: [],
  accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 2380, role: "diario", spendFrom: true }],
  expenses: [{ id: "n1", date: "2026-09-03T10:00:00.000Z", amount: -3000, category: "ingreso", merchant: "Nómina Empresa SL", ent: "sabadell", source: "manual" }],
  aportaciones };
const foto = async (page, nombre) => { if (process.env.CAPTURAS) { await page.waitForTimeout(700); await page.screenshot({ path: process.env.CAPTURAS + "/" + nombre + ".png" }); } };
const guardado = (page) => page.evaluate(() => { const s = JSON.parse(localStorage.getItem("micartera_v3") || "{}"); return { budget: s.budget, ahorroMes: s.ahorroMes, aportaciones: s.aportaciones }; });
const quieta = (page) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect.getComputedTiming().iterations === Infinity));
async function abre(page, extra) {
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, Object.assign({}, estado, extra || {}));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}

test("la hoja del presupuesto ya no enseña «Ahorro al mes» ni «Repártelo en Metas»", async ({ page }) => {
  await abre(page);
  await page.locator(".v4-budget").first().click();
  const bs = page.locator(".v4-budget-sheet");
  await expect(bs).toContainText("Tu presupuesto del mes");
  await expect(bs.locator(".v4-ob-stepper .num")).toHaveText("1.200 €");
  await expect(bs).not.toContainText("Ahorro al mes");
  await expect(bs).not.toContainText("Repártelo en Metas");
  await expect(bs.locator('[data-testid^="budget-ahorro"]')).toHaveCount(0);
  await expect(bs.locator("input")).toHaveCount(0);
  await foto(page, "presupuesto-sin-ahorro");
});

test("guardar el presupuesto no toca el ahorro guardado ni las aportaciones, y el Plan dice su suma", async ({ page }) => {
  await abre(page);
  await page.locator(".v4-budget").first().click();
  const bs = page.locator(".v4-budget-sheet");
  await bs.getByRole("button", { name: "+", exact: true }).click();
  await bs.locator(".v4-cta").click();
  await expect(bs).toHaveCount(0);
  await expect.poll(() => guardado(page).then((g) => g.budget)).toBe(1250);
  const g = await guardado(page);
  expect(g.ahorroMes).toBe(600);
  expect(g.aportaciones).toEqual(aportaciones);
  // El Plan: Ahorro = 200 + 50,50 de las aportaciones, no los 600 guardados.
  await page.locator(".page-live").evaluateAll((l) => l.forEach((e) => { e.scrollTop = 0; }));
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.getByTestId("plan-reparto-chip").click();
  await expect(page.getByTestId("plan-reparto-hoja").locator('.cas-row[data-k="aho"]')).toHaveAttribute("data-c", "25050");
});

/* Con letra grande a 360 px la hoja, que antes cabía por los pelos con el campo, sigue con Guardar a la vista. */
for (const [ancho, letra] of [[360, "big"], [360, "huge"], [412, "huge"]]) {
  test("a " + ancho + " px, letra " + letra + ": cifra entera y Guardar a la vista", async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 800 });
    await abre(page, { settings: Object.assign({}, settings, { textSize: letra }) });
    await page.locator(".v4-budget").first().click();
    const bs = page.locator(".v4-budget-sheet");
    const cifra = bs.locator(".v4-ob-stepper .num");
    await expect(cifra).toHaveText("1.200 €");
    await quieta(page);
    await foto(page, "presupuesto-" + ancho + "-" + letra);
    expect(await cifra.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    const cta = await bs.locator(".v4-cta").boundingBox();
    expect(cta.y + cta.height).toBeLessThanOrEqual(801);
  });
}

/* #1109 (20/12/2026): subió el presupuesto a 1.600 € y Inicio y Gastos seguían en «límite 1.310 €». No era un fallo
   de guardado: 290 € del ciclo estaban apartados para una meta y bajan el límite a propósito, pero nada lo decía.
   La hoja dice ahora lo apartado y el límite que queda, y el detalle de Gastos del Plan enseña la cuenta entera. */
test("con algo apartado para metas, la hoja y el Plan dicen el límite que queda (#1109)", async ({ page }) => {
  await abre(page, { reservaLog: [{ id: "m1", date: "2026-09-10T10:00:00.000Z", name: "Viaje", amount: 290, goalId: "g1" }] });
  await expect(page.locator(".v4-budget").first()).toContainText("910");
  await page.locator(".v4-budget").first().click();
  const bs = page.locator(".v4-budget-sheet");
  const nota = bs.getByTestId("budget-sheet-reserved");
  await expect(nota).toContainText("290 €");
  await expect(nota).toContainText("910 €");
  await bs.getByRole("button", { name: "+", exact: true }).click();
  await expect(nota).toContainText("960 €");
  await bs.locator(".v4-cta").click();
  await expect(bs).toHaveCount(0);
  await expect.poll(() => guardado(page).then((g) => g.budget)).toBe(1250);
  await expect(page.locator(".v4-budget").first()).toContainText("960");
  await page.locator(".page-live").evaluateAll((l) => l.forEach((e) => { e.scrollTop = 0; }));
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.getByTestId("plan-reparto-chip").click();
  await page.getByTestId("plan-reparto-hoja").locator('.cas-row[data-k="gas"]').click();
  const det = page.getByTestId("plan-reparto-detalle");
  await expect(det.locator(".rpt-kv")).toHaveCount(5);
  await expect(det.locator(".rpt-kv").nth(1)).toContainText("Tu presupuesto");
  await expect(det.locator(".rpt-kv").nth(1)).toContainText("1.250");
  await expect(det.locator(".rpt-kv").nth(2)).toContainText("290");
  await expect(det.locator(".rpt-kv").nth(3)).toContainText("Límite para gastar");
  await expect(det.locator(".rpt-kv").nth(3)).toContainText("960");
  await foto(page, "presupuesto-apartado-plan");
});

test("sin nada apartado, la hoja no añade la nota y el Plan sigue con su «Presupuesto»", async ({ page }) => {
  await abre(page);
  await page.locator(".v4-budget").first().click();
  await expect(page.locator(".v4-budget-sheet")).toContainText("Tu presupuesto del mes");
  await expect(page.getByTestId("budget-sheet-reserved")).toHaveCount(0);
});

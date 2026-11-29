import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* AHORRO AL MES DE UN NÚMERO (diseño de Metas, 29/11/2026): la hoja de Presupuesto de Inicio lleva un solo campo
   (`state.ahorroMes`) y un enlace a Metas. Guardar 600 → el Plan dice 600; las aportaciones de Cartera no se tocan e
   Inicio se ve igual. Reloj 26/09/2026; cifras inventadas. */
test.use({ viewport: { width: 375, height: 760 } });
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const aportaciones = [{ id: "a1", name: "Fondo indexado", amount: 200, ent: "myinvestor" },
  { id: "e1", name: "Colchón", amount: 50.5, ent: "", bolsa: "emergencia" }];
const estado = { __seedOnce: true, bankTx: [], flows: [], oneoffs: [], settings, budget: 1200, fixed: [{ id: "r1", name: "Comunidad", amount: 95, freq: "mes", day: 28, account: "sabadell" }], debts: [], goals: [], reservaLog: [],
  accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 2380, role: "diario", spendFrom: true }],
  expenses: [{ id: "n1", date: "2026-09-03T10:00:00.000Z", amount: -3000, category: "ingreso", merchant: "Nómina Empresa SL", ent: "sabadell", source: "manual" }],
  aportaciones };
const foto = async (page, nombre) => { if (process.env.CAPTURAS) { await page.waitForTimeout(700); await page.screenshot({ path: process.env.CAPTURAS + "/" + nombre + ".png" }); } };
const guardado = (page) => page.evaluate(() => { const s = JSON.parse(localStorage.getItem("micartera_v3") || "{}"); return { ahorroMes: s.ahorroMes, aportaciones: s.aportaciones }; });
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
async function ahorroDelPlan(page) {
  await page.locator(".page-live").evaluateAll((l) => l.forEach((e) => { e.scrollTop = 0; }));
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.getByTestId("plan-reparto-chip").click();
  const c = await page.getByTestId("plan-reparto-hoja").locator('.cas-row[data-k="aho"]').getAttribute("data-c");
  await page.keyboard.press("Escape");
  return Number(c);
}

test("un solo campo: guardar 600 lo dice el Plan, Cartera no cambia e Inicio se ve igual", async ({ page }) => {
  await abre(page);
  // La migración ya fijó el ahorro: la suma de las aportaciones, al céntimo.
  await expect.poll(() => guardado(page).then((g) => g.ahorroMes)).toBe(250.5);
  await quieta(page);
  const inicioAntes = await page.locator(".page-live").first().screenshot();
  await page.locator(".v4-budget").first().click();
  const bs = page.locator(".v4-budget-sheet");
  const campo = bs.getByTestId("budget-ahorro-campo");
  await expect(bs.locator('.v4-bud-aho input')).toHaveCount(1);
  await expect(bs.getByTestId("budget-bolsas")).toHaveCount(0);
  await expect(campo).toHaveValue("250,50");
  await expect(bs.getByTestId("budget-ahorro-metas")).toHaveText(/Repártelo en Metas/);
  await campo.fill("600");
  await foto(page, "ahorro-uno-hoja");
  await bs.locator(".v4-cta").click();
  await expect(bs).toHaveCount(0);
  const g = await guardado(page);
  expect(g.ahorroMes).toBe(600);
  expect(g.aportaciones).toEqual(aportaciones);
  await quieta(page);
  expect(Buffer.compare(await page.locator(".page-live").first().screenshot(), inicioAntes), "Inicio idéntico").toBe(0);
  expect(await ahorroDelPlan(page)).toBe(60000);
  // Volver a abrirla enseña lo guardado, con su punto de millar fuera del foco.
  await page.locator('.botnav-tab[data-tour="inicio"]').click();
  await page.locator(".v4-budget").first().click();
  await expect(campo).toHaveValue("600");
  await campo.fill("1250,75");
  await campo.blur();
  await expect(campo).toHaveValue("1.250,75");
  await campo.focus();
  await expect(campo).toHaveValue("1250,75");
  await bs.getByRole("button", { name: "+ Ahorro al mes" }).click();
  await expect(campo).toHaveValue("1.300,75");
});

test("sin tocar el ahorro, guardar el presupuesto no lo escribe; el enlace guarda y abre Plan › Metas", async ({ page }) => {
  await abre(page);
  await expect.poll(() => guardado(page).then((g) => g.ahorroMes)).toBe(250.5);
  await page.locator(".v4-budget").first().click();
  const bs = page.locator(".v4-budget-sheet");
  await bs.getByRole("button", { name: "+", exact: true }).click();
  await bs.locator(".v4-cta").click();
  await expect(bs).toHaveCount(0);
  expect((await guardado(page)).ahorroMes).toBe(250.5);
  await page.locator(".page-live").evaluateAll((l) => l.forEach((e) => { e.scrollTop = 0; }));
  await page.locator(".v4-budget").first().click();
  await bs.getByTestId("budget-ahorro-campo").fill("300");
  await bs.getByTestId("budget-ahorro-metas").click();
  await expect(bs).toHaveCount(0);
  await expect(page.locator('.v4-seg-btn[data-seg="metas"]')).toHaveAttribute("aria-selected", "true");
  expect((await guardado(page)).ahorroMes).toBe(300);
  await foto(page, "ahorro-uno-metas");
});

/* El campo con una cifra larga no se corta con letra grande a 360 px (lo pedía la hoja de bolsas, 26/11). */
for (const [ancho, letra] of [[360, "big"], [360, "huge"], [412, "huge"]]) {
  test("cifra larga a " + ancho + " px, letra " + letra + ": nada cortado y Guardar a la vista", async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 800 });
    await abre(page, { aportaciones: [{ id: "i1", name: "Inversión", amount: 12500.75, ent: "trade_republic" }], settings: Object.assign({}, settings, { textSize: letra }) });
    await page.locator(".v4-budget").first().click();
    const bs = page.locator(".v4-budget-sheet");
    const campo = bs.getByTestId("budget-ahorro-campo");
    await expect(campo).toHaveValue("12.500,75");
    await foto(page, "ahorro-uno-" + ancho + "-" + letra);
    // +1: con letra big el ancho sale fraccionario (112,x) y scrollWidth redondea arriba y clientWidth abajo.
    expect(await campo.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    await quieta(page); // sin CAPTURAS no hay espera: la hoja aún sube y Guardar sale por debajo.
    const cta = await bs.locator(".v4-cta").boundingBox();
    expect(cta.y + cta.height).toBeLessThanOrEqual(801);
  });
}

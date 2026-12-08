import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* METAS › «LO BÁSICO» VACÍO (diseño de Metas, e2e 10; filas desde la maqueta 29/11): sin gasto medido no hay objetivo
   que inventar (la fila lo dice y la Libertad pinta «—»); con 1-2 meses cerrados el objetivo sale «provisional»; sin
   inversiones la Libertad cubre 0 meses y su ficha lleva a Cartera. Con movimiento reducido nada se anima (ni el anillo,
   ni la barra, ni el chip). Reloj 26/09/2026;
   cifras inventadas. Con CAPTURAS=<dir> guarda las fotos a 360 px. */
test.use({ viewport: { width: 360, height: 800 } });
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const estado = { __seedOnce: true, bankTx: [], flows: [], oneoffs: [], settings, budget: 1200, debts: [], goals: [], reservaLog: [], fixed: [],
  accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 2380, role: "diario", spendFrom: true }],
  expenses: [], investments: [], aportaciones: [] };
const mes = (m, n) => ({ id: "s" + m, date: "2026-0" + m + "-10T10:00:00.000Z", amount: n, category: "super", merchant: "Súper " + m, ent: "sabadell", source: "manual" });
const foto = async (page, loc, nombre) => { if (process.env.CAPTURAS) { await page.waitForTimeout(700); await loc.screenshot({ path: process.env.CAPTURAS + "/" + nombre + ".png" }); } };
async function abre(page, extra) {
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, Object.assign({}, estado, extra || {}));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator('.v4-seg-btn[data-seg="metas"]').click();
  await expect(page.getByTestId("metas-basico")).toBeVisible();
}

test("sin gastos ni inversiones: la fila dice que espera, sin ajustes ni cifra inventada, y la pantalla vacía de siempre debajo", async ({ page }) => {
  await abre(page);
  const b = page.getByTestId("metas-basico");
  await expect(b.getByTestId("mb-sub-emergencia")).toHaveText("Con un mes de gastos");
  await expect(b.getByTestId("mb-sub-libertad")).toHaveText("Con un mes de gastos");
  await expect(b.getByTestId("mb-cifra-emergencia")).toHaveText("—");
  await expect(b.locator(".mb-chips")).toHaveCount(0);
  await expect(b.getByTestId("mb-cifra-libertad")).toHaveText("—");
  await expect(b.getByTestId("mb-lib-nivel")).toHaveClass(/empty/);
  await expect(page.locator(".v4-goal-first")).toBeVisible();
  await expect(page.getByTestId("metas-ofertas")).toHaveCount(0);
  await foto(page, b, "metas-vacio");
});

test("con dos meses cerrados el objetivo sale provisional; sin inversiones, la ficha de la Libertad lleva a Cartera", async ({ page }) => {
  await abre(page, { expenses: [mes(7, 800), mes(8, 1000)] });
  const c = page.getByTestId("mb-emergencia");
  await expect(c.getByTestId("mb-provisional")).toHaveText("provisional");
  await expect(c.getByTestId("mb-sub-emergencia")).toContainText("de 5.400 € · 6 meses");
  const l = page.getByTestId("mb-libertad");
  await expect(l.getByTestId("mb-cifra-libertad")).toHaveText("0 €");
  await expect(l.getByTestId("mb-lib-nivel")).toHaveText("0%");
  // Con dos meses cerrados el gasto es provisional y la fila lo dice al final, como el colchón.
  await expect(l.getByTestId("mb-sub-libertad")).toHaveText("Ya cubre 0 meses de gastos · siguiente: 3 meses · provisional");
  await foto(page, page.getByTestId("metas-basico"), "metas-provisional");
  await l.click();
  const f = page.getByTestId("plan-meta-ficha");
  await expect(f.getByTestId("mb-lib-camino")).toContainText("de 270.000 €");
  await f.locator('[data-act="mb-ver-proyeccion"]').click();
  await expect(page.locator('.botnav-tab[data-tour="cartera"]')).toHaveClass(/active/);
});

test("movimiento reducido: ni nivel, ni barra, ni chip animados; la cifra aparece ya entera", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await abre(page, { expenses: [3, 4, 5, 6, 7, 8].map((m) => mes(m, 1000)),
    accounts: estado.accounts.concat([{ id: "ah", ent: "openbank", name: "Cuenta ahorro", value: 600, role: "fijos" }]),
    investments: [{ id: "f1", name: "Fondo indexado", value: 30000, cost: 25000, cur: "EUR", ent: "myinvestor" }] });
  const b = page.getByTestId("metas-basico");
  // Sin animación, el primer fotograma ya trae la cifra real (sin conteo desde 0).
  await expect(b.getByTestId("mb-cifra-libertad")).toHaveText("30.000 €", { timeout: 1 });
  // 30.000 € con 1.000 €/mes: 30 meses, camino de los 3 años (36) → 83 %.
  await expect(b.getByTestId("mb-lib-nivel")).toHaveText("83%");
  expect(await b.locator('[data-testid="mb-lib-nivel"]>i').evaluate((e) => parseFloat(getComputedStyle(e).transitionDuration))).toBeLessThan(0.001);
  await b.getByTestId("mb-emergencia").click();
  const f = page.getByTestId("plan-meta-ficha");
  // 600 € de la cuenta de ahorro sobre 6.000 €: la barra al 10 %, ya puesta.
  await expect(f.locator(".mb-bar>i")).toHaveAttribute("style", /width: 10%/);
  const m = await f.evaluate((el) => {
    const cs = (sel) => getComputedStyle(el.querySelector(sel));
    return { barra: cs(".mb-bar>i").transitionDuration, chip: cs(".mb-chip-on").transitionDuration, casilla: cs(".mb-chk>i").transitionDuration };
  });
  expect(m).toEqual({ barra: "0s", chip: "0s", casilla: "0s" });
  await f.getByRole("radio", { name: "3 meses" }).click();
  await expect(f.locator(".rpt-hs")).toContainText("de 3.000 €");
  expect(await f.locator(".mb-fade").first().evaluate((e) => getComputedStyle(e).animationName)).toBe("none");
});

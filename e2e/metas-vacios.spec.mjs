import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* METAS › «LO BÁSICO» VACÍO (diseño de Metas, e2e 10): sin gasto medido no hay cifra que inventar (texto, sin chips ni
   botón); con 1-2 meses cerrados la cifra sale «provisional»; sin inversiones la Libertad dice 0 € y lleva a Cartera.
   Con movimiento reducido nada se anima (ni la subida de las tarjetas, ni la barra, ni el chip). Reloj 26/09/2026;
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

test("sin gastos ni inversiones: texto de espera, sin chips ni botón, y la pantalla vacía de siempre debajo", async ({ page }) => {
  await abre(page);
  const b = page.getByTestId("metas-basico");
  await expect(b.getByTestId("mb-emergencia").getByTestId("mb-sin-gasto")).toHaveText("Calcularemos tu colchón cuando tengas un mes de gastos");
  await expect(b.getByTestId("mb-libertad").getByTestId("mb-sin-gasto")).toHaveText("La calcularemos cuando tengas un mes de gastos");
  await expect(b.locator(".mb-chips")).toHaveCount(0);
  await expect(b.locator(".mb-crear")).toHaveCount(0);
  await expect(b.getByTestId("mb-cifra-emergencia")).toHaveCount(0);
  await expect(b.getByTestId("mb-cifra-libertad")).toHaveCount(0);
  await expect(b.locator('[data-act="mb-ir-inversiones"]')).toBeVisible();
  await expect(page.locator(".v4-goal-first")).toBeVisible();
  await expect(page.getByTestId("metas-ofertas")).toHaveCount(0);
  await foto(page, b, "metas-vacio");
});

test("con dos meses cerrados la cifra sale provisional; sin inversiones, «Empieza cuando quieras» lleva a Cartera", async ({ page }) => {
  await abre(page, { expenses: [mes(7, 800), mes(8, 1000)] });
  const c = page.getByTestId("mb-emergencia");
  await expect(c.getByTestId("mb-provisional")).toHaveText("provisional");
  await expect(c.getByTestId("mb-cifra-emergencia")).toHaveText("5.400 €");
  const l = page.getByTestId("mb-libertad");
  await expect(l.getByTestId("mb-cifra-libertad")).toHaveText("0 €");
  await expect(l.getByTestId("mb-objetivo-libertad")).toHaveText("de 270.000 €");
  await expect(l).toContainText("Empieza cuando quieras");
  await foto(page, page.getByTestId("metas-basico"), "metas-provisional");
  await l.locator('[data-act="mb-ir-inversiones"]').click();
  await expect(page.locator('.botnav-tab[data-tour="cartera"]')).toHaveClass(/active/);
});

test("movimiento reducido: ni subida, ni barra, ni chip animados; la cifra aparece ya entera", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await abre(page, { expenses: [3, 4, 5, 6, 7, 8].map((m) => mes(m, 1000)),
    investments: [{ id: "f1", name: "Fondo indexado", value: 30000, cost: 25000, cur: "EUR", ent: "myinvestor" }] });
  const b = page.getByTestId("metas-basico");
  // Sin animación, el primer fotograma ya trae la cifra real (sin conteo desde 0).
  await expect(b.getByTestId("mb-cifra-libertad")).toHaveText("30.000 €", { timeout: 1 });
  const m = await b.evaluate((el) => {
    const cs = (sel) => getComputedStyle(el.querySelector(sel));
    return { card: cs(".mb-card").animationName, barra: cs(".mb-bar>i").transitionDuration, chip: cs(".mb-chip-on").transitionDuration,
      ancho: el.querySelector(".mb-bar>i").style.width };
  });
  expect(m.card).toBe("none");
  expect(m.barra).toBe("0s");
  expect(m.chip).toBe("0s");
  expect(m.ancho).toBe("10%");
  await b.getByTestId("mb-libertad").getByRole("radio", { name: "3 %" }).click();
  await expect(b.getByTestId("mb-objetivo-libertad")).toHaveText("de 400.000 €");
  expect(await b.locator(".mb-fade").first().evaluate((e) => getComputedStyle(e).animationName)).toBe("none");
});

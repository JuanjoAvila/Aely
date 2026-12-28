import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* LA APORTACIÓN MENSUAL LLEGA AL COLCHÓN Y A LA LIBERTAD (#991, 10/12/2026). Tres filas de Ahorro sin apartado, como
   las crea la hoja desde el trozo 9: dos fondos (500 + 50 €/mes) y «Fondo de emergencia» (1.000 €/mes). El colchón
   avanza a 1.000 €/mes y la Libertad aporta 550 €/mes; la hoja de editar la Libertad ya no dice «Al mes 0 €».
   Reloj de los fixtures; seis meses de 1.000 € de gasto. Cifras inventadas (repo público). Con CAPTURAS=<dir> guarda
   las fotos a 360 px. */
test.use({ viewport: { width: 360, height: 800 } });
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const mes = (m) => [
  { id: "s" + m, date: "2026-0" + m + "-10T10:00:00.000Z", amount: 1000, category: "super", merchant: "Súper " + m, ent: "sabadell", source: "manual" },
  { id: "n" + m, date: "2026-0" + m + "-02T10:00:00.000Z", amount: -3000, category: "ingreso", merchant: "Nómina Empresa SL", ent: "sabadell", source: "manual" }];
const estado = { __seedOnce: true, bankTx: [], flows: [], oneoffs: [], settings, budget: 1200, debts: [], reservaLog: [], fixed: [],
  accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 2380, role: "diario", spendFrom: true }],
  expenses: [3, 4, 5, 6, 7, 8].flatMap(mes),
  investments: [{ id: "f1", name: "Fondo indexado", value: 10000, cost: 8000, cur: "EUR", ent: "myinvestor" }],
  aportaciones: [{ id: "a1", name: "MSCI World", amount: 500, ent: "myinvestor" }, { id: "a2", name: "FTSE All-World", amount: 50, ent: "trade_republic" },
    { id: "a3", name: "Fondo de emergencia", amount: 1000, ent: "trade_republic" }],
  goals: [{ id: "gc", kind: "emergencia", name: "Colchón", emoji: "🛟", meses: 6, saved: 0, target: 6000 },
    { id: "gl", kind: "libertad", name: "Libertad", emoji: "🌅", tasa: 4, saved: 0, target: 0 }] };
const foto = async (page, loc, nombre) => { if (process.env.CAPTURAS) { await page.waitForTimeout(700); await loc.screenshot({ path: process.env.CAPTURAS + "/" + nombre + ".png" }); } };

async function abre(page) {
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, estado);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator('.v4-seg-btn[data-seg="metas"]').click();
  await expect(page.getByTestId("metas-basico")).toBeVisible();
}
const ficha = (page) => page.getByTestId("plan-meta-ficha");

test("colchón: avanza con el «Fondo de emergencia» de la aportación mensual", async ({ page }) => {
  await abre(page);
  await page.getByTestId("mb-emergencia").click();
  const f = ficha(page);
  await expect(f).toBeVisible();
  await expect(f.locator(".rpt-kv", { hasText: "Al mes" })).toContainText("1.000 €");
  await expect(f).not.toContainText("Sin aportación");
  await foto(page, f, "f991-colchon-ficha");
});

test("libertad: «Al mes» son los 550 € de los fondos y la hoja de editar no dice 0 €", async ({ page }) => {
  await abre(page);
  await page.getByTestId("mb-libertad").click();
  const f = ficha(page);
  await expect(f.getByTestId("mb-al-mes")).toContainText("550 €/mes");
  await expect(f.getByTestId("mb-al-mes")).toContainText("de tu aportación mensual");
  await foto(page, f, "f991-libertad-ficha");
  await f.locator('[data-act="ficha-editar"]').click();
  const hoja = page.getByTestId("goal-add-form");
  await expect(hoja.locator('[data-goal-field="monthly"]').first()).toHaveText("550 €");
  await foto(page, hoja, "f991-libertad-editar");
  // Abrir y cerrar sin tocar nada no escribe la cifra en la meta: sigue enlazada.
  const g = await page.evaluate(() => (JSON.parse(localStorage.getItem("micartera_v3") || "{}").goals || []).find((x) => x.kind === "libertad"));
  expect(g.monthly == null || g.monthly === 0).toBe(true);
});

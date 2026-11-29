import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* METAS › «LO BÁSICO» · FILTRO DE DISEÑO (trozo 8): a 360 px, claro y oscuro, letra normal y «Enorme», nada
   se sale de su tarjeta ni se corta, y las tarjetas no pisan el borde de la pantalla. Mismos datos inventados
   que metas-basico (1.000 €/mes de gasto; cartera 12.000 € = 10.400 puestos + 1.600 del mercado), con el
   colchón y la Libertad ya creados y una meta normal debajo. Con CAPTURAS=<dir> guarda metas-final-*.png. */
test.use({ viewport: { width: 360, height: 800 } });
const mes = (m) => [
  { id: "s" + m, date: "2026-0" + m + "-10T10:00:00.000Z", amount: 905, category: "super", merchant: "Súper " + m, ent: "sabadell", source: "manual" },
  { id: "n" + m, date: "2026-0" + m + "-02T10:00:00.000Z", amount: -3000, category: "ingreso", merchant: "Nómina Empresa SL", ent: "sabadell", source: "manual" }];
const metas = [
  { id: "gE", kind: "emergencia", meses: 6, name: "Colchón", emoji: "🛟", target: 6000, saved: 1800, monthly: 150, deadline: null, color: "#5FD08A", createdAt: "2026-05-01T10:00:00.000Z", done: false, doneAt: null },
  { id: "gL", kind: "libertad", tasa: 4, name: "Libertad financiera", emoji: "🌅", target: 300000, saved: 0, monthly: null, deadline: null, color: "#5FD08A", createdAt: "2026-05-01T10:00:00.000Z", done: false, doneAt: null },
  { id: "gV", name: "Viaje a Japón", emoji: "✈️", target: 3000, saved: 900, monthly: 100, deadline: null, color: "#5FD08A", createdAt: "2026-05-01T10:00:00.000Z", done: false, doneAt: null }];
const estado = (theme, textSize) => ({ __seedOnce: true, bankTx: [], flows: [], oneoffs: [], budget: 1200, debts: [], reservaLog: [],
  settings: { autoPrices: false, theme, lang: "es", simpleMode: false, expenseBanks: ["sabadell"], textSize },
  fixed: [{ id: "r1", name: "Comunidad", amount: 95, freq: "mes", day: 28, account: "sabadell" }],
  accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 2380, role: "diario", spendFrom: true }],
  expenses: [3, 4, 5, 6, 7, 8].flatMap(mes), goals: metas,
  investments: [{ id: "f1", name: "Fondo indexado MSCI World", value: 10000, cost: 8000, cur: "EUR", ent: "myinvestor" },
    { id: "s1", name: "Apple", value: 2000, cost: 2400, cur: "EUR", ent: "myinvestor" }] });

/* Lo que se sale: un elemento de texto más ancho que su caja (corte) o una tarjeta que pasa del borde. */
const cortes = (page) => page.evaluate(() => {
  const malos = [];
  const vw = document.documentElement.clientWidth;
  document.querySelectorAll('[data-testid="metas-basico"] *').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== "visible") malos.push("corte " + el.className + " «" + el.textContent.slice(0, 30) + "»");
    if (r.right > vw + 0.5 || r.left < -0.5) malos.push("fuera " + el.className + " " + Math.round(r.left) + "-" + Math.round(r.right));
  });
  return malos;
});

for (const [theme, tema] of [["green", "oscuro"], ["light", "claro"]]) {
  for (const [textSize, letra] of [["small", "normal"], ["huge", "enorme"]]) {
    test("lo básico a 360 px, " + tema + ", letra " + letra + ": sin cortes ni desbordes", async ({ page }) => {
      await installFixtureClock(page);
      await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
      await seedLoggedInDashboard(page, estado(theme, textSize));
      await page.goto("/");
      await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
      await page.waitForFunction(() => !document.getElementById("mc-load"));
      await dismissNews(page);
      if (textSize === "huge") await expect(page.locator("html")).toHaveClass(/hugetext/);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await page.locator('.botnav-tab[data-tour="plan"]').click();
      await page.locator('.v4-seg-btn[data-seg="metas"]').click();
      const b = page.getByTestId("metas-basico");
      await expect(b).toBeVisible();
      await expect(page.getByTestId("mb-cifra-libertad")).toHaveText("12.000 €");
      await page.waitForTimeout(900);
      expect(await cortes(page)).toEqual([]);
      if (process.env.CAPTURAS) {
        const base = process.env.CAPTURAS + "/metas-final-" + tema + "-" + letra;
        await b.evaluate((el) => el.scrollIntoView({ block: "start" }));
        await page.waitForTimeout(400);
        await page.screenshot({ path: base + ".png" });
        await page.getByTestId("mb-libertad").locator('[data-act="mb-open"]').click();
        const f = page.getByTestId("plan-meta-ficha");
        await expect(f).toBeVisible();
        await page.waitForTimeout(700);
        await page.screenshot({ path: base + "-ficha.png" });
      }
    });
  }
}

test("lo básico sin crear, claro y Enorme: «Empezar» y chips sin cortes", async ({ page }) => {
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, Object.assign(estado("light", "huge"), { goals: [] }));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator('.v4-seg-btn[data-seg="metas"]').click();
  const b = page.getByTestId("metas-basico");
  await expect(b.locator('[data-act="mb-crear-emergencia"]')).toBeVisible();
  await page.waitForTimeout(900);
  expect(await cortes(page)).toEqual([]);
  if (process.env.CAPTURAS) {
    await b.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(400);
    await page.screenshot({ path: process.env.CAPTURAS + "/metas-final-claro-enorme-sin-crear.png" });
  }
});

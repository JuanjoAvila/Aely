import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* EL BORDE MENTA QUE SEÑALA LA DEUDA SE VE (4.26.273). Al saltar a una deuda (desde Inicio, Recibos o
   un aviso) la app le pone `v4-foco` a su fila, pero el CSS seguía colgado de `.v4-debt-card`, la
   tarjeta de antes del Plan nuevo (4.26.250): la fila de hoy es `.rpt-row`, así que la clase llegaba
   y el borde no se pintaba. `deudas-ir-suave` solo miraba la clase y por eso no lo vio: aquí se mira
   el `::after` que pinta el borde, que es lo que ve quien salta. Reloj de las fixtures: 26/9/2026. */
const YM = 2026 * 12 + 8;
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["trade_republic"] };
const debts = Array.from({ length: 6 }, (_, i) => ({ id: "d" + i, ent: "familia", name: "Deuda " + i, value: 900 + i, original: 1200,
  monthly: 100 + i, amort: 100, months: 12, day: 27 + (i % 3), asOf: YM - 1, account: "trade_republic" }));
const accounts = [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 5000, role: "diario", spendFrom: true }];

test.beforeEach(async ({ page }) => { await installFixtureClock(page); });

test("desde Plan › Recibos: la deuda a la que lleva recibe el foco y se le ve el borde menta", async ({ page }) => {
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, { __seedOnce: true, bankTx: [], flows: [], oneoffs: [], fixed: [], expenses: [], settings, accounts, debts });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  const due = page.locator('.page-live .v4-screen > [data-seg="recibos"]').getByTestId("plan-due");
  await due.getByRole("button", { name: /Ver los/ }).click();
  const fila = due.locator(".v4-charge").filter({ hasText: "Deuda 5" });
  await fila.scrollIntoViewIfNeeded();
  await fila.click();
  // Se muestrea frame a frame desde el toque hasta pasado el resalte (1,7 s): estados distintos de la fila.
  await page.evaluate(() => {
    const ref = document.createElement("i"); ref.style.color = "var(--mint)"; document.body.appendChild(ref);
    const menta = getComputedStyle(ref).color; ref.remove();
    window.__foco = []; const t0 = performance.now();
    const paso = () => {
      const c = document.querySelector('[data-debt-id="d5"]');
      let e = "sin fila";
      if (c && !c.classList.contains("v4-foco")) e = "sin foco";
      else if (c) {
        const a = getComputedStyle(c, "::after");
        e = a.content === "none" || a.content === "normal" ? "foco sin borde"
          : a.borderTopStyle + " " + a.borderTopWidth + " " + (a.borderTopColor === menta ? "menta" : a.borderTopColor);
      }
      if (window.__foco[window.__foco.length - 1] !== e) window.__foco.push(e);
      if (performance.now() - t0 < 3000) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  });
  await page.locator('.v4-sheet[data-sheet="deuda"] [data-act="ver-deuda"]').click();
  await page.waitForTimeout(3200);
  const estados = await page.evaluate(() => window.__foco);
  expect(estados.some((e) => e !== "sin foco" && e !== "sin fila"), "la fila recibe el foco: " + JSON.stringify(estados)).toBe(true);
  expect(estados, "el foco pinta el borde menta: " + JSON.stringify(estados)).toContain("solid 2px menta");
});

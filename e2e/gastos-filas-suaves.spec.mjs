import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, FIXTURE_NOW } from "./fixtures.mjs";

/* LAS FILAS DE GASTOS NO DAN SALTOS (28/12/2026). Al borrar un gasto, las de debajo subían 67 px en un fotograma; y «Ver todo ›»
   de una cuenta traía la lista ya filtrada con la página ya en marcha: 132 px. Se mira fotograma a fotograma lo que hay
   en el DOM, no el código. Datos inventados. */
test.use({ hasTouch: true, isMobile: true, viewport: { width: 412, height: 915 } });

const DIA = 86400000;
const gastos = (porDia) => Array.from({ length: 24 }, (_, i) => ({ id: "f" + i, date: new Date(FIXTURE_NOW - Math.floor(i / porDia) * DIA - i * 60000).toISOString(),
  amount: 5 + i, category: "super", merchant: "Tienda " + i, source: "manual", ent: i % 2 ? "revolut" : "sabadell" }));
const accounts = [{ id: "rv", ent: "revolut", name: "Revolut", value: 500, spendFrom: true, role: "ambos" }, { id: "sb", ent: "sabadell", name: "Sabadell", value: 900, spendFrom: true, role: "ambos" }];
async function abre(page, expenses) {
  await seedLoggedInDashboard(page, { accounts, expenses, settings: { autoPrices: false, theme: "green", lang: "es" } });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}
/* Dónde se ve cada fila (id → arriba) en cada fotograma tras tocar `boton`. */
const mira = (boton, ids) => boton.evaluate((b, ids) => new Promise((fin) => {
  const q = (id) => { const e = document.querySelector(`.gx-list [data-expense-id="${id}"]`); return e ? Math.round(e.getBoundingClientRect().top * 10) / 10 : null; };
  const s = [ids.map(q)], t0 = performance.now(); b.click();
  const f = () => { s.push(ids.map(q)); if (performance.now() - t0 < 1500) requestAnimationFrame(f); else fin(ids.map((_, k) => s.map((x) => x[k]))); };
  requestAnimationFrame(f);
}), ids);
const suave = (l, que) => {
  const a = l[0], z = l.at(-1);
  expect(Math.abs(z - a), que + " cambia de sitio").toBeGreaterThan(40);
  expect(l.filter((v) => Math.abs(v - a) > 2 && Math.abs(v - z) > 2).length, que + ": fotogramas a medio camino").toBeGreaterThan(2);
};

test("al borrar un gasto las filas de debajo suben andando, y al deshacer bajan igual", async ({ page }) => {
  await abre(page, gastos(4));
  await page.locator('.botnav-tab[data-tour="gastos"]').tap();
  const fila = page.locator('.gx-list [data-expense-id="f1"]');
  await page.waitForTimeout(900);
  await fila.tap();
  await page.locator(".v4-ficha-del").tap();
  // f3 es del mismo día (la última del bloque); f5, del día de debajo.
  const [mismo, otro] = await mira(page.locator(".askback .btn-primary"), ["f3", "f5"]);
  await expect(fila).toHaveCount(0);
  suave(mismo, "la fila del mismo día"); suave(otro, "el día de debajo");
  const [vuelve] = await mira(page.getByTestId("expense-undo").getByRole("button"), ["f3"]);
  await expect(fila).toHaveCount(1);
  suave(vuelve, "al deshacer");
  // No queda nada puesto a mano en los días.
  await expect.poll(() => page.locator(".gx-dia").evaluateAll((l) => l.filter((d) => d.style.contentVisibility).length)).toBe(0);
});

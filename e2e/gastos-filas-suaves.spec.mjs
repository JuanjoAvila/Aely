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

test("«Ver todo» de una cuenta entra en Gastos con la lista ya filtrada", async ({ page }) => {
  await abre(page, gastos(3)); // de tres en tres: un día tiene una fila de un banco y dos del otro, y cambia de alto al filtrar
  await page.locator('.botnav-tab[data-tour="cartera"]').tap();
  await page.locator('.page-live[data-pag="cartera"]').getByText("Sabadell", { exact: true }).first().tap();
  const boton = page.getByRole("button", { name: /Ver todo/ }).last();
  await expect(boton).toBeVisible();
  await page.waitForTimeout(700);
  // Al arrancar el viaje, antes de que se pinte nada: en un móvil cargado, lo que llegue después se ve saltar.
  const alSalir = await boton.evaluate(async (b) => {
    b.click(); for (let i = 0; i < 20; i++) await null;
    const filas = [...document.querySelectorAll('.page[data-pag="gastos"] .gx-list [data-expense-id]')], sale = filas.map((e) => e.dataset.expenseId);
    // Con la página asomando, ninguna fila cambia de alto: los días de fuera guardaban el de la lista de antes (66 px).
    const y = () => filas.slice(0, 6).map((e) => e.getBoundingClientRect()), t0 = performance.now();
    await new Promise((fin) => { let a = null; window.__salto = 0; const f = () => {
      const n = y(); if (a && n[0].right > 2 && n[0].left < innerWidth - 2) n.forEach((r, k) => { window.__salto = Math.max(window.__salto, Math.abs(r.top - a[k].top)); });
      a = n; if (performance.now() - t0 < 1800) requestAnimationFrame(f); else fin(); }; requestAnimationFrame(f); });
    return sale;
  });
  expect(alSalir).toContain("f0");
  expect(alSalir.filter((id) => Number(id.slice(1)) % 2 === 1), "filas de otro banco").toEqual([]);
  expect(await page.evaluate(() => window.__salto), "lo que se corren las filas al entrar").toBeLessThanOrEqual(1);
  await expect(page.locator('.botnav-tab.active[data-tour="gastos"]')).toBeVisible();
  await expect(page.locator('.page-live [data-expense-id="f0"]')).toBeVisible();
});

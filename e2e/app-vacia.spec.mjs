import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* APP VACÍA (cuenta recién estrenada, 08/12/2026: «la app vacía es horrible»). Cada pantalla sin datos
 * enseña una sola salida en vez de cifras a cero, cabeceras sin nada debajo y botones repetidos; y con
 * datos todo sale como siempre. Se mira el DOM de verdad (AGENTS §7): lo que se pinta no lo prueba ningún
 * unitario. Estado: el que deja la bienvenida (0 cuentas, 700 € de presupuesto), sin red. */
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

const VACIO = { accounts: [], obAccounts: [], investments: [], assets: [], debts: [], expenses: [], fixed: [], goals: [],
  oneoffs: [], flows: [], budget: 700, monthStartNet: 0, history: [0], tourSeen: true };
const hoy = new Date().toISOString().slice(0, 10) + "T12:00:00Z";
const CON_DATOS = {
  expenses: [{ id: "g1", date: hoy, amount: 12.5, category: "cine", ent: "sabadell", merchant: "Cine sintético" }],
  debts: [{ id: "d1", name: "Préstamo sintético", value: 4000, original: 8000, monthly: 200, months: 20, day: 5, account: "e2e" }],
};

async function abre(page, estado) {
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, estado);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}
const pestana = (page, tour) => page.locator('.botnav-tab[data-tour="' + tour + '"]').click();
const plan = async (page, seg) => { await pestana(page, "plan"); await page.locator('.page-scroll-host .v4-seg-btn[data-seg="' + seg + '"]').click(); };
const raiz = (page) => page.locator(".page-scroll-host");
const segmento = (page, seg) => page.locator('.page-live .v4-screen > [data-seg="' + seg + '"]');
// Hueco entre el título de Plan y el selector de cada segmento: si cambia, el selector salta al cambiar de pestaña.
const huecoTabs = (page, seg) => segmento(page, seg).locator(".v4-plan-tabs").evaluate((e) =>
  Math.round(e.getBoundingClientRect().top - document.querySelector(".page-live .v4-plan-cab").getBoundingClientRect().bottom));

test("cuenta nueva: cada pantalla vacía tiene una sola salida y ninguna cifra a cero", async ({ page }) => {
  await abre(page, VACIO);
  // Inicio: recibos y movimientos son filas que llevan a algún sitio; sin «Ver todo ›» hacia listas vacías.
  const ini = raiz(page).locator(".v4-inicio");
  await expect(ini.getByTestId("inicio-noup")).toHaveText(/Tus recibos saldrán aquí/);
  await expect(ini.getByTestId("inicio-recent-first")).toHaveText(/Apunta tu primer gasto/);
  await expect(ini.locator(".v4-empty").filter({ hasText: /recibos/i })).toHaveCount(0);
  await expect(ini.getByTestId("inicio-recent").locator(".v4-section-h .link")).toHaveCount(0);
  await expect(ini.locator(".v42-cycle-head .link")).toHaveCount(0);
  await ini.getByTestId("inicio-recent-first").click();
  await expect(page.locator('.v4-exp-sheet [data-testid="ap"]')).toBeVisible();
  // Apuntar sugiere categorías de arranque, no las de la casa.
  const cats = page.locator(".v4-exp-sheet .v4-ficha-cat");
  await expect(cats.first()).toHaveAttribute("data-testid", /-super$/);
  await expect(page.locator('.v4-exp-sheet .v4-ficha-cat[data-testid$="-cine"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.reload(); await expect(page.locator(".botnav")).toBeVisible(); await dismissNews(page);

  // Gastos: solo el título, una línea y Apuntar.
  await pestana(page, "gastos");
  const gx = raiz(page).locator(".gx-root");
  await expect(gx.locator('[data-testid="gastos-vacio"][data-vacia="1"]')).toHaveText(/^Aquí saldrán tus gastos\./);
  await expect(gx.locator(".gx-num, .searchbar, [data-testid='gastos-estado'], [data-testid='gastos-filtros']")).toHaveCount(0);

  // Plan: Deudas con su vacío (sin «0,00 €» en rojo), Recibos dice qué hace el botón, Metas con una sola acción.
  await plan(page, "deudas");
  await expect(raiz(page).getByTestId("debts-vacio")).toContainText("Sin deudas");
  await expect(raiz(page).getByTestId("debts-summary")).toHaveCount(0);
  await expect(raiz(page).getByTestId("debts-vacio").locator('[data-act="debt-add"]')).toHaveText("Añadir deuda");
  // Ni la tarjeta del asesor vacía (una raya suelta bajo «Añadir deuda») ni el selector más bajo que en Recibos.
  await expect(segmento(page, "deudas").locator(".dbx-tools")).toHaveCount(0);
  const hueco = await huecoTabs(page, "deudas");
  await plan(page, "recibos");
  await expect(raiz(page).getByTestId("plan-empezar")).toHaveText("Añadir un recibo");
  await expect.poll(() => huecoTabs(page, "recibos")).toBe(hueco);
  await plan(page, "metas");
  // Ni «Lo básico» (colchón y Libertad a «—» con un «+» cada una) ni el vacío repetido debajo: un botón y ya.
  const metas = segmento(page, "metas");
  await expect(metas.getByTestId("metas-vacio")).toContainText("Aún no tienes metas");
  await expect(metas.locator("button:not(.v4-seg-btn)")).toHaveCount(1);
  await expect(metas.locator('[data-testid="metas-basico"], .v4-goal-first, .empty')).toHaveCount(0);
  await expect.poll(() => huecoTabs(page, "metas")).toBe(hueco);
  await metas.getByTestId("metas-vacio").locator('[data-act="goal-first"]').click();
  await expect(page.locator('.v4-sheet.rpa[data-testid="goal-add-form"]')).toBeVisible();
  await page.reload(); await expect(page.locator(".botnav")).toBeVisible(); await dismissNews(page);

  // Cartera: una fila en vez de tres cabeceras vacías; al tocarla salen las de siempre.
  await pestana(page, "cartera");
  await expect(raiz(page).getByTestId("cartera-mas")).toHaveText(/Efectivo, bienes o inversiones/);
  await expect(raiz(page).locator('[data-act="asset-add"]')).toHaveCount(0);
  await raiz(page).getByTestId("cartera-mas").click();
  await expect(raiz(page).locator('[data-act="asset-add"]')).toBeVisible();
  await expect(raiz(page).getByTestId("cartera-mas")).toHaveCount(0);
});

test("con datos no aparece ningún vacío nuevo y todo sale como siempre", async ({ page }) => {
  await abre(page, CON_DATOS);
  const ini = raiz(page).locator(".v4-inicio");
  await expect(ini.getByTestId("inicio-recent").locator(".v4-mov")).toHaveCount(1);
  await expect(ini.getByTestId("inicio-recent-first")).toHaveCount(0);
  await expect(ini.getByTestId("inicio-recent").locator(".v4-section-h .link")).toHaveText("Ver todo ›");
  await pestana(page, "gastos");
  await expect(raiz(page).locator('.gx-root [data-vacia="1"]')).toHaveCount(0);
  await expect(raiz(page).locator(".gx-root .searchbar")).toBeVisible();
  await plan(page, "deudas");
  await expect(raiz(page).getByTestId("debts-summary")).toBeVisible();
  await expect(raiz(page).getByTestId("debts-vacio")).toHaveCount(0);
  await plan(page, "metas");
  await expect(segmento(page, "metas").getByTestId("metas-basico")).toBeVisible();
  await expect(segmento(page, "metas").locator(".v4-goal-first")).toBeVisible();
  await expect(segmento(page, "metas").getByTestId("metas-vacio")).toHaveCount(0);
  await pestana(page, "cartera");
  await expect(raiz(page).getByTestId("cartera-mas")).toHaveCount(0);
  await expect(raiz(page).locator('[data-act="asset-add"]')).toBeVisible();
});

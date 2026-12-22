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
  // Con sesión el perfil no ofrece entrar ni crear cuenta.
  await pestana(page, "inicio");
  await page.locator(".v4-avatar").click();
  await expect(page.getByRole("button", { name: /Ir a Ajustes/ })).toBeVisible();
  await expect(page.getByTestId("perfil-cuenta")).toHaveCount(0);
});

/* BIENVENIDA, TOUR, PERFIL Y HOJA DE ALTA (08/12, puntos aprobados de la auditoría de la app vacía).
 * Instalación de cero y sin sesión, por el camino real: lo que ve quien acaba de bajarse la app. */
const lineas = (loc) => loc.evaluate((el) => {
  const r = document.createRange(); r.selectNodeContents(el);
  return new Set([...r.getClientRects()].filter((x) => x.width > 1).map((x) => Math.round(x.top))).size;
});
async function bienvenida(page, init) {
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  if (init) await page.addInitScript(init);
  await page.goto("/");
  await expect(page.locator(".v4-ob-title")).toBeVisible({ timeout: 20_000 });
}
const colorDe = (page, css) => page.evaluate((css) => {
  const p = document.createElement("div"); p.style.color = css; document.body.appendChild(p);
  const c = getComputedStyle(p).color; p.remove(); return c;
}, css);

test.describe("bienvenida a 360 px", () => {
  test.use({ viewport: { width: 360, height: 780 } });
  test("textos de una línea, sin prometer notificaciones sin lector, y el botón con los puntos abajo y dentro", async ({ page }) => {
    await bienvenida(page);
    const H = 780;
    // Sin lector de notificaciones (navegador, iPhone, iPad) la tarjeta 2 no las promete.
    await expect(page.locator(".v4-ob-cards")).not.toContainText(/otificaci|aviso/);
    await expect(page.locator(".v4-ob-card-s").nth(1)).toHaveText("Toca + o conecta el banco cuando tengas cuenta.");
    for (let i = 0; i < 3; i++) expect(await lineas(page.locator(".v4-ob-card-s").nth(i)), "tarjeta " + i).toBe(1);
    // Los puntos se ven enteros sin desplazar (antes, a 360 px, los cortaba el borde de abajo).
    const d0 = await page.locator(".v4-ob-dots").boundingBox();
    expect(d0.y + d0.height, "puntos del paso 1 cortados").toBeLessThanOrEqual(H - 12);
    await page.getByRole("button", { name: /Empezar/ }).click();
    for (const paso of [1, 2]) {
      await expect(page.locator('.v4-ob[data-ob-step="' + paso + '"]')).toBeVisible();
      expect(await lineas(page.locator(".v4-ob-sub")), "subtítulo del paso " + (paso + 1)).toBe(1);
      // El botón y los puntos, abajo y dentro: nada de media pantalla vacía debajo del botón.
      const d = await page.locator(".v4-ob-dots").boundingBox();
      expect(d.y + d.height, "paso " + (paso + 1) + ": puntos cortados").toBeLessThanOrEqual(H - 12);
      expect(d.y, "paso " + (paso + 1) + ": hueco vacío bajo el botón").toBeGreaterThan(H * 0.85);
      if (paso === 1) await page.getByRole("button", { name: /Siguiente/ }).click();
    }
  });
  test("en la app de Android, con lector, la tarjeta 2 sí habla del aviso", async ({ page }) => {
    await bienvenida(page, () => { window.Capacitor = { isNativePlatform: () => false, Plugins: { MiCartera: new Proxy({ addListener: async () => ({ remove() {} }) },
      { get: (t, k) => t[k] || (() => Promise.resolve({})) }) } }; });
    await expect(page.locator(".v4-ob-card-s").nth(1)).toHaveText("Pagas y el aviso se apunta solo.");
  });
});

test("iPad: la bienvenida va centrada en vertical, no pegada arriba", async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1194 });
  await bienvenida(page);
  for (const paso of [0, 1]) {
    await expect(page.locator('.v4-ob[data-ob-step="' + paso + '"]')).toBeVisible();
    const b = await page.locator(".v4-ob-body").boundingBox(), f = await page.locator(".v4-ob-foot").boundingBox();
    const centro = (b.y + f.y + f.height) / 2;
    expect(Math.abs(centro - 1194 / 2), "paso " + (paso + 1) + ": bloque descentrado (centro " + Math.round(centro) + ")").toBeLessThan(80);
    if (paso === 0) await page.getByRole("button", { name: /Empezar/ }).click();
  }
});

test("cuenta nueva sin sesión: tour de 4 pasos desde el +, perfil con Entrar y Crear cuenta, hoja con la letra y colores de la casa", async ({ page }) => {
  await bienvenida(page);
  await page.getByRole("button", { name: /Empezar/ }).click();
  await page.getByRole("button", { name: /Siguiente/ }).click();
  await page.getByRole("button", { name: /700/ }).click();
  // Tour corto: el primero señala el +, y en cuatro pasos se acaba.
  await expect(page.locator(".tour-tip")).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(900);
  const [spot, fab] = [await page.locator(".tour-spot").boundingBox(), await page.locator(".botnav-fab").boundingBox()];
  expect(Math.abs(spot.x + spot.width / 2 - (fab.x + fab.width / 2)), "el paso 1 no señala el +").toBeLessThan(16);
  expect(Math.abs(spot.y + spot.height / 2 - (fab.y + fab.height / 2)), "el paso 1 no señala el +").toBeLessThan(16);
  let pasos = 1;
  for (; pasos < 12; pasos++) {
    const btn = page.locator(".tour-btns button.btn-primary");
    if (/listo|done|fet/i.test((await btn.textContent()) || "")) { await btn.click(); break; }
    await btn.click(); await page.waitForTimeout(500);
  }
  expect(pasos, "pasos del tour en una cuenta vacía").toBe(4);
  await expect(page.locator(".tour-wrap")).toHaveCount(0);
  // Perfil: sin sesión, lo primero es entrar o crear cuenta (antes no había ninguna de las dos).
  await page.locator(".v4-avatar").click();
  const cuenta = page.getByTestId("perfil-cuenta");
  await expect(cuenta.locator('[data-act="perfil-entrar"]')).toHaveText(/Entrar/);
  await expect(cuenta.locator('[data-act="perfil-crear"]')).toHaveText(/Crear cuenta nueva/);
  expect(await cuenta.evaluate((el) => !!(el.compareDocumentPosition(
    [...document.querySelectorAll(".profile-sec")].find((s) => /Tu gente/.test(s.textContent))) & Node.DOCUMENT_POSITION_FOLLOWING)), "Hogar va debajo").toBe(true);
  await cuenta.locator('[data-act="perfil-crear"]').click();
  // La hoja de siempre, en modo alta, con la serif de la casa y enlaces en menta / gris (no azul).
  const titulo = page.getByTestId("auth-title");
  await expect(titulo).toHaveText("Crear cuenta");
  expect(await titulo.evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/Fraunces/);
  const [menta, gris] = [await colorDe(page, "var(--mint)"), await colorDe(page, "var(--muted)")];
  expect(await page.locator('[data-act="auth-toggle"]').evaluate((el) => getComputedStyle(el).color)).toBe(menta);
  expect(await page.locator('[data-act="auth-cancel"]').evaluate((el) => getComputedStyle(el).color)).toBe(gris);
  await page.locator('[data-act="auth-toggle"]').click();
  await expect(titulo).toHaveText("Iniciar sesión");
});

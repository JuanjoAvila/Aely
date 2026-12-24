import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
import { espera, hola, principal, titulo } from "./helpers/bienvenida.mjs";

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
async function bienvenida(page, init) {
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  if (init) await page.addInitScript(init);
  await page.goto("/");
  await espera(page);
}
const colorDe = (page, css) => page.evaluate((css) => {
  const p = document.createElement("div"); p.style.color = css; document.body.appendChild(p);
  const c = getComputedStyle(p).color; p.remove(); return c;
}, css);

/* Las cinco pantallas, en el móvil más pequeño y en un iPad. En cada una: el texto y el botón enteros y dentro, los
 * puntos dicen por dónde vas, y ella no pisa el texto. */
for (const [w, h] of [[360, 640], [360, 780], [834, 1194]]) test("bienvenida: las cinco pantallas caben enteras a " + w + "x" + h, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await bienvenida(page);
  const textos = [];
  for (let paso = 0; paso < 5; paso++) {
    await expect(page.locator(".tt-hola .pt i.si")).toHaveCount(1);
    expect(await page.locator(".tt-hola .pt i").evaluateAll((l) => l.findIndex((x) => x.className === "si")), "punto encendido").toBe(paso);
    await expect(page.locator('.tt-hola .h-pro.on')).toHaveAttribute("data-e", String(paso));
    await page.waitForTimeout(600); // el texto y la escena se recolocan con un movimiento de 300 ms
    textos.push(await titulo(page).innerText());
    await expect(hola(page), "sin lector no se prometen notificaciones").not.toContainText(/otificaci|aviso/);
    const tx = await page.locator(".tt-hola .h-tx").boundingBox(), escena = await page.locator(".tt-hola .h-esc").boundingBox();
    expect(tx.y, "paso " + paso + ": el texto se mete en la escena").toBeGreaterThanOrEqual(escena.y + escena.height - 1);
    for (const b of await page.locator(".tt-hola .h-bot button").all()) {
      const r = await b.boundingBox();
      expect(r.y + r.height, "paso " + paso + ": botón cortado").toBeLessThanOrEqual(h);
      expect(r.height, "paso " + paso + ": botón pequeño").toBeGreaterThanOrEqual(44);
      expect(r.x >= 0 && r.x + r.width <= w).toBe(true);
    }
    if (paso < 4) await principal(page).click();
  }
  expect(new Set(textos).size, "cinco textos distintos").toBe(5);
  // La cuenta no se puede imponer: siempre queda la salida.
  await page.locator(".tt-hola .h-bot .gho").click();
  await expect(hola(page)).toHaveCount(0);
  await expect(page.locator(".botnav")).toBeVisible();
});

test("bienvenida: el tope que se elige es el que queda, también si vuelves atrás", async ({ page }) => {
  await bienvenida(page);
  const tope = () => page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3")).budget);
  for (let i = 0; i < 3; i++) await principal(page).click();
  for (let i = 0; i < 2; i++) await page.locator(".tt-hola .ma").click();
  await page.locator(".tt-hola .me").click();
  await expect(principal(page)).toHaveText(/750\s€/);
  await principal(page).click();
  await page.locator(".tt-hola .atr").click();
  await expect(page.locator(".tt-hola .paso b")).toHaveText(/750\s€/); // volver no lo pierde
  await principal(page).click();
  await page.locator(".tt-hola .h-bot .gho").click();
  await expect.poll(tope).toBe(750);
});

test("cuenta nueva sin sesión: tour de 4 pasos desde el +, perfil con Entrar y Crear cuenta, hoja con la letra y colores de la casa", async ({ page }) => {
  await bienvenida(page);
  for (let i = 0; i < 4; i++) await principal(page).click();
  await page.locator(".tt-hola .h-bot .gho").click();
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

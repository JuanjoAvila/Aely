import { test, expect } from "@playwright/test";
import { nubeFalsa } from "./helpers/nube-falsa.mjs";

/* PRIMER DÍA de una persona ajena (13/12/2026): alta real contra una nube simulada por red, sin estado
 * sembrado. Lo que aquí falla no lo ve `seedLoggedInDashboard`, que arranca con la cuenta ya hecha. */
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block" });

async function alta(page) {
  await page.goto("/");
  await expect(page.locator(".v4-ob-title")).toBeVisible({ timeout: 20_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await page.locator(".v4-ob-link").nth(1).click();
  await page.locator('input[type="email"]').fill("nueva@example.invalid");
  await page.locator('input[type="password"]').fill("una-clave-de-prueba-larga");
  await page.getByTestId("auth-accept").locator("input").check();
  await page.getByRole("button", { name: /^(Crear cuenta|Create account|Crea un compte)$/ }).click();
  await expect(page.getByTestId("auth-title")).toHaveCount(0);
}
async function empieza(page) {
  await page.locator(".v4-ob-skip").click();
  await page.locator(".tour-btns button").first().click({ timeout: 10_000 }); // saltar el tour
  await expect(page.locator(".tour-wrap")).toHaveCount(0);
}
const pestana = (page, tour) => page.locator('.botnav-tab[data-tour="' + tour + '"]').click();
const raiz = (page) => page.locator(".page-scroll-host");
const cuentas = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem("micartera_v3")).accounts || []).map((a) => a.ent + ":" + a.value));

test("recién creada la cuenta, la bienvenida no vuelve a pedir entrar ni crearla", async ({ page, context }) => {
  await nubeFalsa(context);
  await alta(page);
  await expect(page.locator(".v4-ob-title")).toBeVisible();
  await expect(page.locator(".v4-ob-link")).toHaveCount(0);
});

test("el primer gasto no convierte el patrimonio en 0,00 €: sigue pidiendo la primera cuenta", async ({ page, context }) => {
  await nubeFalsa(context);
  await alta(page);
  await empieza(page);
  await page.locator(".botnav-fab").click();
  for (const k of "12") await page.locator('.v4-exp-sheet .v4-keys button[aria-label="' + k + '"]').click();
  await page.locator(".v4-exp-sheet button").last().click();
  await pestana(page, "gastos");
  await expect(page.locator(".page-scroll-host .gx-root .v4-mov")).toHaveCount(1);
  await pestana(page, "inicio");
  await expect(raiz(page).getByTestId("hero-first-acc")).toBeVisible();
  await pestana(page, "cartera");
  await expect(raiz(page).getByTestId("hero-first-acc")).toBeVisible();
});

test("lo apuntado en la primera sesión aguanta cerrar la app antes de que suba a la nube", async ({ page, context }) => {
  const nube = await nubeFalsa(context);
  await alta(page);
  await empieza(page);
  await expect.poll(() => (nube.tablas.app_state || []).length).toBe(1);
  await pestana(page, "cartera");
  await raiz(page).getByTestId("cartera-mas").click();
  // Sin cobertura para escribir: el alta del efectivo se queda solo en el móvil.
  await context.route(/rest\/v1\/app_state/, (r) => (/PATCH|POST/.test(r.request().method()) ? r.abort() : r.fallback()));
  await raiz(page).getByRole("button", { name: "+ Efectivo" }).or(raiz(page).getByRole("button", { name: "+ Cash" })).click();
  await page.locator(".tabsheet input").last().fill("80");
  await page.locator(".tabsheet button").last().click();
  await expect.poll(() => cuentas(page)).toEqual(["efectivo:80"]);
  const leida = page.waitForResponse((r) => /app_state\?select=data/.test(r.url()) && r.request().method() === "GET");
  await page.reload();
  await leida;
  await page.waitForTimeout(1500); // la mezcla con la nube va después de la lectura
  expect(await cuentas(page)).toEqual(["efectivo:80"]);
});

test("la muestra de la bienvenida sale en el idioma elegido", async ({ browser }) => {
  for (const [lang, hoy, ayer] of [["en", "Today", "Yesterday"], ["ca", "Avui", "Ahir"]]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
    await nubeFalsa(context);
    await context.addInitScript((lang) => localStorage.setItem("micartera_v3", JSON.stringify({ accounts: [], investments: [], assets: [], debts: [], expenses: [], fixed: [], flows: [], oneoffs: [], goals: [], history: [0],
      onboarded: false, _dataVer: 6, settings: { lang } })), lang);
    const page = await context.newPage();
    await page.goto("/");
    await page.locator(".v4-ob-foot > button").click({ timeout: 20_000 });
    await expect(page.locator(".v4-ob .v4-mov .meta")).toHaveText([hoy, ayer]);
    await context.close();
  }
});

const plan = async (page, seg) => { await pestana(page, "plan"); await page.locator('.page-scroll-host .v4-seg-btn[data-seg="' + seg + '"]').click(); };
const estado = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3")));
const sigue = (page) => page.locator("[data-rp4-cta]").click();

test("sin cuentas, el recibo sale «Sin banco»: ni Sabadell ni ningún otro inventado", async ({ page, context }) => {
  await nubeFalsa(context);
  await alta(page);
  await empieza(page);
  await plan(page, "recibos");
  await raiz(page).getByTestId("plan-empezar").last().click();
  const hoja = page.locator(".v4-sheet");
  await hoja.locator('[data-rp4="name"]').fill("Luz");
  await sigue(page);
  const importe = hoja.locator('[data-rp4-paso="1"]');
  for (const k of "50") await importe.getByRole("button", { name: k, exact: true }).click();
  await sigue(page);
  await hoja.locator('[data-rp4-dia="20"]').click();
  await sigue(page);
  const cuenta = hoja.locator('[data-rp4-paso="3"]');
  await expect(cuenta.locator("[data-rp4-banco]")).toHaveText(/^\W*Sin banco\W*$/);
  await sigue(page);
  await expect(hoja.locator('[data-rp4-paso="4"]')).toContainText("Sin banco");
  await sigue(page);
  await expect.poll(async () => ((await estado(page)).fixed || []).map((f) => f.name + ":" + f.amount + ":" + f.account)).toEqual(["Luz:50:sin_banco"]);
  await expect(raiz(page)).toContainText("Luz");
  await expect(raiz(page)).not.toContainText("Sabadell");
});

async function deuda(page, campos) {
  await plan(page, "deudas");
  await raiz(page).locator('[data-act="debt-add"]').last().click();
  const hoja = page.getByTestId("debt-add-form");
  await hoja.locator('[data-debt-add="name"]').fill("Coche");
  for (const [k, v] of campos) {
    await hoja.locator('[data-debt-add="' + k + '"]').click();
    for (const c of v) await hoja.locator('.v4-keys button[aria-label="' + c + '"]').click();
  }
  return hoja;
}

test("una deuda a plazos sin día de cobro debe lo que se apuntó, y sin cuentas no nace en Sabadell", async ({ page, context }) => {
  await nubeFalsa(context);
  await alta(page);
  await empieza(page);
  const hoja = await deuda(page, [["value", "3000"], ["months", "30"]]);
  await page.locator('[data-act="mas-datos"]').last().click();
  await expect(hoja.locator('[data-debt-add-account="sin_banco"]')).toHaveAttribute("aria-pressed", "true");
  await expect(hoja.locator('[data-debt-add-account="sabadell"]')).toHaveCount(0);
  await hoja.locator('[data-act="hoja-guardar"]').click();
  await expect.poll(async () => ((await estado(page)).debts || []).map((d) => d.account)).toEqual(["sin_banco"]);
  await expect(raiz(page)).toContainText(/3\.?000(,00)? €/);
  await expect(raiz(page)).not.toContainText(/2\.?900/);
});

test("Tus inversiones vacía no dice que valen 0,00 €", async ({ page, context }) => {
  await nubeFalsa(context);
  await alta(page);
  await empieza(page);
  await pestana(page, "cartera");
  await raiz(page).getByTestId("cartera-mas").click();
  await raiz(page).getByRole("button", { name: "Ver todas tus inversiones" }).click();
  await expect(page.getByText("Aún no hay inversiones")).toBeVisible();
  await expect(page.locator(".v4-investments-full")).not.toContainText("VALEN AHORA");
  await expect(page.locator(".v4-investments-full")).not.toContainText("0,00 €");
});

// La deuda sin cuentas deja el patrimonio en negativo: Inicio decía -3.000 y Cartera 3.000,00 € (13/12/2026).
test("con patrimonio negativo, Cartera lleva el menos igual que Inicio", async ({ page, context }) => {
  await nubeFalsa(context);
  await alta(page);
  await empieza(page);
  const hoja = await deuda(page, [["value", "3000"], ["months", "30"]]);
  await hoja.locator('[data-act="hoja-guardar"]').click();
  await pestana(page, "cartera");
  await expect(raiz(page).locator(".cartera-hero-amt")).toHaveText(/^-3\.?000,00 €$/);
});

test("la deuda cuya 1.ª cuota cae el mes que viene enseña ese mes, no el de hoy", async ({ page, context }) => {
  await nubeFalsa(context);
  await alta(page);
  await empieza(page);
  const hoja = await deuda(page, [["value", "3000"], ["months", "30"]]);
  await hoja.locator('[data-act="hoja-guardar"]').click();
  const fila = raiz(page).locator("[data-debt-id]");
  const meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const hoy = Number(new Intl.DateTimeFormat("en", { timeZone: "Europe/Madrid", month: "numeric" }).format(new Date())) - 1;
  await expect(fila).toContainText(new RegExp("01\\s*" + meses[(hoy + 1) % 12], "i"));
});

test("cerrar sesión y volver a entrar en el mismo móvil no pierde nada", async ({ page, context }) => {
  const nube = await nubeFalsa(context);
  await alta(page);
  await empieza(page);
  const hoja = await deuda(page, [["value", "3000"], ["months", "30"]]);
  await hoja.locator('[data-act="hoja-guardar"]').click();
  const deudas = async () => ((await estado(page)).debts || []).map((d) => d.name + ":" + d.value + ":" + d.account);
  await expect.poll(deudas).toEqual(["Coche:3000:sin_banco"]);
  await expect.poll(() => JSON.stringify(nube.tablas.app_state || [])).toContain("Coche");
  await pestana(page, "inicio");
  await raiz(page).locator(".v4-avatar").first().click();
  await page.getByRole("button", { name: /Ajustes/ }).first().click();
  await page.locator("button:visible", { hasText: "Tu cuenta" }).last().click();
  await page.locator("button:visible", { hasText: "Cerrar sesión" }).last().click();
  await page.locator(".tabsheet button", { hasText: "Cerrar sesión" }).click();
  const sesiones = () => page.evaluate(() => Object.keys(localStorage).filter((k) => /auth-token$/.test(k)).length);
  await expect.poll(sesiones).toBe(0);
  await page.waitForTimeout(1500); // Ajustes se cierra con un Atrás del historial: recargar a la vez lo corta
  await page.reload();
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  expect(await deudas()).toEqual(["Coche:3000:sin_banco"]);
  await raiz(page).locator(".v4-avatar").first().click();
  await page.locator('[data-act="perfil-entrar"]').click();
  await page.locator('input[type="email"]').fill("nueva@example.invalid");
  await page.locator('input[type="password"]').fill("una-clave-de-prueba-larga");
  await page.locator('input[type="password"] ~ button').first().click();
  await expect.poll(sesiones).toBe(1);
  await page.waitForTimeout(2500); // la mezcla con la nube va después de entrar
  expect(await deudas()).toEqual(["Coche:3000:sin_banco"]);
  expect(nube.tablas.app_state.length).toBe(1);
});

test("en inglés y catalán, la cuenta «Familia» de la deuda sale traducida", async ({ browser }) => {
  for (const [lang, txt] of [["en", "Family"], ["ca", "Família"]]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
    await nubeFalsa(context);
    await context.addInitScript((lang) => { if (!localStorage.getItem("micartera_v3")) localStorage.setItem("micartera_v3", JSON.stringify({ accounts: [], investments: [], assets: [], debts: [], expenses: [], fixed: [], flows: [], oneoffs: [], goals: [], history: [0],
      onboarded: false, _dataVer: 6, settings: { lang } })); }, lang);
    const page = await context.newPage();
    await alta(page);
    await empieza(page);
    const hoja = await deuda(page, [["value", "3000"]]);
    await page.locator('[data-act="mas-datos"]').last().click();
    await expect(hoja.locator('[data-debt-add-account="familia"]')).toHaveText(txt);
    await context.close();
  }
});

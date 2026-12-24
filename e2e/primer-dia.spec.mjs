import { test, expect } from "@playwright/test";
import { nubeFalsa } from "./helpers/nube-falsa.mjs";

/* PRIMER DÍA de una persona ajena (13/12/2026): alta real contra una nube simulada por red, sin estado
 * sembrado. Lo que aquí falla no lo ve `seedLoggedInDashboard`, que arranca con la cuenta ya hecha. */
// La base comprueba textos y meses en castellano. Fijar el idioma del dispositivo
// para esas aserciones. Los recorridos multilingües cambian el locale en su grupo.
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block", locale: "es-ES" });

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
  await expect(page.locator(".v4-investments-full")).not.toContainText("Valen ahora");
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

// Un mismo recorrido en los tres idiomas. Salvo al probar la detección, fijamos la
// preferencia antes del alta para poder distinguir fallos de idioma y de pantalla.
const bienvenidas = { es: "Te damos la bienvenida", en: "Welcome", ca: "Et donem la benvinguda" };
function enMovil(caso, prueba) {
  for (const [lg, locale] of Object.entries({ es: "es-ES", en: "en-GB", ca: "ca-ES" })) {
    test.describe(caso + " · " + lg, () => {
      test.use({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, locale });
      test("alta", async ({ page, context }) => {
        const nube = await nubeFalsa(context);
        await prueba(page, lg, nube);
      });
    });
  }
}
async function captura(page, punto, lg) {
  const fase = process.env.PD_CAPTURAS;
  if (!["antes", "despues"].includes(fase)) return;
  // El carrusel de pestañas se desplaza por JS, incluso cuando Playwright
  // desactiva las animaciones CSS. No fotografiar el paso entre dos pestañas.
  await page.waitForTimeout(600);
  await page.locator(".toast").last().waitFor({ state: "hidden" });
  await page.evaluate(() => document.fonts.ready.then(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))));
  await page.screenshot({ path: "pruebas-primer-dia/" + fase + "/" + punto + "-" + lg + ".png",
    animations: "disabled", scale: "css", mask: [page.locator('input:is([type="email"],[type="password"]):visible')] });
}
async function idiomaGuardado(page, lg) {
  await page.addInitScript((lang) => {
    if (!localStorage.getItem("micartera_v3")) localStorage.setItem("micartera_v3", JSON.stringify({
      accounts: [], investments: [], assets: [], debts: [], expenses: [], fixed: [], flows: [], oneoffs: [], goals: [],
      history: [0], onboarded: false, _dataVer: 6, settings: { lang }
    }));
  }, lg);
}
async function bienvenida(page) {
  await page.goto("/");
  await expect(page.locator(".v4-ob-title")).toBeVisible({ timeout: 20_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
}
async function primerDia(page, lg) {
  await idiomaGuardado(page, lg);
  await alta(page);
  await expect(page.locator(".v4-ob-title")).toHaveText(bienvenidas[lg]);
  await empieza(page);
}

enMovil("PD1 · idioma del móvil sin preferencias", async (page, lg) => {
  await bienvenida(page);
  await captura(page, "01-idioma", lg);
  await expect(page.locator(".v4-ob-title")).toHaveText(bienvenidas[lg]);
  await expect(page.locator("html")).toHaveAttribute("lang", lg);
  await page.locator(".v4-ob-link").nth(1).click();
  await expect(page.getByTestId("auth-title")).toBeVisible();
  await page.reload();
  await expect(page.locator(".v4-ob-title")).toHaveText(bienvenidas[lg]);
  await alta(page);
  await expect(page.locator(".v4-ob-title")).toHaveText(bienvenidas[lg]);
});

test.describe("PD1 · el móvil no sustituye la elección", () => {
  test.use({ locale: "en-US" });
  for (const lg of ["es", "ca"]) test("se conserva " + lg, async ({ page, context }) => {
    await nubeFalsa(context);
    await idiomaGuardado(page, lg);
    await bienvenida(page);
    await expect(page.locator(".v4-ob-title")).toHaveText(bienvenidas[lg]);
    await expect(page.locator("html")).toHaveAttribute("lang", lg);
  });
});

test.describe("PD1 · idioma no disponible", () => {
  test.use({ locale: "fr-FR" });
  test("respaldo en español", async ({ page, context }) => {
    await nubeFalsa(context);
    await bienvenida(page);
    await expect(page.locator(".v4-ob-title")).toHaveText(bienvenidas.es);
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
  });
});

test.describe("PD1 · la primera descarga del idioma se corta", () => {
  test.use({ locale: "ca-ES" });
  test("conserva la preferencia y recupera el catalán al volver la red", async ({ page, context }) => {
    await nubeFalsa(context);
    const paquete = /\/i18n\/ca\.json(?:\?|$)/;
    let intentos = 0;
    await page.route(paquete, (r) => { intentos++; return r.abort(); });
    await bienvenida(page);
    await expect(page.locator(".v4-ob-title")).toHaveText(bienvenidas.es);
    expect(intentos).toBeGreaterThan(0);
    expect((await estado(page)).settings.lang).toBe("ca");
    await page.unroute(paquete);
    await context.setOffline(true);
    await context.setOffline(false);
    await expect(page.locator(".v4-ob-title")).toHaveText(bienvenidas.ca);
    await expect(page.locator("html")).toHaveAttribute("lang", "ca");
  });
});

const abrirManual = (page) => raiz(page).getByTestId("account-add-manual");
async function cuentaManual(page, banco, saldo) {
  await abrirManual(page).click();
  const hoja = page.getByTestId("manual-account");
  await expect(hoja.getByRole("combobox")).toHaveValue("");
  await expect(hoja.locator('[data-act="manual-save"]')).toBeDisabled();
  await hoja.getByRole("combobox").selectOption(banco);
  await hoja.locator('input[inputmode="decimal"]').fill(saldo);
  return hoja;
}
async function dobleToque(boton) {
  await expect(boton).toBeEnabled();
  await boton.evaluate((b) => { b.click(); b.click(); });
}

enMovil("PD2 · primera cuenta sin conexión bancaria", async (page, lg) => {
  await primerDia(page, lg);
  await pestana(page, "cartera");
  await expect(raiz(page).getByTestId("hero-first-acc")).toBeVisible();
  await captura(page, "02-cartera", lg);
  await expect(abrirManual(page)).toHaveText({ es: "Añadir cuenta a mano", en: "Add account by hand", ca: "Afegeix un compte a mà" }[lg]);
  const hoja = await cuentaManual(page, "ing", "500,25");
  await captura(page, "02-saldo", lg);
  await dobleToque(hoja.locator('[data-act="manual-save"]'));
  await expect(hoja).toHaveCount(0);
  await expect(raiz(page).locator("[data-account-id]")).toHaveCount(1);
  await expect(raiz(page).locator("[data-account-id]")).toContainText(/ING.*500[,.]25/);
  const { accounts, hasBankLink } = await estado(page);
  expect(accounts).toHaveLength(1);
  expect(accounts[0]).toMatchObject({ ent: "ing", value: 500.25 });
  expect(accounts[0].bankIban || accounts[0].bankUid || hasBankLink).toBeFalsy();
});

test("PD2 · rechaza importes parciales, permite saldo cero y no duplica el banco", async ({ page, context }) => {
  await nubeFalsa(context);
  await primerDia(page, "es");
  await pestana(page, "cartera");
  const hoja = await cuentaManual(page, "ing", "1a");
  const guardar = hoja.locator('[data-act="manual-save"]');
  for (const valor of ["1a", "1,23.4", "1,234", "", "1e3"]) {
    await hoja.locator('input[inputmode="decimal"]').fill(valor);
    await expect(guardar).toBeDisabled();
  }
  await hoja.locator('input[inputmode="decimal"]').fill("0");
  await guardar.click();
  await expect.poll(() => cuentas(page)).toEqual(["ing:0"]);
  await expect(hoja).toHaveCount(0);
  await abrirManual(page).click();
  await expect(hoja.locator('option[value="ing"]:not(:disabled)')).toHaveCount(0);
  await hoja.locator('[data-act="manual-cancel"]').click();
  await expect(hoja).toHaveCount(0);
  expect(await cuentas(page)).toEqual(["ing:0"]);
});

test("PD2 · guardar sin red después del primer gasto conserva el saldo al reabrir", async ({ page, context }) => {
  const nube = await nubeFalsa(context);
  await primerDia(page, "es");
  await expect.poll(() => nube.tablas.app_state?.length).toBe(1);
  await page.locator(".botnav-fab").click();
  for (const k of "12") await page.locator('.v4-exp-sheet .v4-keys button[aria-label="' + k + '"]').click();
  await page.locator(".v4-exp-sheet button").last().click();
  await pestana(page, "cartera");
  await context.route(/rest\/v1\/app_state/, (r) => /PATCH|POST/.test(r.request().method()) ? r.abort() : r.fallback());
  await context.setOffline(true);
  const hoja = await cuentaManual(page, "ing", "-20,50");
  await hoja.locator("input[maxlength]").fill("Diaria");
  await hoja.locator('[data-act="manual-save"]').click();
  const fila = raiz(page).locator("[data-account-id]");
  await expect(fila).toContainText(/Diaria.*-20,50/);
  await expect.poll(async () => (await estado(page)).accounts?.[0]?.name).toBe("Diaria");
  // Cada hoja cerrada devuelve su entrada de historial. Si ese atrás llega durante la recarga,
  // Chromium la cancela (net::ERR_ABORTED en las betas del 20 y el 21/12). Igual que en FIN28.
  await expect.poll(() => page.evaluate(() => ({
    capas: _mcBackStack.length, pendiente: _mcIgnorePop || _mcBackScheduled, entrada: !!history.state?.mcBack,
  }))).toEqual({ capas: 0, pendiente: false, entrada: false });
  await context.setOffline(false);
  const leida = page.waitForResponse((r) => /app_state\?select=data/.test(r.url()) && r.request().method() === "GET");
  await page.reload();
  await leida;
  await pestana(page, "cartera");
  await expect(fila).toHaveCount(1);
  await expect(fila).toContainText(/Diaria.*-20,50/);
});

async function primerRecibo(page) {
  await plan(page, "recibos");
  await raiz(page).getByTestId("plan-empezar").last().click();
  const hoja = page.locator(".v4-sheet");
  await hoja.locator('[data-rp4="name"]').fill("Luz");
  await sigue(page);
  for (const k of "50") await hoja.locator('[data-rp4-paso="1"]').getByRole("button", { name: k, exact: true }).click();
  await sigue(page);
  await hoja.locator('[data-rp4-dia="20"]').click();
  await sigue(page);
  await sigue(page);
  await sigue(page);
  await expect.poll(() => bancosRecibos(page)).toEqual(["sin_banco"]);
  await expect(hoja.locator("[data-rp4-cta]")).toHaveCount(0);
}
const bancosRecibos = async (page) => (await estado(page)).fixed.map((f) => f.account);
const propuesta = (page) => raiz(page).getByTestId("bills-unassigned");
async function revisarRecibos(page, lg) {
  await expect(propuesta(page)).toBeVisible();
  await propuesta(page).getByRole("button").click();
  const hoja = page.getByTestId("bills-to-account");
  await expect(hoja).toBeVisible();
  await expect(hoja).toContainText("ING");
  await expect(hoja).toContainText("Luz");
  await expect(hoja).toContainText(/50([,.]00)?\s*€/);
  await expect(hoja).toContainText({ es: "Sin banco", en: "No bank", ca: "Sense banc" }[lg]);
  expect(await bancosRecibos(page)).toEqual(["sin_banco"]);
  return hoja;
}

enMovil("PD3 · llega la primera cuenta, revisión y confirmación de los recibos", async (page, lg, nube) => {
  await primerDia(page, lg);
  await primerRecibo(page);
  // El otro móvil añade la primera cuenta. Hacerla llegar por la lectura normal
  // permite comprobar también la oferta sin depender del alta manual en este móvil.
  const datos = () => nube.tablas.app_state?.[0]?.data;
  await expect.poll(() => datos()?.fixed?.[0]?.account).toBe("sin_banco");
  datos().accounts = [{ id: "cta-1", ent: "ing", name: "ING", role: "ambos", value: 500 }];
  datos()._savedAt = Date.now() + 1;
  const leida = page.waitForResponse((r) => /app_state\?select=data/.test(r.url()) && r.request().method() === "GET");
  await page.reload();
  await leida;
  await expect.poll(() => cuentas(page)).toEqual(["ing:500"]);
  await pestana(page, "cartera");
  await expect(raiz(page).locator("[data-account-id]")).toContainText("ING");
  await captura(page, "03-recibos", lg);
  const hoja = await revisarRecibos(page, lg);
  await captura(page, "03-revision", lg);
  await hoja.locator('[data-act="bills-cancel"]').click();
  await expect(hoja).toHaveCount(0);
  expect(await bancosRecibos(page)).toEqual(["sin_banco"]);
  await revisarRecibos(page, lg);
  await dobleToque(hoja.locator('[data-act="bills-apply"]'));
  await expect.poll(() => bancosRecibos(page)).toEqual(["ing"]);
  await expect(propuesta(page)).toHaveCount(0);
  await expect.poll(() => datos()?.fixed?.[0]?.account).toBe("ing");
});

test("PD3 · primera cuenta a mano, dos bancos y ningún cambio sin confirmar", async ({ page, context }) => {
  const nube = await nubeFalsa(context);
  // Sin cartera sembrada: comprobar la misma primera sesión al volver a abrir.
  await alta(page);
  await empieza(page);
  await primerRecibo(page);
  await pestana(page, "cartera");
  const primera = await cuentaManual(page, "ing", "500");
  // El nombre lo elige la persona y puede no tener espacios. Deben caber
  // el destino y el botón de confirmación incluso al usar el máximo.
  const nombre = "A".repeat(60);
  await primera.locator("input[maxlength]").fill(nombre);
  await primera.locator('[data-act="manual-save"]').click();
  await expect(primera).toHaveCount(0);
  const hoja = await revisarRecibos(page, "es");
  await expect(hoja).toContainText(nombre);
  for (const zona of [propuesta(page), hoja, hoja.locator('[data-act="bills-apply"]')]) {
    await expect.soft(zona).toBeVisible();
    expect.soft(await zona.evaluate((n) => n.scrollWidth - n.clientWidth)).toBeLessThanOrEqual(1);
  }
  await hoja.locator('[data-act="bills-cancel"]').click();
  await expect(hoja).toHaveCount(0);
  const otra = await cuentaManual(page, "bbva", "200");
  await otra.locator('[data-act="manual-save"]').click();
  await expect.poll(() => cuentas(page)).toEqual(["ing:500", "bbva:200"]);
  await expect(propuesta(page)).toHaveCount(0);
  expect(await bancosRecibos(page)).toEqual(["sin_banco"]);
  await expect.poll(() => nube.tablas.app_state[0].data.accounts.length).toBe(2);
  await page.reload();
  await pestana(page, "cartera");
  await expect(raiz(page).locator("[data-account-id]")).toHaveCount(2);
  expect(await cuentas(page)).toEqual(["ing:500", "bbva:200"]);
  expect(await bancosRecibos(page)).toEqual(["sin_banco"]);
  await expect(propuesta(page)).toHaveCount(0);
});

test("PD3 · la primera cuenta diaria sigue siendo diaria al aceptar recibos", async ({ page, context }) => {
  const nube = await nubeFalsa(context);
  await alta(page);
  await empieza(page);
  await primerRecibo(page);
  const datos = () => nube.tablas.app_state?.[0]?.data;
  await expect.poll(() => datos()?.fixed?.[0]?.account).toBe("sin_banco");
  datos().fixed[0].day = 1;
  datos().accounts = [{ id: "cta-1", ent: "ing", name: "ING", role: "diario", spendFrom: true, value: 500 }];
  datos()._savedAt = Date.now() + 1;
  await page.reload();
  await expect.poll(() => cuentas(page)).toEqual(["ing:500"]);
  await pestana(page, "cartera");
  const hoja = await revisarRecibos(page, "es");
  await expect(hoja).toContainText("Esta cuenta se usará para recibos");
  expect((await estado(page)).accounts[0].role).toBe("diario");
  await hoja.locator('[data-act="bills-apply"]').click();
  await expect.poll(() => bancosRecibos(page)).toEqual(["ing"]);
  expect((await estado(page)).accounts[0]).toMatchObject({ role: "ambos", spendFrom: true });
  await expect(raiz(page).locator("[data-account-id]")).toContainText(/500,00/);
});

test("PD3 · seleccionar solo un recibo en la primera cuenta vinculada conserva saldo y deuda", async ({ page, context }) => {
  const nube = await nubeFalsa(context);
  await primerDia(page, "es");
  await primerRecibo(page);
  await expect.poll(() => nube.tablas.app_state?.[0]?.data?.fixed?.[0]?.account).toBe("sin_banco");
  const remoto = nube.tablas.app_state[0].data;
  remoto.obAccounts = [{ key: "cuenta-1", ent: "ing", name: "Diaria", cur: "EUR", value: 500 }];
  remoto.fixed[0].day = 1;
  remoto.fixed.push({ id: "f2", name: "Agua", amount: 25, freq: "mes", day: 18, account: "sin_banco" },
    { id: "f3", name: "Red", amount: 20, freq: "mes", day: 19, account: "bbva" });
  remoto.debts = [{ id: "d1", name: "Coche", value: 3000, monthly: 100, account: "sin_banco" }];
  remoto._savedAt = Date.now() + 1;
  await page.reload();
  await expect.poll(async () => (await estado(page)).obAccounts?.length).toBe(1);
  await pestana(page, "cartera");
  await expect(raiz(page).locator("[data-ob-key]")).toContainText(/500,00/);
  await propuesta(page).getByRole("button").click();
  const hoja = page.getByTestId("bills-to-account");
  await expect(hoja.getByRole("checkbox")).toHaveCount(2);
  await expect(hoja).not.toContainText(/Red|Coche/);
  await hoja.getByRole("checkbox", { name: /Agua/ }).uncheck();
  await hoja.getByRole("checkbox", { name: /Luz/ }).uncheck();
  await expect(hoja.locator('[data-act="bills-apply"]')).toBeDisabled();
  await hoja.getByRole("checkbox", { name: /Luz/ }).check();
  await hoja.locator('[data-act="bills-apply"]').click();
  await expect(hoja).toHaveCount(0);
  await expect.poll(() => bancosRecibos(page)).toEqual(["ing", "sin_banco", "bbva"]);
  await expect(raiz(page).locator("[data-account-id]")).toContainText(/500,00/);
  expect((await estado(page)).debts[0].account).toBe("sin_banco");
  await expect.poll(() => nube.tablas.app_state[0].data.fixed.find((f) => f.name === "Luz")?.account).toBe("ing");
  await page.reload();
  await pestana(page, "cartera");
  await expect(raiz(page).locator("[data-account-id]")).toContainText(/500,00/);
  expect(await bancosRecibos(page)).toEqual(["ing", "sin_banco", "bbva"]);
});

test("PD3 · la revisión usa el cargo del mes, el día excepcional y el plazo del seguro", async ({ page, context }) => {
  const nube = await nubeFalsa(context);
  const ahora = new Date(), fecha = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() - 1, 15, 12));
  await page.clock.install({ time: fecha });
  await alta(page);
  await empieza(page);
  await primerRecibo(page);
  await expect.poll(() => nube.tablas.app_state?.[0]?.data?.fixed?.[0]?.account).toBe("sin_banco");
  const remoto = nube.tablas.app_state[0].data;
  const m = fecha.getUTCMonth() + 1, ym = fecha.getUTCFullYear() * 12 + m;
  remoto.accounts = [{ id: "cta-1", ent: "ing", name: "ING", role: "ambos", value: 500 }];
  remoto.fixed[0].soloMes = { [ym]: { day: 16, amt: 42.55 } };
  const schedule = [{ m, day: 17, amt: 170 }, { m: m % 12 + 1, day: 4, amt: 130 }];
  remoto.fixed.push({ id: "f2", name: "Seguro", freq: "año", amount: 300, account: "sin_banco", schedule });
  remoto._savedAt = await page.evaluate(() => Date.now() + 1);
  await page.reload();
  await expect.poll(() => cuentas(page)).toEqual(["ing:500"]);
  await pestana(page, "cartera");
  await propuesta(page).getByRole("button").click();
  const hoja = page.getByTestId("bills-to-account");
  await expect(hoja.getByRole("checkbox")).toHaveCount(2);
  await expect.soft(hoja.getByRole("checkbox", { name: /Luz/ })).toHaveAccessibleName(/día 16.*42,55/);
  await expect.soft(hoja.getByRole("checkbox", { name: /Seguro/ })).toHaveAccessibleName(/día 17.*170,00/);
  expect(await bancosRecibos(page)).toEqual(["sin_banco", "sin_banco"]);
  await hoja.locator('[data-act="bills-apply"]').click();
  await expect.poll(() => bancosRecibos(page)).toEqual(["ing", "ing"]);
  await expect(raiz(page).locator("[data-account-id]")).toContainText(/500,00/);
  const { fixed } = await estado(page);
  expect(fixed[0].soloMes[ym]).toMatchObject({ day: 16, amt: 42.55 });
  expect(fixed[1].schedule).toEqual(schedule);
});

// Día 15 en Madrid, sin adelantar el reloj más allá de la sesión simulada.
async function diaQuince(page) {
  const ahora = new Date();
  // Date.now debe avanzar: el arranque retira la pantalla de carga por tiempo transcurrido.
  await page.clock.install({ time: new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() - (ahora.getUTCDate() < 15 ? 1 : 0), 15, 12)) });
}

enMovil("PD4 · cuota de este mes antes de guardar", async (page, lg) => {
  await diaQuince(page);
  await primerDia(page, lg);
  const hoja = await deuda(page, [["value", "3000"], ["months", "30"], ["day", "5"]]);
  await hoja.locator('[data-act="hoja-guardar"]').scrollIntoViewIfNeeded();
  await captura(page, "04-deuda", lg);
  await expect.soft(hoja.getByTestId("debt-this-month")).toContainText({
    es: "la cuota de este mes", en: "this month's instalment", ca: "la quota d’aquest mes"
  }[lg]);
  await hoja.locator('[data-act="hoja-guardar"]').click();
  // La fila da la cuota. La cabecera indica el saldo pendiente.
  await expect(raiz(page).locator("[data-debt-id]")).toContainText(/100[.,]00\s*€/);
  await expect(raiz(page).getByTestId("debts-debes")).toContainText(/2[.,\s]?900\b/);
  await captura(page, "04-pendiente", lg);
});

for (const [dia, aviso, importe] of [["15", true, /2\.?900/], ["16", false, /3\.?000/]]) {
  test("PD4 · hoy es 15, cobro el " + dia, async ({ page, context }) => {
    await nubeFalsa(context);
    await diaQuince(page);
    await primerDia(page, "es");
    const hoja = await deuda(page, [["value", "3000"], ["months", "30"]]);
    await expect(hoja.getByTestId("debt-this-month")).toHaveCount(0);
    await hoja.locator('[data-debt-add="day"]').click();
    for (const c of dia) await hoja.locator('.v4-keys button[aria-label="' + c + '"]').click();
    await expect(hoja.getByTestId("debt-this-month")).toHaveCount(aviso ? 1 : 0);
    await hoja.locator('[data-act="hoja-guardar"]').click();
    await expect(raiz(page).getByTestId("debts-debes")).toContainText(importe);
  });
}

test("PD4 · cuota mensual sin plazo no descuenta un pago al darla de alta", async ({ page, context }) => {
  await nubeFalsa(context);
  await diaQuince(page);
  await primerDia(page, "es");
  const hoja = await deuda(page, [["value", "3000"], ["monthly", "100"], ["day", "5"]]);
  await expect(hoja.getByTestId("debt-this-month")).toHaveCount(0);
  await hoja.locator('[data-act="hoja-guardar"]').click();
  await expect(raiz(page).getByTestId("debts-debes")).toContainText(/3\.?000/);
});

async function compra(page, concepto) {
  await page.locator(".botnav-fab").click();
  const hoja = page.locator(".v4-exp-sheet");
  for (const k of "12") await hoja.locator('.v4-keys button[aria-label="' + k + '"]').click();
  if (concepto) {
    await hoja.locator(".v4-ficha-concept").fill(concepto);
    await hoja.locator(".v4-ficha-concept").blur();
  }
  await hoja.locator("button").last().click();
  await expect(hoja).toHaveCount(0);
}

enMovil("PD5 · gasto sin concepto y gasto con concepto", async (page, lg) => {
  await primerDia(page, lg);
  await compra(page);
  await pestana(page, "gastos");
  const filas = raiz(page).locator(".gx-root .v4-mov");
  const cat = { es: "Supermercado", en: "Groceries", ca: "Supermercat" }[lg];
  await expect(filas).toHaveCount(1);
  await expect(filas.locator(".nm-title")).toHaveText(cat);
  await filas.scrollIntoViewIfNeeded();
  await captura(page, "05-gasto", lg);
  await expect(filas.getByText(cat, { exact: true })).toHaveCount(1);
  await expect(filas.locator(".nm-sub")).toHaveCount(0);
  await compra(page, "Pan");
  await expect(filas).toHaveCount(2);
  const con = filas.filter({ hasText: "Pan" });
  await expect(con.locator(".nm-title")).toHaveText("Pan");
  await expect(con.locator(".nm-cat")).toHaveText(cat);
  const sin = filas.filter({ has: page.locator(".nm-title", { hasText: cat }) });
  await expect(sin).toHaveAccessibleName(new RegExp(cat));
  await expect(sin).not.toHaveAccessibleName(new RegExp(cat + ".*" + cat));
});

enMovil("PD6 · dos Intro en la contraseña, una sola entrada", async (page, lg, nube) => {
  await idiomaGuardado(page, lg);
  await bienvenida(page);
  await page.locator(".v4-ob-link").first().click();
  await expect(page.getByTestId("auth-title")).toBeVisible();
  const id = crypto.randomUUID(), email = id + "@example.invalid", clave = crypto.randomUUID();
  nube.usuarios.set(email, { id, email, clave });
  const peticiones = [];
  let soltar;
  const enEspera = new Promise((ok) => { soltar = ok; });
  await page.context().route(/\/auth\/v1\/token\?grant_type=password/, async (r) => {
    if (r.request().method() === "POST") {
      peticiones.push(r.request().method());
      await enEspera;
    }
    await r.fallback();
  });
  const campo = page.locator('input[autocomplete="current-password"]');
  await page.locator('input[type="email"]').fill(email);
  await campo.fill(clave);
  try {
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect.poll(() => peticiones.length, { timeout: 3000 }).toBe(1);
  } finally {
    await captura(page, "06-entrada", lg);
    soltar();
  }
  await expect(page.getByTestId("auth-title")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => /auth-token$/.test(k)).length)).toBe(1);
  expect(peticiones).toEqual(["POST"]);
});

test("PD6 · Intro respeta el consentimiento y la composición del teclado", async ({ page, context }) => {
  const nube = await nubeFalsa(context);
  await bienvenida(page);
  await page.locator(".v4-ob-link").nth(1).click();
  const campo = page.locator('input[autocomplete="new-password"]');
  await page.locator('input[type="email"]').fill(crypto.randomUUID() + "@example.invalid");
  await campo.fill(crypto.randomUUID());
  let altas = 0;
  page.on("request", (r) => { if (/\/auth\/v1\/signup/.test(r.url()) && r.method() === "POST") altas++; });
  await campo.press("Enter");
  await expect(page.getByTestId("auth-accept").locator("input")).not.toBeChecked();
  await page.getByTestId("auth-accept").locator("input").check();
  await campo.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await campo.dispatchEvent("keydown", { key: "Enter", repeat: true });
  await expect(page.locator('button:visible').filter({ hasText: /^(Crear cuenta|Create account|Crea un compte)$/ }).last()).toBeEnabled();
  expect(altas).toBe(0);
  await campo.press("Enter");
  await expect(page.getByTestId("auth-title")).toHaveCount(0);
  expect(altas).toBe(1);
  expect(nube.usuarios.size).toBe(1);
});

test("PD6 · tras un error se puede corregir y reintentar", async ({ page, context }) => {
  const nube = await nubeFalsa(context);
  await bienvenida(page);
  await page.locator(".v4-ob-link").first().click();
  const id = crypto.randomUUID(), email = id + "@example.invalid", clave = crypto.randomUUID();
  nube.usuarios.set(email, { id, email, clave });
  const campo = page.locator('input[autocomplete="current-password"]');
  await page.locator('input[type="email"]').fill(email);
  await campo.fill(crypto.randomUUID());
  const error = page.waitForResponse((r) => /\/auth\/v1\/token/.test(r.url()) && r.status() === 400);
  await campo.press("Enter");
  await error;
  await expect(page.locator('input[type="password"] ~ button').first()).toBeEnabled();
  await campo.fill(clave);
  await campo.press("Enter");
  await expect(page.getByTestId("auth-title")).toHaveCount(0);
});

enMovil("PD7 · terminología de inversiones en la lista y la ficha", async (page, lg) => {
  await primerDia(page, lg);
  await pestana(page, "cartera");
  await raiz(page).getByTestId("cartera-mas").click();
  await raiz(page).getByRole("button", { name: { es: "Ver todas tus inversiones", en: "See all your investments", ca: "Mostra totes les inversions" }[lg] }).click();
  const pantalla = page.locator(".v4-investments-full");
  const vacio = pantalla.locator("[data-inv-empty]");
  await expect(vacio).toBeVisible();
  await captura(page, "07-inversiones", lg);
  const termino = lg === "es" ? "bróker" : "broker";
  await expect.soft(vacio.locator(".ph")).toContainText(termino);
  const boton = vacio.locator('[data-act="inv-add"]');
  await expect.soft(boton).toContainText(termino);
  await boton.click();
  const ficha = pantalla.locator("[data-inv-manual-add]");
  await expect(ficha).toBeVisible();
  await captura(page, "07-posicion", lg);
  await expect(ficha.locator("label").first()).toContainText(lg === "es" ? "Bróker" : "Broker");
});

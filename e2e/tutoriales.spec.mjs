/* Ajustes → Tutoriales (24/12/2026). La guía lleva de la mano por la app, y lo que no puede pasar nunca es que lo que
 * enseña se quede guardado: ni un gasto, ni un banco, ni una petición. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard } from "./fixtures.mjs";

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 780 }, serviceWorkers: "block", locale: "es-ES" });

// Fichero largo: cada prueba monta su estado, así que se reparten entre los workers (E2E_PARALELOS).
test.describe.configure({ mode: "parallel" });

const boc = (page) => page.locator(".tt .boc");
// Mientras ella cambia de sitio, los toques no pasan de paso: se espera a que llegue, como quien lee.
const sigue = async (page) => { await page.waitForTimeout(1200); await boc(page).getByRole("button", { name: /^(Siguiente|Listo)$/ }).click(); };
const tarjeta = (page, id) => page.locator('.tt [data-tu="' + id + '"]');
// Lo que no puede cambiar: el estado entero (solo se quitan los sellos de hora y de sincronía) y los gastos.
const datos = (page) => page.evaluate(() => { const s = JSON.parse(localStorage.getItem("micartera_v3")); for (const k of ["_savedAt", "lastSync", "lastBackup", "_stateSync", "_goalSync", "_planSync"]) delete s[k];
  return JSON.stringify([s, localStorage.getItem("micartera_v3_exp")]); });
const aro = async (page) => { await page.waitForTimeout(1200); const a = await page.locator(".tt .aro").first().boundingBox(); return [a.x + a.width / 2, a.y + a.height / 2]; };
// Toca lo que señala el aro, como quien obedece.
const toca = async (page) => page.mouse.click(...await aro(page));
const dice = (page, x) => expect(boc(page)).toContainText(x, { timeout: 10_000 });
// Las pantallas de prueba cuelgan del body: al acabar no puede quedar ninguna, ni una entrada de más para el botón Atrás.
const limpio = async (page) => { await page.waitForTimeout(600); await expect(page.locator('.tt-plan, .tt-recibo, [data-screen="bills-home"], [data-sheet="recibo-pasos"], [data-testid="llega-banco"]')).toHaveCount(0); };
const hechos = (page) => page.evaluate(() => localStorage.getItem("micartera_tut_hechos"));
// Un lector de pantalla puede pulsar el botón por debajo de la guía: con la nube puesta, ni guarda ni sube.
async function vigila(page) {
  const nube = () => page.evaluate(() => JSON.stringify([window.__e2eCloudRows.expenses || [], window.__e2eStateWrites || 0]));
  expect(await page.evaluate(() => cloud.enabled()), "con la nube puesta").toBe(true);
  // La app recién abierta sube lo suyo y hace la copia del día: se empieza a contar cuando ha terminado.
  await expect.poll(() => page.evaluate(() => !!JSON.parse(localStorage.getItem("micartera_v3")).lastBackup), { timeout: 20_000 }).toBe(true);
  await expect(async () => { const a = await nube(); await page.waitForTimeout(1500); expect(await nube()).toBe(a); }).toPass({ timeout: 20_000 });
  const antes = await datos(page), subido = await nube(), subidas = [];
  page.on("request", (r) => { if (r.method() !== "GET") subidas.push(r.method() + " " + r.url()); });
  return async () => {
    await page.waitForTimeout(800);
    expect(await datos(page), "no guarda").toBe(antes);
    expect(await nube(), "ni sube").toBe(subido);
    expect(subidas, "ni pide nada al servidor").toEqual([]);
  };
}
async function seccion(page) {
  await seedLoggedInDashboard(page);
  await page.goto("/");
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await expect(page.locator(".tt-hola")).toHaveCount(0); // a quien ya usa la app no le sale la primera apertura
  await page.locator(".v4-avatar:visible").first().click();
  await page.getByRole("button", { name: /Ajustes/ }).first().click();
  await page.locator(".settings-push.open input").first().fill("tutoriales");
  expect(await page.evaluate(() => performance.getEntriesByType("resource").some((r) => /tutoriales\.js/.test(r.name))), "no se baja hasta pedirlo").toBe(false);
  await page.locator(".settings-push.open").getByText("Tutoriales", { exact: true }).click();
  await expect(tarjeta(page, "banco")).toBeVisible();
}

test("Conecta tu banco: se hace tocando lo que señala y no conecta ni cambia nada", async ({ page }) => {
  await seccion(page);
  const antes = await datos(page), llamadas = [];
  page.on("request", (r) => { if (/\/functions\/v1\//.test(r.url())) llamadas.push(r.url()); });
  await tarjeta(page, "banco").click();
  await expect(boc(page)).toContainText("entra con tu cuenta");
  // Tocar lo señalado es seguir: el sitio lo dice su aro, no el botón de la hoja de prueba.
  for (const dice of ["toca Conectar", "Elige tu banco", "Da permiso", "Toca la flecha", "han entrado solos"]) {
    await page.waitForTimeout(900);
    const a = await page.locator(".tt .aro").first().boundingBox();
    await page.mouse.click(a.x + a.width / 2, a.y + a.height / 2);
    await expect(boc(page)).toContainText(dice);
  }
  await sigue(page);
  await expect(boc(page)).toContainText("renovar el permiso");
  await sigue(page);
  await expect(tarjeta(page, "banco").locator(".hec")).toBeVisible({ timeout: 10_000 });
  expect(await datos(page)).toBe(antes);
  expect(llamadas, "un tutorial no lee el banco").toEqual([]);
  // Con las pantallas de prueba ya usadas se puede empezar el otro: «Tus gastos» se quedaba invisible encima y se comía el toque.
  await tarjeta(page, "gasto").click();
  await expect(boc(page)).toContainText("Toca el +");
});

test("Apunta un gasto: rellena la hoja de verdad delante de ti y no lo guarda, tampoco si tocas Apuntar", async ({ page }) => {
  await seccion(page);
  const antes = await datos(page), hoja = page.locator(".v4-exp-sheet");
  await tarjeta(page, "gasto").click();
  await expect(boc(page)).toContainText("Toca el +");
  await sigue(page);
  await expect(hoja.locator(".v4-ficha-concept")).toHaveValue("Café", { timeout: 10_000 });
  await expect(hoja.locator(".v4-ficha-amount")).toContainText("1,5");
  await sigue(page);
  await expect(boc(page)).toContainText("cómo pagaste");
  await sigue(page);
  await expect(boc(page)).toContainText("Elige la categoría");
  await page.waitForTimeout(900);
  // Un lector de pantalla puede pulsar el botón por debajo de la guía: con la nube puesta, ni guarda ni sube.
  const nube = () => page.evaluate(() => JSON.stringify([window.__e2eCloudRows.expenses || [], window.__e2eStateWrites || 0]));
  const subidas = [], subido = await nube();
  page.on("request", (r) => { if (r.method() !== "GET") subidas.push(r.method() + " " + r.url()); });
  expect(await page.evaluate(() => cloud.enabled()), "con la nube puesta").toBe(true);
  await hoja.locator(".v4-cta").evaluate((b) => b.click());
  await page.waitForTimeout(800);
  expect(await datos(page), "el botón de la hoja de ensayo no guarda").toBe(antes);
  expect(await nube(), "ni sube").toBe(subido);
  expect(subidas, "ni pide nada al servidor").toEqual([]);
  const c = await hoja.locator(".v4-cta").boundingBox();
  await page.mouse.click(c.x + c.width / 2, c.y + c.height / 2);
  await expect(hoja).toHaveCount(0);
  await expect(tarjeta(page, "gasto").locator(".hec")).toBeVisible({ timeout: 10_000 });
  expect(await datos(page)).toBe(antes);
});

test("Cada gasto en su sitio: categoría y límite se practican con gastos inventados, y nada cambia", async ({ page }) => {
  await seccion(page);
  const igual = await vigila(page);
  await tarjeta(page, "sitio").click();
  await expect(boc(page)).toContainText("Toca un gasto");
  await page.mouse.click(...await aro(page));
  await expect(boc(page)).toContainText("Elige su categoría");
  await page.waitForTimeout(1200);
  const ficha = page.locator('.tt [data-c="cat"]');
  await ficha.locator(".v4-ficha-done").evaluate((b) => b.click()); // sin elegir, no sigue
  await expect(boc(page)).toContainText("Elige su categoría");
  await ficha.locator('[data-testid$="-super"]').click({ force: true });
  await expect(ficha.locator('[data-testid$="-super"]')).toHaveAttribute("aria-pressed", "true");
  await ficha.locator(".v4-ficha-done").evaluate((b) => b.click());
  await expect(boc(page)).toContainText("Fuvy la recuerda");
  await igual();
  await sigue(page);
  await page.mouse.click(...await aro(page));
  // Con el dedo puesto, como en la app: el límite se abre sin soltar.
  await expect(boc(page)).toContainText("Mantén pulsado");
  await page.mouse.move(...await aro(page));
  await page.mouse.down();
  await expect(boc(page)).toContainText("Elige cuánto", { timeout: 3_000 });
  await page.mouse.up();
  await page.waitForTimeout(1200);
  const limite = page.locator('.tt [data-c="limite"]');
  await limite.locator(".chip").nth(1).click({ force: true });
  await limite.locator(".tt-ok").evaluate((b) => b.click());
  await expect(boc(page)).toContainText("ya tiene su límite");
  await expect(page.locator('.tt .gx-cat[data-cat="super"]')).toContainText("200");
  await igual();
  await sigue(page);
  await expect(tarjeta(page, "sitio").locator(".hec")).toBeVisible({ timeout: 10_000 });
  await igual();
});

test("Tu presupuesto y la despensa: el límite y «Usarlos» se practican, y ni el presupuesto ni la despensa cambian", async ({ page }) => {
  await seccion(page);
  const igual = await vigila(page), tarjetaMes = page.locator(".tt .tt-mes .desp"), hoja = page.locator('.tt [data-c="presu"]');
  await tarjeta(page, "despensa").click();
  await expect(boc(page)).toContainText("pon tu presupuesto");
  await page.mouse.click(...await aro(page));
  await expect(boc(page)).toContainText("toca Guardar");
  await page.waitForTimeout(1200);
  await hoja.locator('[data-d="50"]').click({ force: true });
  await expect(hoja.locator(".v4-ob-stepper")).toContainText("950");
  await hoja.locator(".v4-cta").evaluate((b) => b.click());
  await expect(boc(page)).toContainText("cuánto toca al día");
  await expect(tarjetaMes).toContainText("950");
  await igual();
  await sigue(page);
  await expect(boc(page)).toContainText("Si llegas al límite");
  await expect(tarjetaMes.locator(".desp-t")).toContainText("120");
  await sigue(page);
  await expect(boc(page)).toContainText("Toca Usarlos");
  await page.waitForTimeout(1200);
  await tarjetaMes.locator(".desp-franja .btn").evaluate((b) => b.click());
  await expect(tarjetaMes.locator(".desp-franja")).toHaveCount(0);
  await expect(tarjetaMes.locator(".v42-cycle-amount")).toContainText("120");
  await expect(tarjeta(page, "despensa").locator(".hec")).toBeVisible({ timeout: 10_000 });
  await igual();
});

test("Tus suscripciones: se marca la que va con el móvil en el calendario de prueba, y ningún recibo cambia", async ({ page }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await seccion(page);
  const igual = await vigila(page), prueba = page.locator(".tt .tt-subs"), hoja = page.locator('.tt [data-c="incluye"]');
  await tarjeta(page, "subs").click();
  await expect(boc(page)).toContainText("Aquí están todas", { timeout: 10_000 });
  const cifra = await prueba.locator(".gx-status").textContent();
  expect(cifra).toContain("por pagar en");
  await sigue(page);
  await expect(boc(page)).toContainText("Esto pagas al mes");
  await sigue(page);
  await expect(boc(page)).toContainText("te incluye alguna");
  await expect(prueba.locator(".cs-va")).toHaveCount(0);
  await page.mouse.click(...await aro(page));
  await expect(boc(page)).toContainText("Marca Prime Video");
  await page.waitForTimeout(1200);
  await hoja.locator(".cs-btn.p").evaluate((b) => b.click()); // sin marcar ninguna, no sigue
  await expect(boc(page)).toContainText("Marca Prime Video");
  await hoja.getByRole("button", { name: "Prime Video" }).click({ force: true });
  await expect(hoja.getByRole("button", { name: "Prime Video" })).toHaveAttribute("aria-pressed", "true");
  await hoja.locator(".cs-btn.p").evaluate((b) => b.click());
  await expect(boc(page)).toContainText("no se cuenta dos veces");
  await expect(prueba.locator(".cs-fila").filter({ hasText: "Prime Video" })).toContainText("va con Móvil e internet");
  await expect(prueba.getByTestId("sub-pregunta")).toHaveCount(0);
  await igual();
  // Con la guía puesta, tampoco se abre la ficha de verdad de una suscripción pulsándola por debajo.
  await page.waitForTimeout(1200);
  await prueba.locator(".cs-fila").nth(1).evaluate((b) => b.click());
  await expect(tarjeta(page, "subs").locator(".hec")).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('[data-sheet="sub-ficha"]')).toHaveCount(0);
  await igual();
  expect(errores).toEqual([]);
});

// Los de «Tu plan» usan la lista y las hojas de verdad con datos inventados: pulsarlo todo por debajo tampoco guarda.
test("Tus recibos: se apunta la luz en la hoja de verdad, y ni el recibo ni nada se guarda", async ({ page }) => {
  test.setTimeout(120_000);
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await seccion(page);
  const igual = await vigila(page), hoja = page.locator('.tt-recibo [data-sheet="recibo-pasos"]');
  await tarjeta(page, "recibos").click();
  await dice(page, "abre Todos");
  await toca(page);
  await dice(page, "Toca Añadir");
  expect(await page.locator('.v4-bills-push').evaluate((e) => e.inert), "su Añadir de verdad no se alcanza por debajo").toBe(true);
  await toca(page);
  await dice(page, "cuánto es");
  await expect(hoja.locator('[data-rp4="amount"]')).toContainText("45,5", { timeout: 10_000 });
  await sigue(page);
  await dice(page, "Y qué día se cobra");
  await expect(hoja.locator('[data-rp4-dia="28"]')).toHaveClass(/on/, { timeout: 5_000 });
  // El botón de la hoja, hasta el final: es el que apuntaría el recibo.
  for (let i = 0; i < 4; i++) if (await hoja.locator("[data-rp4-cta]:visible").count()) { await hoja.locator("[data-rp4-cta]:visible").first().evaluate((b) => b.click()); await page.waitForTimeout(500); }
  await igual();
  await sigue(page);
  await dice(page, "Luz sale en tu lista");
  await expect(page.locator('.tt-plan [data-recibo="fixed_ttluz"]')).toContainText("45,50");
  await sigue(page);
  await dice(page, "tienes bastante");
  await toca(page);
  await dice(page, "lo que te quedará");
  await expect(page.locator('[data-testid="llega-banco"]')).toContainText("1.732,20");
  await sigue(page);
  await dice(page, "pasa a Ya pagados");
  await expect(page.locator('.tt-plan [data-testid="plan-paid"]')).toContainText("Móvil");
  await sigue(page);
  await expect(tarjeta(page, "recibos").locator(".hec")).toBeVisible({ timeout: 10_000 });
  await limpio(page);
  await igual();
  await page.waitForTimeout(1500);
  await page.goBack(); // las hojas de verdad no dejan su entrada: un solo Atrás sale de Tutoriales
  await expect(page.locator(".tt")).toHaveCount(0);
  await expect(page.locator(".settings-push.open")).toBeVisible();
  expect(errores).toEqual([]);
});

test("Los cuatro pequeños de los recibos: se hacen, vuelven a su hoja con la marca y no cuentan en el total", async ({ page }) => {
  test.setTimeout(150_000);
  await seccion(page);
  const igual = await vigila(page), hoja = page.locator('.tt-recibo [data-sheet="recibo-pasos"]'), mini = (id) => page.locator('.tt .fic [data-mini="' + id + '"]');
  const total = await page.locator(".tt .avan span").textContent();
  // La primera vez, tocar la tarjeta empieza la guía: su hoja sale al dejarla.
  await tarjeta(page, "recibos").click();
  await dice(page, "abre Todos");
  await page.waitForTimeout(1200);
  await boc(page).getByRole("button", { name: "Saltar" }).click();
  await expect(mini("r-varios")).toBeVisible();
  await limpio(page);
  const vuelve = async (id) => { await expect(mini(id)).toHaveClass(/ya/, { timeout: 10_000 }); await limpio(page); await igual(); await page.waitForTimeout(700); };
  await mini("r-varios").click();
  await dice(page, "Más opciones");
  await toca(page);
  await dice(page, "con alguien");
  await toca(page);
  await expect(hoja.locator('[data-testid="rp5-tu-parte"]')).toBeVisible({ timeout: 10_000 });
  await dice(page, "Tu parte");
  await sigue(page);
  await vuelve("r-varios");
  await mini("r-meses").click();
  await sigue(page);
  await dice(page, "meses");
  await expect(hoja.locator('[data-rp4-freq="bimestral"]')).toHaveClass(/on/, { timeout: 5_000 });
  await sigue(page);
  await vuelve("r-meses");
  await mini("r-varia").click();
  await dice(page, "Cambia cada mes");
  await toca(page);
  await vuelve("r-varia");
  await mini("r-pagado").click();
  await toca(page);
  await dice(page, "Ya está pagado");
  await toca(page);
  await dice(page, "de otra forma");
  await page.waitForTimeout(1200);
  await page.locator('.tt [data-c="pagado"] .pr6-cand').first().click({ force: true });
  await vuelve("r-pagado");
  expect(await page.locator(".tt .avan span").textContent()).toBe(total);
});

test("Una deuda, de principio a fin: el alta, la cuota y amortizar se practican, y ninguna deuda cambia", async ({ page }) => {
  test.setTimeout(90_000);
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await seccion(page);
  const igual = await vigila(page), capa = (c) => page.locator('.tt [data-c="' + c + '"]');
  await tarjeta(page, "deuda").click();
  await dice(page, "Deudas");
  await toca(page);
  await expect(capa("nueva")).toContainText("150 €", { timeout: 10_000 });
  await expect(capa("nueva")).toContainText("4.500 €");
  await page.waitForTimeout(1200);
  await capa("nueva").locator(".rp4-cta").evaluate((b) => b.click());
  await igual();
  await expect(page.locator('.tt-plan [data-debt-id="ttcoche"]')).toBeVisible({ timeout: 10_000 });
  await sigue(page);
  await expect(page.locator(".tt .tt-gastos .v4-mov").first()).toContainText("Cuota");
  await toca(page);
  await dice(page, "y elige");
  await toca(page);
  const coche = capa("cuota").locator('[data-deuda="0"]');
  await expect(coche).toBeVisible();
  // La hoja crece al salir las deudas: la guía volvía a medir y devolvía el aro a «Deuda» (25/12/2026).
  const [ax, ay] = await aro(page), c = await coche.boundingBox();
  expect(ax > c.x && ax < c.x + c.width && ay > c.y && ay < c.y + c.height, "el aro pasa a «Coche»").toBe(true);
  await capa("cuota").locator('[data-deuda="0"]').click({ force: true });
  await expect(page.locator(".tt-plan .tt-amort")).toBeVisible({ timeout: 10_000 });
  await toca(page);
  await expect(page.locator(".tt-plan .tt-amort .dbx-res")).toContainText("3", { timeout: 10_000 });
  await sigue(page);
  await dice(page, "Terminadas");
  await sigue(page);
  await expect(tarjeta(page, "deuda").locator(".hec")).toBeVisible({ timeout: 10_000 });
  await limpio(page);
  await igual();
  expect(errores).toEqual([]);
});

test("Ahorra para una meta: se crea y se aporta en las hojas de prueba, repetirla no la cuenta dos veces, y nada cambia", async ({ page }) => {
  test.setTimeout(120_000);
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await seccion(page);
  const igual = await vigila(page), capa = (c) => page.locator('.tt [data-c="' + c + '"]');
  for (const vez of [1, 2]) {
    if (vez === 2) { await page.waitForTimeout(1500); await tarjeta(page, "meta").click(); await page.locator(".tt .fic [data-ver]").click(); } else await tarjeta(page, "meta").click();
    await dice(page, "Metas");
    await toca(page);
    await expect(capa("nueva")).toContainText("1.200 €", { timeout: 10_000 });
    await sigue(page);
    await dice(page, "sale en tus metas");
    await sigue(page);
    await dice(page, "Toca tu meta");
    await toca(page);
    await dice(page, "Toca Aportar");
    await toca(page);
    await expect(capa("aporta")).toContainText("Aportar 150 €", { timeout: 10_000 });
    await page.waitForTimeout(1200);
    await capa("aporta").locator(".v4-cta").evaluate((b) => b.click());
    await dice(page, "si llegas a tiempo");
    await expect(page.locator('.tt-plan [data-goal-id="ttviaje"]')).toContainText("150 €");
    await sigue(page);
    await expect(tarjeta(page, "meta").locator(".hec")).toBeVisible({ timeout: 10_000 });
    await limpio(page);
    await igual();
    expect(JSON.parse(await hechos(page)).filter((x) => x === "meta")).toHaveLength(1);
  }
  expect(errores).toEqual([]);
});

test("Tus inversiones: se añade el oro y se ponen al día con datos de prueba, sin leer precios ni guardar nada", async ({ page }) => {
  test.setTimeout(120_000);
  const errores = [], precios = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await seccion(page);
  const igual = await vigila(page), prueba = page.locator(".tt .tt-inv");
  page.on("request", (r) => { if (!r.url().startsWith(new URL(page.url()).origin)) precios.push(r.url()); });
  for (const vez of [1, 2]) {
    if (vez === 2) { await page.waitForTimeout(1500); await tarjeta(page, "inver").click(); await page.locator(".tt .fic [data-ver]").click(); } else await tarjeta(page, "inver").click();
    await dice(page, "Tus inversiones");
    await toca(page);
    await dice(page, "Toca Añadir");
    await toca(page);
    await dice(page, "te digo si ganas");
    await expect(prueba.locator(".tt-cuanto input").nth(1)).toHaveValue("1000", { timeout: 10_000 });
    await prueba.locator(".tt-alta .btn-primary").evaluate((b) => b.click()); // el Guardar de prueba no es de nadie
    await igual();
    await sigue(page);
    await dice(page, "con el oro ganas 60 €");
    await expect(prueba.locator(".tt-oro")).toContainText("1.060");
    await sigue(page);
    await dice(page, "al día");
    await toca(page);
    await expect(prueba.locator(".v4-card-hero")).toContainText("3.491", { timeout: 5_000 });
    await expect(tarjeta(page, "inver").locator(".hec")).toBeVisible({ timeout: 10_000 });
    await limpio(page);
    await igual();
    expect(JSON.parse(await hechos(page)).filter((x) => x === "inver")).toHaveLength(1);
  }
  expect(precios, "ni un precio").toEqual([]);
  expect(errores).toEqual([]);
});

test("Pregúntale a la ardilla: se pregunta y contesta con datos de prueba, sin leer los tuyos ni pedir nada", async ({ page }) => {
  test.setTimeout(120_000);
  const errores = [], fuera = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await seccion(page);
  const igual = await vigila(page), chat = page.locator('.tt [data-c="chat"]');
  page.on("request", (r) => { if (!r.url().startsWith(new URL(page.url()).origin)) fuera.push(r.url()); });
  for (const vez of [1, 2]) {
    if (vez === 2) { await page.waitForTimeout(1500); await tarjeta(page, "pregunta").click(); await page.locator(".tt .fic [data-ver]").click(); } else await tarjeta(page, "pregunta").click();
    await dice(page, "Tócame en Inicio");
    await toca(page);
    await dice(page, "Pregunta como hablas");
    await expect(chat.locator(".aely-help-q")).toHaveValue("¿Llego a fin de mes?", { timeout: 10_000 });
    await expect(page.locator(".ch-atras"), "el chat de verdad no se abre").toHaveCount(0);
    await toca(page); // el aro ya está en «Preguntar»
    await dice(page, "lo que te queda");
    await expect(chat.locator(".ch-resp")).toContainText("30 € al día");
    await expect(chat.locator(".ch-cifra")).toHaveText("360,00 €");
    await igual();
    await sigue(page);
    await dice(page, "Si ves Más ayuda");
    await toca(page);
    await expect(tarjeta(page, "pregunta").locator(".hec")).toBeVisible({ timeout: 10_000 });
    await limpio(page);
    await igual();
    expect(JSON.parse(await hechos(page)).filter((x) => x === "pregunta")).toHaveLength(1);
  }
  expect(fuera, "nada de fuera").toEqual([]);
  expect(errores).toEqual([]);
});

test("Viajes y gastos a medias: es solo su hoja, no entra en ninguna guía y al cerrarla queda hecha", async ({ page }) => {
  await seccion(page);
  const igual = await vigila(page), hoja = page.locator(".tt .fic");
  await tarjeta(page, "viaje").click();
  await expect(hoja.locator("ol li")).toHaveCount(5);
  await expect(hoja).toContainText("Hogar compartido");
  await expect(hoja).toContainText("Crear viaje");
  await expect(hoja.locator("[data-paso]")).toHaveCount(0);
  await expect(page.locator(".tt.guia")).toHaveCount(0);
  await page.waitForTimeout(600);
  await hoja.locator("[data-ver]").click();
  await expect(tarjeta(page, "viaje").locator(".hec")).toBeVisible({ timeout: 10_000 });
  await igual();
  expect(JSON.parse(await hechos(page))).toEqual(["viaje"]);
});

test("Conoce Fuvy: la ardilla te lleva por la app y nada cambia; a medias no cuenta, y repetirlo abre su hoja", async ({ page }) => {
  test.setTimeout(180_000);
  const errores = [], hoja = page.locator(".tt .fic"), apuntar = page.locator(".v4-exp-sheet");
  page.on("pageerror", (e) => errores.push(e.message));
  await seccion(page);
  const igual = await vigila(page);
  await expect(tarjeta(page, "conoce")).toContainText("6 pasos");
  await tarjeta(page, "conoce").click();
  await dice(page, "todo tu dinero junto");
  await sigue(page);
  await dice(page, "un gasto en dos toques");
  await sigue(page);
  await expect(apuntar).toBeVisible();
  await page.waitForTimeout(500); // a mitad de escribir el café
  await page.locator(".tt.guia .sal").click();
  await expect(hoja.locator("[data-ver]")).toHaveText("Enséñamelo", { timeout: 10_000 });
  await expect(apuntar).toHaveCount(0);
  expect(JSON.parse(await hechos(page) || "[]")).toEqual([]);
  await igual();
  for (const vez of [1, 2]) {
    if (vez === 2) { await page.waitForTimeout(1500); await tarjeta(page, "conoce").click(); await expect(hoja.locator("[data-ver]")).toHaveText("Enséñamelo otra vez"); }
    await page.waitForTimeout(600);
    await hoja.locator("[data-ver]").click();
    await dice(page, "todo tu dinero junto");
    await sigue(page);
    await dice(page, "un gasto en dos toques");
    await toca(page);
    await expect(apuntar.locator(".v4-ficha-concept")).toHaveValue("Café", { timeout: 10_000 });
    await dice(page, "Un café");
    await page.waitForTimeout(2500);
    await apuntar.locator(".v4-cta").evaluate((x) => x.click()); // un lector de pantalla llega al botón por debajo: es de ensayo
    await igual();
    await toca(page);
    await expect(apuntar).toHaveCount(0);
    await sigue(page);
    await dice(page, "en qué se te va");
    await sigue(page);
    await dice(page, "recibos, deudas y metas");
    await sigue(page);
    await dice(page, "tus cuentas y tus inversiones");
    await sigue(page);
    await dice(page, "Tócame en Inicio");
    await toca(page);
    await expect(tarjeta(page, "conoce").locator(".hec")).toBeVisible({ timeout: 10_000 });
    await expect(page.locator(".settings-push.open")).toBeHidden(); // debajo, sin verse
    await limpio(page);
    await igual();
    expect(JSON.parse(await hechos(page))).toEqual(["conoce"]);
  }
  expect(errores).toEqual([]);
});

test("Conoce Fuvy hecho de antes: a la primera sale su hoja, y cada paso lleva al suyo y vuelve", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("micartera_tut_hechos", '["conoce"]'));
  await seccion(page);
  const igual = await vigila(page), hoja = page.locator(".tt .fic");
  await expect(tarjeta(page, "conoce").locator(".hec")).toBeVisible();
  await tarjeta(page, "conoce").click();
  await expect(hoja).toContainText("Conoce Fuvy");
  await expect(hoja.locator("[data-paso]")).toHaveCount(6);
  await expect(hoja.locator("[data-ver]")).toHaveText("Enséñamelo otra vez");
  await expect(hoja.locator("[data-no]")).toHaveText("Cerrar");
  await expect(page.locator(".tt.guia")).toHaveCount(0);
  for (const [i, x] of ["todo tu dinero junto", "un gasto en dos toques", "en qué se te va", "recibos, deudas y metas", "tus cuentas y tus inversiones", "Tócame en Inicio"].entries()) {
    await page.waitForTimeout(700);
    await hoja.locator("[data-paso]").nth(i).click();
    await dice(page, x);
    await sigue(page);
    if (i === 1) { await dice(page, "Un café"); await page.waitForTimeout(2500); await sigue(page); await sigue(page); }
    await expect(page.locator(".tt.guia")).toHaveCount(0, { timeout: 10_000 });
    await expect(hoja.locator("[data-ver]")).toBeVisible();
  }
  await limpio(page);
  await igual();
  await hoja.locator("[data-no]").click();
  await expect(tarjeta(page, "conoce")).toBeVisible();
});

test("Saltar a medias un tutorial del plan, con la hoja abierta: no queda nada puesto ni sale como hecho", async ({ page }) => {
  await seccion(page);
  const igual = await vigila(page);
  await tarjeta(page, "recibos").click();
  await sigue(page);
  await sigue(page);
  await expect(page.locator('.tt-recibo [data-sheet="recibo-pasos"]')).toBeVisible();
  await page.waitForTimeout(400); // a mitad de teclear el importe
  await page.goBack();
  await limpio(page);
  await expect(tarjeta(page, "recibos").locator(".hec")).toBeHidden();
  await expect(page.locator(".tt .fic")).toBeVisible();
  await igual();
});

// Con la actualización a medias hay red: decir «sin conexión» mandaba a mirar el wifi (25/12/2026).
test("Tus suscripciones con la actualización a medias: lo dice, Escape cierra solo el aviso y Reintentar entra", async ({ page }) => {
  let corta = true;
  await page.route(/\/calendario-subs\.js/, (r) => corta ? r.abort() : r.continue());
  await seccion(page);
  await page.evaluate(() => { window.mcMedias = true; });
  const aviso = page.locator(".askback");
  await tarjeta(page, "subs").click();
  await expect(aviso).toContainText("Actualización incompleta", { timeout: 10_000 });
  await page.waitForTimeout(500);
  await page.keyboard.press("Escape");
  await expect(aviso).toHaveCount(0);
  await expect(tarjeta(page, "subs")).toBeVisible();
  await tarjeta(page, "subs").click();
  await expect(aviso).toContainText("Actualización incompleta", { timeout: 10_000 });
  corta = false;
  await aviso.getByRole("button", { name: "Reintentar" }).click();
  await expect(boc(page)).toContainText("Aquí están todas", { timeout: 10_000 });
});

// La barra copiada subía con lo de dentro y se quedaba a media pantalla, encima de la fila señalada (24/12/2026).
for (const [width, height] of [[412, 755], [360, 640]]) for (const ids of [["conoce"], ["banco", "gasto", "sitio", "despensa", "subs"], ["recibos", "deuda", "meta"], ["r-varios", "r-meses", "r-varia", "r-pagado"], ["inver", "pregunta"]]) test(`en ${width}x${height}, ${ids.join(" ")}: la barra está abajo del todo, y ni ella ni la cabecera ni el globo tapan lo señalado`, async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width, height });
  await seccion(page);
  const mal = [], vistos = {};
  if (ids[0].startsWith("r-")) { // los pequeños salen de la hoja de «Recibos», y la primera vez esa hoja se ve al saltarse la guía
    await tarjeta(page, "recibos").click();
    await dice(page, "abre Todos");
    await page.waitForTimeout(1200);
    await boc(page).getByRole("button", { name: "Saltar" }).click();
    await expect(page.locator(".tt .fic [data-mini]").first()).toBeVisible();
    await page.waitForTimeout(700);
  }
  for (const id of ids) {
    const mini = id.startsWith("r-") ? page.locator('.tt .fic [data-mini="' + id + '"]') : null;
    await (mini || tarjeta(page, id)).click();
    await expect(page.locator(".tt.guia")).toHaveCount(1, { timeout: 15_000 }); // el que baja un trozo tarda en ponerse
    vistos[id] = 0;
    for (let i = 0, dicho = ""; i < 12; i++) {
      await page.waitForFunction((v) => !document.querySelector(".tt.guia") || (document.querySelector(".tt .boc.on .boc-t") || { textContent: v }).textContent !== v, dicho, { timeout: 15_000 });
      if (!await page.locator(".tt.guia").count()) break;
      await page.waitForTimeout(1200);
      const r = await page.evaluate(() => {
        const caja = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { y: Math.round(b.top), f: Math.round(b.bottom) }; };
        // Lo señalado es el hueco entre las tapas del foco: la de arriba y la de abajo.
        const cab = document.querySelector(".tt .pag.on .gx-head"), plan = document.querySelector(".tt-plan"), chat = document.querySelector(".tt .capa.on .ch-hoja");
        return { dicho: document.querySelector(".tt .boc-t").textContent, hoja: [...document.querySelectorAll(".tt .capa.on .sube, .v4-sheet")].filter((e) => e.offsetHeight && !chat).map((e) => Math.round(e.getBoundingClientRect().top))[0], chat: !!chat, ella: caja(".tt .ella .ard"), derecha: Math.round(document.querySelector(".tt .ella .ard").getBoundingClientRect().right), ancho: innerWidth, alto: innerHeight, // En «Inicio» la barra es la de la app.
          barra: caja(plan ? ".tt-plan .botnav" : document.querySelector(".tt .pag.on") ? ".tt .pag.on .botnav" : "body > :not(.tt) .botnav"),
          aro: [...document.querySelectorAll(".tt .aro")].filter((e) => getComputedStyle(e).opacity > 0.5).map((e) => { const b = e.getBoundingClientRect(); return { y: Math.round(b.top), f: Math.round(b.bottom) }; }), luz: { y: caja(".tt .f-g > :nth-child(1)").f, f: caja(".tt .f-g > :nth-child(2)").y }, globo: caja(".tt .boc"), cuerpo: caja(".v4-sheet .rp4-body"),
          cab: cab && getComputedStyle(cab).position === "sticky" ? caja(".tt .pag.on .gx-head") : null };
      });
      dicho = r.dicho;
      if (r.barra) {
        vistos[id]++;
        const { barra, luz, globo, cab } = r, di = (x) => mal.push(`${id} ${i}: ${x} ${JSON.stringify({ barra, luz, globo, cab })}`);
        if (Math.abs(barra.f - r.alto) > 1) di("la barra no toca abajo");
        // Con una hoja delante, lo señalado es la hoja. La luz lleva unos píxeles de aire alrededor: por eso los 10 de la cabecera.
        if (r.hoja === undefined) {
          // En el chat se señala un trozo de su hoja, que va delante de la barra: los dos se ponen sobre lo que queda a oscuras.
          if (luz.f > barra.y + 1 && !r.chat && !(id === "gasto" && i === 0 || id === "conoce" && i === 1)) di("bajo la barra"); // ahí se señala el «+», que está en ella
          if (cab && (luz.y + luz.f) / 2 > cab.f && luz.y < cab.f - 10) di("bajo la cabecera");
          if (luz.y < 0) di("fuera por arriba");
          if (globo.y < luz.f && globo.f > luz.y) di("bajo el globo");
        }
        else {
          // Con una hoja delante, los dos se quedan por encima: de ella solo entran las patas, que se apoyan en el borde.
          if (globo.f > r.hoja + 1) di("el globo tapa la hoja, que empieza en " + r.hoja);
          if (r.ella.f > r.hoja + 16) di("la ardilla tapa la hoja, que empieza en " + r.hoja + " y ella acaba en " + r.ella.f);
        }
        if (r.derecha > r.ancho) di("la ardilla se corta por la derecha: " + r.derecha);
        for (const a of r.aro) {
          if (a.y < 0 || a.f > r.alto) di("el aro se sale " + JSON.stringify(a));
          if (r.cuerpo && (a.y < r.cuerpo.y - 12 || a.f > r.cuerpo.f + 12)) di("lo del aro no se ve entero en la hoja " + JSON.stringify({ a, cuerpo: r.cuerpo }));
          if (globo.y < a.f && globo.f > a.y) di("el globo pisa el aro " + JSON.stringify(a));
        }
        if (globo.y < 0 || globo.f > r.alto) di("el globo se sale");
      }
      await page.locator(".tt .sig").click();
    }
    if (mini) await expect(mini).toHaveClass(/ya/, { timeout: 10_000 });
    else await expect(tarjeta(page, id).locator(".hec")).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(1500);
  }
  expect(mal).toEqual([]);
  // Si un día dejan de llevar barra, esto no puede quedarse en verde sin mirar nada.
  expect(Object.keys(vistos).filter((id) => !vistos[id])).toEqual([]);
});

test("en inglés, el café de ejemplo se clasifica solo en bares", async ({ page }) => {
  await seedLoggedInDashboard(page, { settings: { lang: "en" } });
  await page.goto("/");
  await page.waitForFunction(() => !document.getElementById("mc-load") && CURLANG === "en" && t("tt_g_dia") === "Day to day", null, { timeout: 30_000 });
  expect(await page.evaluate(() => autoCategory(t("tt_cafe")))).toBe("bares");
});

test("llevar la vista a una hoja guardada abajo no sube la capa ni asoma Inicio", async ({ page }) => {
  await seccion(page);
  const sitio = await page.evaluate(() => {
    const capa = document.querySelector(".tt"), hoja = document.querySelector('.tt [data-c="elige"] .sube');
    hoja.style.visibility = "visible"; hoja.tabIndex = -1;
    hoja.scrollIntoView({ block: "end" }); hoja.focus();
    return [capa.scrollTop, capa.scrollLeft];
  });
  expect(sitio).toEqual([0, 0]);
});

test("a medias: Atrás para la guía y sigues en Tutoriales; otro Atrás vuelve a Ajustes", async ({ page }) => {
  await seccion(page);
  await tarjeta(page, "gasto").click();
  await sigue(page);
  await expect(page.locator(".v4-exp-sheet")).toBeVisible();
  await page.goBack();
  await expect(page.locator(".v4-exp-sheet")).toHaveCount(0);
  await expect(tarjeta(page, "gasto").locator(".hec")).toBeHidden();
  await expect(page.locator(".tt .fic")).toBeVisible();
  await page.waitForTimeout(600);
  await page.goBack(); // la hoja con los pasos, que queda abierta al dejarlo
  await expect(page.locator(".tt .fic")).toBeHidden();
  await page.waitForTimeout(600);
  await page.goBack();
  await expect(page.locator(".tt")).toHaveCount(0);
  await expect(page.locator(".settings-push.open")).toBeVisible();
});

// Medida antes de que empezara a subir, la guía la daba por quieta y el globo acababa encima de ella (28/12/2026).
test("la hoja que tarda en empezar a subir: el globo la espera y no la tapa", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await seccion(page);
  await tarjeta(page, "recibos").click();
  await dice(page, "abre Todos");
  await page.waitForTimeout(1200);
  await boc(page).getByRole("button", { name: "Saltar" }).click();
  await page.addStyleTag({ content: '[data-sheet="recibo-pasos"]{animation:subeTarde .8s linear both!important}@keyframes subeTarde{0%,50%{transform:translateY(100%)}100%{transform:none}}' });
  await page.locator('.tt .fic [data-mini="r-varios"]').click();
  await expect(page.locator(".tt .boc.on")).toHaveCount(1, { timeout: 15_000 });
  await page.waitForTimeout(1200);
  const [globo, hoja] = await page.evaluate(() => [document.querySelector(".tt .boc").getBoundingClientRect().bottom, document.querySelector('[data-sheet="recibo-pasos"]').getBoundingClientRect().top]);
  expect(hoja, "la hoja ha subido").toBeLessThan(400);
  expect(globo).toBeLessThanOrEqual(hoja + 1);
});

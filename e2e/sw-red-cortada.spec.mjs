import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { comprobarCsp, sellarCsp } from "../scripts/csp-sellar.mjs";

/* La red se corta a mitad de una actualización (Chatin, 23/12/2026). El index nuevo se guardaba antes que
   sus trozos: al reabrir sin red, la pantalla que va aparte no abría y en la versión anterior sí. Aquí se
   pasa de una versión a otra con el service worker de verdad; en la nueva el conversor vive en otro fichero,
   que es el que no llega. Servidor propio: `page.route` no ve lo que pide el worker al instalarse. */
const NUEVA = "9.99.999-red-cortada", TROZO = "/conversor-nuevo.js";
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };

// El worker que tienen los aparatos con la 4.26.330: guarda la portada nueva nada más bajar, sin mirar sus trozos.
const SW330 = fs.readFileSync(path.resolve("tests/fixtures/sw-4.26.330.txt"), "utf8");

/** Con `de330`, la versión anterior lleva ese worker, y cada una su número en la portada y en la caché, como publicadas. */
async function servidor(de330 = false) {
  const raiz = path.resolve("public"), s = { nueva: false, corta: () => false, dadas: [], cortadas: [] };
  const sellada = !comprobarCsp(fs.readFileSync(path.join(raiz, "index.html"), "utf8")).length;
  const srv = http.createServer((req, res) => {
    let ruta = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (ruta.endsWith("/")) ruta += "index.html";
    if (s.corta(ruta)) { s.cortadas.push(ruta); req.socket.destroy(); return; }
    const f = path.join(raiz, s.nueva && ruta === TROZO ? "/conversor.js" : ruta);
    if (!f.startsWith(raiz) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
    let cuerpo = fs.readFileSync(f);
    if (s.nueva && (ruta === "/sw.js" || ruta === "/index.html")) cuerpo = cuerpo.toString("utf8")
      .replace(/const VERSION = "[^"]+";/, `const VERSION = "${NUEVA}";`).replace(/(["'](?:\.\/)?)conversor\.js(["'])/g, "$1conversor-nuevo.js$2");
    if (de330 && (ruta === "/sw.js" || ruta === "/index.html")) {
      const v = s.nueva ? "9.99.999" : "1.0.1";
      cuerpo = (ruta === "/sw.js" && !s.nueva ? SW330 : cuerpo.toString("utf8"))
        .replace(/const VERSION = "[^"]+";/, `const VERSION = "${v}-2026-12-24-abc123def";`).replace(/APP_VERSION: ?"[^"]*"/, `APP_VERSION: "${v}"`);
    }
    // El sello de `stamp-version` en la nueva. La anterior es de antes del sello, uno de sus trozos deja rastro si se ejecuta y a sus textos
    // les falta uno que la nueva usa.
    if (de330 && ruta === "/index.html") cuerpo = cuerpo.replace(/<html([^>]*?)(?: data-mc="[^"]*")?>/, s.nueva ? '<html$1 data-mc="9.99.999-x">' : "<html$1>");
    else if (de330 && /^\/[\w-]+\.js$/.test(ruta) && ruta !== "/sw.js") cuerpo = (!s.nueva && ruta === "/ardilla.js" ? "window.__trozoViejo=1;" : "") +
      cuerpo.toString("utf8").replace(/\n\/\*mc:[^*]*\*\/\n$/, "") + (s.nueva ? "\n/*mc:9.99.999-x*/\n" : "");
    else if (de330 && ruta.startsWith("/i18n/")) cuerpo = JSON.stringify({ ...JSON.parse(cuerpo), ...(s.nueva ? { _v: "mc:9.99.999-x" } : { _v: undefined, tab_cartera: undefined }) });
    // La nube prueba la página ya sellada: este cambio deja su script sin huella, el navegador lo bloquea y la app
    // no arranca. Una versión nueva de verdad sale sellada, así que esta también (23/12).
    if ((s.nueva || de330) && ruta === "/index.html" && sellada) cuerpo = sellarCsp(cuerpo).html;
    s.dadas.push(ruta);
    res.writeHead(200, { "content-type": TIPOS[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(cuerpo);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  s.url = `http://127.0.0.1:${srv.address().port}/`;
  s.cierra = () => { srv.closeAllConnections(); return new Promise((ok) => srv.close(ok)); };
  return s;
}

async function abre(context, url) {
  const page = await context.newPage();
  await seedLoggedInDashboard(page, { __seedOnce: true, settings: { lang: "es", autoPrices: false }, ...context.siembra });
  await page.goto(url);
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await expect(page.locator(".botnav")).toBeVisible();
  return page;
}
// Con `poll` y no con `waitForFunction`: ese da por buena la promesa de una función async sin mirar qué trae.
const estadoSw = (page) => page.evaluate(async () => {
  const r = await navigator.serviceWorker.getRegistration();
  return r ? [r.installing, r.waiting, r.active].filter(Boolean).map((w) => w.state).join() : "";
});
async function primeraVez(context, url) {
  const page = await abre(context, url);
  await expect.poll(() => estadoSw(page), { timeout: 20_000 }).toBe("activated");
  expect(await page.evaluate(async () => !!(navigator.serviceWorker.controller && await caches.match("./conversor.js")))).toBe(true);
  return page;
}
// El worker que esperaba toma el mando un instante después de cerrarse la última ventana, no en el acto.
async function cierraYabre(page, context, url) {
  await page.close(); await new Promise((ok) => setTimeout(ok, 2000));
  return abre(context, url);
}
// Qué versión ha abierto: la nueva es la que pide el conversor por su nombre nuevo.
const abierta = (page) => page.evaluate(() => (String(CurConverterPanel).includes("conversor-nuevo.js") ? "nueva" : "anterior"));
async function conversorAbre(page) {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  const ajustes = page.locator(".settings-push.open");
  await ajustes.locator("button.set-row").filter({ hasText: /Dinero/ }).first().click();
  await ajustes.locator("button.set-row").filter({ hasText: /Conversor/ }).first().click();
  await expect(page.getByRole("button", { name: "€ EUR", exact: true }).first()).toBeVisible({ timeout: 10_000 });
}

test("la red cae tras bajar la portada nueva: sin red abre la versión anterior, con su conversor", async ({ context }) => {
  test.setTimeout(90_000);
  const s = await servidor();
  try {
    const page = await primeraVez(context, s.url);
    // Recargar no trae la portada nueva suelta: solo entra con el worker nuevo.
    s.nueva = true; s.dadas = []; s.corta = (r) => r === "/sw.js";
    await page.reload();
    await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
    expect(await abierta(page)).toBe("anterior");
    expect(s.dadas).not.toContain("/index.html");
    // El worker nuevo baja la portada, con sus dos nombres, y desde ahí ya no llega nada más.
    s.corta = () => s.dadas.filter((r) => r === "/index.html").length > 1;
    await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); });
    await expect.poll(() => s.cortadas, { timeout: 15_000 }).toContain(TROZO);
    await expect.poll(() => estadoSw(page), { timeout: 20_000 }).toBe("activated");
    s.corta = () => true;
    const otra = await cierraYabre(page, context, s.url);
    await conversorAbre(otra);
    expect(await abierta(otra)).toBe("anterior");
  } finally { await context.close(); await s.cierra(); }
});

// Se entra por «./» desde el navegador y por «./index.html» desde la app instalada (`start_url`): cada una pisa una copia.
for (const entrada of ["", "index.html"]) test("con el worker de la 4.26.330, la red cae tras bajar la portada nueva: sigue la anterior, y con red entra la nueva (./" + entrada + ")", async ({ context }) => {
  test.setTimeout(120_000);
  const s = await servidor(true), url = s.url + entrada;
  try {
    const page = await primeraVez(context, url);
    s.nueva = true; s.dadas = [];
    s.corta = (r) => r === "/sw.js" || s.dadas.includes("/index.html");
    await page.reload();
    await expect.poll(() => s.dadas, { timeout: 15_000 }).toContain("/index.html");
    await page.waitForTimeout(2000);
    s.corta = () => true;
    const otra = await cierraYabre(page, context, url);
    expect(await abierta(otra)).toBe("anterior");
    await conversorAbre(otra);
    // Con red otra vez: primero la anterior mientras la nueva se instala entera, y a la siguiente la nueva, también sin red.
    s.corta = () => false;
    const conRed = await cierraYabre(otra, context, url);
    expect(await abierta(conRed)).toBe("anterior");
    await expect.poll(() => estadoSw(conRed), { timeout: 20_000 }).toBe("installed,activated");
    s.corta = () => true;
    const fin = await cierraYabre(conRed, context, url);
    expect(await abierta(fin)).toBe("nueva");
    await conversorAbre(fin);
  } finally { await context.close(); await s.cierra(); }
});

/* Se entra una vez por cada puerta y la red cae las dos veces tras bajar la portada: las dos copias de la 4.26.330 quedan
   pisadas. El worker nuevo llegó en la primera y, antes de bajar nada, guardó la anterior (Chatin, 24/12/2026). */
for (const puertas of [["", "index.html"], ["index.html", ""]]) test("con el worker de la 4.26.330 y sus dos portadas pisadas, sigue la anterior (./" + puertas[0] + " y ./" + puertas[1] + ")", async ({ context }) => {
  test.setTimeout(120_000);
  const s = await servidor(true);
  try {
    let page = await primeraVez(context, s.url + puertas[0]);
    s.nueva = true; s.dadas = []; s.cortadas = [];
    // La primera portada es la que pide el worker viejo al recargar; el nuevo se queda sin la suya.
    s.corta = (r) => r !== "/sw.js" && s.dadas.includes("/index.html");
    await page.reload();
    await expect.poll(() => s.dadas, { timeout: 15_000 }).toContain("/sw.js");
    await expect.poll(() => page.evaluate(async () => !!(await (await caches.open("mc-antes")).match("./__antes"))), { timeout: 15_000 }).toBe(true);
    s.dadas = []; s.corta = (r) => r === "/sw.js" || s.dadas.includes("/index.html");
    page = await cierraYabre(page, context, s.url + puertas[1]);
    await expect.poll(() => s.dadas, { timeout: 15_000 }).toContain("/index.html");
    await page.waitForTimeout(2000);
    const suyas = await page.evaluate(async () => {
      const c = await caches.open((await caches.keys()).find((k) => k.startsWith("micartera-")));
      return Promise.all(["./", "./index.html"].map(async (u) => (await (await c.match(u)).text()).match(/APP_VERSION: ?"([^"]+)"/)[1]));
    });
    expect(suyas).toEqual(["9.99.999", "9.99.999"]);
    s.corta = () => true;
    const otra = await cierraYabre(page, context, s.url + puertas[1]);
    expect(await abierta(otra)).toBe("anterior");
    await conversorAbre(otra);
    s.corta = () => false;
    const conRed = await cierraYabre(otra, context, s.url + puertas[1]);
    await expect.poll(() => estadoSw(conRed), { timeout: 20_000 }).toBe("installed,activated");
    s.corta = () => true;
    const fin = await cierraYabre(conRed, context, s.url + puertas[0]);
    expect(await abierta(fin)).toBe("nueva");
    await conversorAbre(fin);
    expect(await fin.evaluate(() => caches.has("mc-antes"))).toBe(false);
  } finally { await context.close(); await s.cierra(); }
});

/* Qué guarda la app desde que se llama. Al abrir hay dos guardados de fondo, con la versión entera también: la fecha de la
   copia del día y los sellos de la nube. Todo lo demás (suscripciones, compartido, recibos, gastos, borrados) tiene que quedar idéntico. */
const DE_FONDO = ["_goalSync", "_planSync", "_stateSync", "lastBackup"];
async function vigilaGuardado(page) {
  await page.evaluate((fondo) => {
    const de = Storage.prototype.setItem, K = "micartera_v3", lee = () => JSON.parse(localStorage.getItem(K));
    const datos = () => { const e = lee(); fondo.forEach((k) => delete e[k]); return JSON.stringify([Object.entries(e).sort(), localStorage.getItem(K + "_exp")]); };
    const antes = datos(), claves = new Set();
    window.__guardado = () => ({ igual: datos() === antes, claves: [...claves].sort() });
    Storage.prototype.setItem = function (k, v) {
      if (k === K) { const a = lee(), b = JSON.parse(v); for (const q of Object.keys({ ...a, ...b })) if (JSON.stringify(a[q]) !== JSON.stringify(b[q])) claves.add(q); }
      return de.apply(this, arguments);
    };
  }, DE_FONDO);
}
const guardado = (page) => expect.poll(() => page.evaluate(() => window.__guardado()), { timeout: 20_000 }).toEqual({ igual: true, claves: DE_FONDO });
async function abreSubs(page) {
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await page.locator('[data-gx-tab="subs"]').first().click();
}

/* Lo que queda: las dos portadas pisadas y del worker nuevo, nada. No hay anterior que reponer: se ve la nueva con los trozos de
   la otra, o sin ellos. Lo que falta lo dice, no sale vacío, y se completa solo al volver la red (24/12/2026). */
test("con las dos portadas pisadas y sin el worker nuevo: lo que falta dice que la actualización está incompleta, no escribe y se completa solo", async ({ context }) => {
  test.setTimeout(240_000);
  const dia = new Date().toISOString().slice(0, 10);
  context.siembra = { fixed: [{ id: "fx1", name: "Musica sintetica", amount: 9.99, freq: "mes", day: 12, account: "e2e", category: "suscripciones" }],
    shared: [{ id: "vj1", name: "Viaje sintetico", emoji: "✈️", people: ["Yo", "Ana"], expenses: [{ id: "x1", desc: "Vuelos", amount: 40, payer: "Yo", parts: ["Yo", "Ana"], date: dia + "T12:00:00Z" }] }] };
  const s = await servidor(true), medias = (p) => p.getByTestId("trozo-medias"), subs = (p) => p.getByTestId("gastos-subs-falta");
  const gastos = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3_exp") || "[]").filter((g) => Number(g.amount) === 73).length);
  try {
    let page = await primeraVez(context, s.url);
    s.nueva = true; s.corta = (r) => r !== "/index.html";
    for (const puerta of ["", "index.html"]) {
      s.dadas = []; page = await cierraYabre(page, context, s.url + puerta);
      await expect.poll(() => s.dadas, { timeout: 15_000 }).toContain("/index.html");
      await page.waitForTimeout(2000);
    }
    s.corta = () => true;
    page = await cierraYabre(page, context, s.url + "index.html");
    expect(await abierta(page)).toBe("nueva");
    // Apuntar sin red sigue igual, y queda al reabrir.
    await page.locator(".botnav-fab").click();
    await page.waitForTimeout(700);
    for (const n of ["7", "3"]) await page.locator(".v4-keys button").filter({ hasText: new RegExp("^" + n + "$") }).first().click();
    await page.locator(".v4-exp-sheet > .v4-cta").click();
    await expect.poll(() => gastos(page), { timeout: 10_000 }).toBe(1);
    page = await cierraYabre(page, context, s.url);
    await vigilaGuardado(page);
    expect(await gastos(page)).toBe(1);
    expect(await page.evaluate(() => window.__trozoViejo), "se ha ejecutado un trozo de la anterior").toBeUndefined();

    // El texto que la otra no tenía sale en blanco, no con su clave.
    expect(await page.evaluate(() => t("tab_cartera"))).toBe("");
    expect(await page.evaluate(() => document.body.innerText.match(/\b[a-z0-9]+_[a-z0-9_]+\b/g)), "claves a la vista").toBeNull();
    // Lo que se abre de un toque y no es una pantalla: la ayuda, el informe del mes y la despensa de Inicio.
    const cuadro = page.locator(".tabsheet").filter({ hasText: "Actualización incompleta" });
    await page.locator(".page-live .ardilla").click();
    await expect(cuadro).toBeVisible({ timeout: 15_000 });
    await cuadro.getByRole("button", { name: "Reintentar" }).click();
    await expect(cuadro).toHaveCount(0);
    await expect(cuadro).toBeVisible({ timeout: 15_000 });
    await cuadro.getByRole("button", { name: "Cerrar" }).click();
    await expect(cuadro).toHaveCount(0);
    await page.evaluate(() => { shareMonthReport({}, {}); });
    await expect(cuadro).toBeVisible({ timeout: 15_000 });
    await cuadro.getByRole("button", { name: "Cerrar" }).click();
    await expect(cuadro).toHaveCount(0);
    await page.evaluate(() => { window.__desp = ReactDOM.createRoot(document.body.appendChild(document.createElement("div"))); window.__desp.render(React.createElement(DespensaPuerta, { agotado: true })); });
    await expect(page.getByTestId("despensa-falta")).toContainText("Actualización incompleta", { timeout: 15_000 });
    await page.evaluate(() => window.__desp.unmount());

    await abreSubs(page);
    await expect(subs(page)).toContainText("Actualización incompleta", { timeout: 20_000 });
    await expect(page.getByTestId("gastos-estado").first()).toHaveText("Actualización incompleta");
    await expect(page.getByTestId("gastos-cifra"), "ni un cero ni una raya").toHaveCount(0);
    await expect(page.getByTestId("gastos-subs-globo")).toHaveCount(0);
    await page.evaluate(() => { window.__laMisma = 1; });
    await subs(page).getByRole("button", { name: "Reintentar" }).click();
    await expect(subs(page).getByRole("button", { name: "Reintentar" })).toBeEnabled({ timeout: 15_000 });
    await expect(subs(page)).toBeVisible();
    await abreCompartido(page);
    await expect(medias(page)).toContainText("Actualización incompleta", { timeout: 15_000 });
    await medias(page).getByRole("button", { name: "Cerrar" }).click();
    await expect(medias(page)).toHaveCount(0);
    await abreCompartido(page);
    await expect(medias(page)).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(2000);
    await guardado(page);

    // Vuelve la red con la pantalla abierta: pasa sola a la de verdad, sin recargar.
    s.corta = () => false;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(medias(page)).toHaveCount(0, { timeout: 40_000 });
    expect(await page.evaluate(() => [window.__laMisma, typeof window.Shared])).toEqual([1, "function"]);
    await expect(subs(page)).toHaveCount(0, { timeout: 20_000 });
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith("micartera-")).join()), { timeout: 40_000 }).toMatch(/^micartera-9\.99\.999-[^,]*$/);
    await expect.poll(() => page.evaluate(() => window.mcMedias)).toBe(false);
    // Los textos de la otra se cambian por los suyos, sin recargar, y lo que faltaba abre.
    await expect.poll(() => page.evaluate(() => t("tab_cartera"))).not.toBe("");
    await expect(page.locator('.botnav-tab[data-tour="cartera"]')).toContainText("Cartera");
    expect(await page.evaluate(() => window.__laMisma)).toBe(1);
    s.corta = () => true;
    page = await cierraYabre(page, context, s.url + "index.html");
    expect(await abierta(page)).toBe("nueva");
    // La versión entera, con el mismo recorrido: sale lo suyo y guarda lo mismo.
    await vigilaGuardado(page);
    expect(await gastos(page)).toBe(1);
    await abreSubs(page);
    await expect(page.getByTestId("gastos-subs").first()).toContainText("Musica sintetica", { timeout: 20_000 });
    await expect(page.getByTestId("gastos-cifra").first()).toBeVisible();
    await expect(subs(page)).toHaveCount(0);
    await abreCompartido(page);
    await expect(page.getByText("Viaje sintetico").first()).toBeVisible({ timeout: 15_000 });
    await expect(medias(page)).toHaveCount(0);
    await page.waitForTimeout(2000);
    await guardado(page);
  } finally { await context.close(); await s.cierra(); }
});

test("la red cae mientras se instala la versión nueva: la anterior no se borra y su conversor abre", async ({ context }) => {
  test.setTimeout(90_000);
  const s = await servidor();
  try {
    const page = await primeraVez(context, s.url);
    s.nueva = true;
    s.corta = (r) => r === TROZO;
    await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); });
    await expect.poll(() => s.cortadas, { timeout: 15_000 }).toContain(TROZO);
    await expect.poll(() => estadoSw(page), { timeout: 20_000 }).toBe("activated");
    s.corta = () => true;
    const otra = await cierraYabre(page, context, s.url);
    await conversorAbre(otra);
    expect(await abierta(otra)).toBe("anterior");
  } finally { await context.close(); await s.cierra(); }
});

const LIBRERIA = "/vendor/supabase.min.js";
async function abreCompartido(page) {
  await page.locator('[data-tour="cartera"]').click();
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-shared")));
}
test("la red cae antes de la librería de la nube: sigue la anterior y Compartido abre sin red", async ({ context }) => {
  test.setTimeout(90_000);
  const s = await servidor();
  try {
    const page = await primeraVez(context, s.url);
    s.nueva = true;
    s.corta = (r) => r === LIBRERIA;
    await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); });
    await expect.poll(() => s.cortadas, { timeout: 15_000 }).toContain(LIBRERIA);
    await expect.poll(() => estadoSw(page), { timeout: 20_000 }).toBe("activated");
    s.corta = () => true;
    const otra = await cierraYabre(page, context, s.url);
    await abreCompartido(otra);
    await expect(otra.getByText("🏠 Hogar y gastos compartidos").first()).toBeVisible({ timeout: 10_000 });
    expect(await abierta(otra)).toBe("anterior");
  } finally { await context.close(); await s.cierra(); }
});

test("sin la librería de la nube, Compartido avisa en vez de no hacer nada", async ({ context }) => {
  const s = await servidor();
  try {
    s.corta = (r) => r === LIBRERIA;
    const page = await abre(context, s.url);
    await abreCompartido(page);
    await expect(page.locator(".toast")).toHaveText(await page.evaluate(() => t("err_offline")));
  } finally { await context.close(); await s.cierra(); }
});

test("con red de principio a fin entra la nueva, y sin red su conversor también abre", async ({ context }) => {
  test.setTimeout(90_000);
  const s = await servidor();
  try {
    const page = await primeraVez(context, s.url);
    s.nueva = true;
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
    await expect.poll(() => estadoSw(page), { timeout: 20_000 }).toBe("installed,activated");
    s.corta = () => true;
    const otra = await cierraYabre(page, context, s.url);
    await conversorAbre(otra);
    expect(await abierta(otra)).toBe("nueva");
  } finally { await context.close(); await s.cierra(); }
});

/* El enlace del correo se perdía (24/12/2026): la nube quita la sesión de la dirección nada más leerla, la página nueva
   no veía ya ningún enlace, reponía la versión anterior y recargaba. Basta la anterior abierta con la nueva ya bajada. */
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
for (const tipo of ["recovery", "magiclink"]) test("enlace del correo con la versión anterior abierta y la nueva bajada: no se pierde (" + tipo + ")", async ({ context }) => {
  test.setTimeout(90_000);
  const s = await servidor(true);
  try {
    const user = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "uno@example.test", app_metadata: {}, user_metadata: {}, created_at: "2026-12-01T00:00:00Z" };
    const exp = Math.floor(Date.now() / 1000) + 3600, pase = [b64({ alg: "HS256", typ: "JWT" }), b64({ sub: user.id, aud: user.aud, role: user.role, email: user.email, exp }), "x"].join(".");
    await context.route(/supabase\.co/, async (r) => {
      await new Promise((ok) => setTimeout(ok, 300));
      await r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, json: new URL(r.request().url()).pathname === "/auth/v1/user" ? user : [] });
    });
    const vieja = await primeraVez(context, s.url);
    s.nueva = true; s.dadas = [];
    await vieja.reload();
    await expect.poll(() => estadoSw(vieja), { timeout: 20_000 }).toBe("installed,activated");
    const page = await context.newPage();
    await page.goto(s.url + "#access_token=" + pase + "&expires_at=" + exp + "&expires_in=3600&refresh_token=inventado&token_type=bearer&type=" + tipo);
    await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
    await expect.poll(() => page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /auth-token$/.test(x)); return k ? JSON.parse(localStorage.getItem(k)).user.email : ""; }), { timeout: 15_000 }).toBe(user.email);
    expect(await abierta(page)).toBe("nueva");
    expect(page.url()).not.toContain("access_token");
    if (tipo === "recovery") await expect(page.getByText("Nueva contraseña", { exact: true })).toBeVisible();
  } finally { await context.close(); await s.cierra(); }
});

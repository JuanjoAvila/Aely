import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { comprobarCsp, sellarCsp } from "../scripts/csp-sellar.mjs";
import { nubeFalsa } from "./helpers/nube-falsa.mjs";
import { crea } from "./helpers/bienvenida.mjs";
import { empieza, cierraAvisos } from "./helpers/sesion.mjs";

/* La red se corta a mitad de una actualización (Chatin, 23/12/2026). El index nuevo se guardaba antes que
   sus trozos: al reabrir sin red, la pantalla que va aparte no abría y en la versión anterior sí. Aquí se
   pasa de una versión a otra con el service worker de verdad; en la nueva el conversor vive en otro fichero,
   que es el que no llega. Servidor propio: `page.route` no ve lo que pide el worker al instalarse. */
const NUEVA = "9.99.999-red-cortada", TROZO = "/conversor-nuevo.js";
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };

// El worker que tienen los aparatos con la 4.26.330: guarda la portada nueva nada más bajar, sin mirar sus trozos.
// La 4.26.330 llevaba Ajustes dentro de la portada. Aquí la versión anterior se hace con la portada de hoy, que lo pide
// aparte (26/12/2026): su worker lo guarda como guardaba los demás trozos de la suya. Lo que hace el worker no se toca.
const SW330 = fs.readFileSync(path.resolve("tests/fixtures/sw-4.26.330.txt"), "utf8").replace('"./conversor.js"', '"./conversor.js", "./ajustes.js"');

/** Con `de330`, la versión anterior lleva ese worker, y cada una su número en la portada y en la caché, como publicadas. */
async function servidor(de330 = false) {
  const raiz = path.resolve("public"), s = { nueva: false, corta: () => false, dadas: [], cortadas: [], colgadas: [] };
  const sellada = !comprobarCsp(fs.readFileSync(path.join(raiz, "index.html"), "utf8")).length;
  const srv = http.createServer((req, res) => {
    let ruta = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (ruta.endsWith("/")) ruta += "index.html";
    if (s.cuelga && s.cuelga(ruta)) { s.colgadas.push(req.socket); return; }   // red lentísima: ni contesta ni corta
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
    if (s.cambia) cuerpo = s.cambia(ruta, cuerpo);
    s.dadas.push(ruta);
    res.writeHead(200, { "content-type": TIPOS[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(cuerpo);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  s.url = `http://127.0.0.1:${srv.address().port}/`;
  s.suelta = () => { s.cuelga = null; s.colgadas.splice(0).forEach((x) => x.destroy()); };
  s.cierra = () => { srv.closeAllConnections(); return new Promise((ok) => srv.close(ok)); };
  return s;
}

async function abre(context, url) {
  const page = await context.newPage();
  if (context.antes) await page.addInitScript(context.antes);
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
    // El worker viejo guarda la portada después de darla y sin `waitUntil`: en una máquina cargada el navegador lo apaga antes y no
    // la guarda nunca, por mucho que se espere (3 de 18 en la nube, 27/12/2026). Se le vuelve a pedir, que es solo preparar el daño.
    const suyas = () => page.evaluate(async () => {
      const c = await caches.open((await caches.keys()).find((k) => k.startsWith("micartera-")));
      return Promise.all(["./", "./index.html"].map(async (u) => (await (await c.match(u)).text()).match(/APP_VERSION: ?"([^"]+)"/)[1]));
    });
    const pisadas = async () => {
      const v = await suyas();
      if (v.some((x) => x !== "9.99.999")) { s.dadas = []; await page.evaluate((u) => fetch(u).then((r) => r.text()), s.url + puertas[1]); }
      return v;
    };
    await expect.poll(pisadas, { timeout: 15_000, intervals: [1000] }).toEqual(["9.99.999", "9.99.999"]);
    s.corta = () => true;
    const otra = await cierraYabre(page, context, s.url + puertas[1]);
    expect(await abierta(otra)).toBe("anterior");
    await conversorAbre(otra);
    s.corta = () => false;
    const conRed = await cierraYabre(otra, context, s.url + puertas[1]);
    // Dos finales buenos. Con la máquina cargada `mcVersionEntera` se rinde a los 2 s, la página abre ya la nueva y
    // `_mcSignalUpdate` mete el worker sin aviso, a propósito: queda «activated» (dos caídas en la nube, 27/12/2026). Solo vale
    // así si la página es la nueva y queda una sola caché, la suya. Si se recarga mientras se mira, se vuelve a mirar.
    await expect.poll(async () => {
      try {
        const sw = await estadoSw(conRed);
        if (sw === "installed,activated") return "bien";
        const pagina = await abierta(conRed);
        const cajas = await conRed.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith("micartera-")).join());
        return sw === "activated" && pagina === "nueva" && /^micartera-9\.99\.999-[^,]*$/.test(cajas) ? "bien" : [sw, pagina, cajas].join(" | ");
      } catch (e) { return "recargando: " + e.message; }
    }, { timeout: 20_000 }).toBe("bien");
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
const guardado = (page, claves = DE_FONDO) => expect.poll(() => page.evaluate(() => window.__guardado()), { timeout: 20_000 }).toEqual({ igual: true, claves });
async function abreSubs(page) {
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await page.locator('[data-gx-tab="subs"]').first().click();
}

/** ms que pasan del toque a que la pantalla diga algo en `dicen`, medidos en la página: la espera de Playwright no cuenta. */
async function tarda(page, dicen, abre) {
  await page.evaluate((dicen) => {
    const t = window.__tarda = {};
    const mira = () => { if (t.de && document.querySelector(dicen)) t.ms = performance.now() - t.de; else requestAnimationFrame(mira); };
    const toca = () => { t.de = performance.now(); };
    document.addEventListener("click", toca, true); window.addEventListener("mc-open-shared", toca, true); mira();
  }, dicen);
  await abre(page);
  await expect.poll(() => page.evaluate(() => window.__tarda.ms || 0), { timeout: 20_000 }).toBeGreaterThan(0);
  const ms = Math.round(await page.evaluate(() => window.__tarda.ms)); console.log("tarda", dicen, ms); return ms;
}
const MEDIAS = '[data-testid="trozo-medias"]', FALTA = '[data-testid="gastos-subs-falta"]', ABRIENDO = '[data-testid="trozo-abriendo"]';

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
    // Sabiendo que falta, el aviso vuelve al instante: verlo cerrado es cuestión de suerte (25/12/2026). Se mira que sea otro.
    await cuadro.evaluate((el) => { el.dataset.viejo = "1"; });
    await cuadro.getByRole("button", { name: "Reintentar" }).click();
    await expect(page.locator(".tabsheet:not([data-viejo])").filter({ hasText: "Actualización incompleta" })).toBeVisible({ timeout: 15_000 });
    await expect(cuadro).toHaveCount(1);
    await cuadro.getByRole("button", { name: "Cerrar" }).click();
    await expect(cuadro).toHaveCount(0);
    await page.evaluate(() => { shareMonthReport({}, {}); });
    await expect(cuadro).toBeVisible({ timeout: 15_000 });
    await cuadro.getByRole("button", { name: "Cerrar" }).click();
    await expect(cuadro).toHaveCount(0);
    await page.evaluate(() => { window.__desp = ReactDOM.createRoot(document.body.appendChild(document.createElement("div"))); window.__desp.render(React.createElement(DespensaPuerta, { agotado: true })); });
    await expect(page.getByTestId("despensa-falta")).toContainText("Actualización incompleta", { timeout: 15_000 });
    await page.evaluate(() => window.__desp.unmount());

    expect(await tarda(page, FALTA, abreSubs), "Suscripciones, vacía").toBeLessThan(1000);
    await expect(subs(page)).toContainText("Actualización incompleta", { timeout: 20_000 });
    await expect(page.getByTestId("gastos-estado").first()).toHaveText("Actualización incompleta");
    await expect(page.getByTestId("gastos-cifra"), "ni un cero ni una raya").toHaveCount(0);
    await expect(page.getByTestId("gastos-subs-globo")).toHaveCount(0);
    await page.evaluate(() => { window.__laMisma = 1; });
    await subs(page).getByRole("button", { name: "Reintentar" }).click();
    await expect(subs(page).getByRole("button", { name: "Reintentar" })).toBeEnabled({ timeout: 15_000 });
    await expect(subs(page)).toBeVisible();
    expect(await tarda(page, MEDIAS, abreCompartido), "Compartido, solo con su título").toBeLessThan(1000);
    await expect(medias(page)).toContainText("Actualización incompleta", { timeout: 15_000 });
    await medias(page).getByRole("button", { name: "Cerrar" }).click();
    await expect(medias(page)).toHaveCount(0);
    // Con una red que ni contesta, primero dice que está abriendo y enseguida que falta.
    s.cuelga = () => true;
    expect(await tarda(page, ABRIENDO + "," + MEDIAS, abreCompartido), "Compartido, solo con su título y la red colgada").toBeLessThan(1000);
    await expect(medias(page)).toBeVisible({ timeout: 4000 });
    await medias(page).getByRole("button", { name: "Cerrar" }).click();
    s.suelta();
    await abreCompartido(page);
    await expect(medias(page)).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(2000);
    // Sin el trozo que une las metas la nube no se lee: ni sellos ni copia del día. Mejor nada que unir por el camino viejo (26/12/2026).
    await guardado(page, []);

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

/* Con una petición a medias, el worker viejo no deja entrar al nuevo hasta los 5 minutos aunque se le mande (24/12/2026, 3 de 22 desde
   la 4.26.330). Lo bajado ya tiene que servir: se corta la red con el nuevo aún esperando y todo abre. */
test("el worker viejo no suelta el mando: lo que ya bajó sirve sin esperarle", async ({ context }) => {
  test.setTimeout(150_000);
  context.siembra = { fixed: [{ id: "fx1", name: "Musica sintetica", amount: 9.99, freq: "mes", day: 12, account: "e2e", category: "suscripciones" }],
    shared: [{ id: "vj1", name: "Viaje sintetico", emoji: "✈️", people: ["Yo", "Ana"], expenses: [] }],
    expenses: [{ id: "g1", date: new Date().toISOString(), amount: 4, merchant: "Sintetico", category: "super", ent: "e2e", source: "manual" }] };
  const s = await servidor(true);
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
    await expect.poll(() => page.evaluate(() => window.mcMedias)).toBe(true);
    s.cuelga = (r) => r === "/colgada.json"; s.corta = () => false;
    await page.evaluate(() => { window.__laMisma = 1; fetch("./colgada.json").catch(() => {}); });
    await expect.poll(() => s.colgadas.length).toBe(1);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect.poll(() => estadoSw(page), { timeout: 30_000 }).toBe("installed,activated");
    await page.waitForTimeout(4000);
    expect(await estadoSw(page), "BANCO: el nuevo ha entrado y esto no prueba nada").toBe("installed,activated");
    // Todas, también las de pantallas que nadie ha tocado: esas no las refresca el worker viejo por su cuenta. `conversor.js` ya no existe en la nueva.
    expect(await page.evaluate(async () => {
      const c = await caches.open((await caches.keys()).find((k) => k.startsWith("micartera-"))), no = [];
      for (const q of await c.keys()) if (/^\/(?!conversor\.js)[\w-]+\.js$/.test(new URL(q.url).pathname) && !(await (await c.match(q)).text()).includes("mc:9.99.999-x")) no.push(new URL(q.url).pathname);
      return no;
    }), "siguen siendo de la anterior").toEqual([]);
    s.corta = () => true;
    await abreSubs(page);
    await expect(page.getByTestId("gastos-subs").first()).toContainText("Musica sintetica", { timeout: 10_000 });
    await expect(page.getByTestId("gastos-subs-falta")).toHaveCount(0);
    await abreCompartido(page);
    await expect(page.getByText("Viaje sintetico").first()).toBeVisible({ timeout: 10_000 });
    expect(await page.evaluate(() => window.__laMisma)).toBe(1);
    // Al soltarse el viejo entra el nuevo, sin recargar.
    s.suelta();
    await expect.poll(() => estadoSw(page), { timeout: 40_000 }).toBe("activated");
    await expect.poll(() => page.evaluate(() => window.mcMedias), { timeout: 10_000 }).toBe(false);
    expect(await page.evaluate(() => window.__laMisma)).toBe(1);
  } finally { await context.close(); await s.cierra(); }
});

// La puerta de verdad de las copias automáticas, sin pasar por Ajustes (allí hace falta cuenta). El conversor no sirve: su nombre nuevo solo está en lo bajado y el viejo lo encuentra.
const copias = (page) => page.evaluate(() => { ReactDOM.createRoot(document.body.appendChild(document.createElement("div")))
  .render(React.createElement(AutoBackupsPanel, { state: {}, uid: "e2e", showToast() {}, onClose() {} })); });

/* Y si la app se cierra a mitad de esa copia: sin red, lo copiado abre, lo que no lo dice, y la siguiente apertura la termina. Otra
   pestaña abierta impide que el nuevo entre al cerrar. */
test("la app se cierra a mitad de completarse: sin red no queda peor y la siguiente apertura termina", async ({ context }) => {
  test.setTimeout(150_000);
  context.siembra = { fixed: [{ id: "fx1", name: "Musica sintetica", amount: 9.99, freq: "mes", day: 12, account: "e2e", category: "suscripciones" }],
    expenses: [{ id: "g1", date: new Date().toISOString(), amount: 4, merchant: "Sintetico", category: "super", ent: "e2e", source: "manual" }] };
  const s = await servidor(true), esperando = (p) => p.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()).waiting);
  try {
    let page = await primeraVez(context, s.url);
    s.nueva = true; s.corta = (r) => r !== "/index.html";
    for (const puerta of ["", "index.html"]) {
      s.dadas = []; page = await cierraYabre(page, context, s.url + puerta);
      await expect.poll(() => s.dadas, { timeout: 15_000 }).toContain("/index.html");
      await page.waitForTimeout(2000);
    }
    const otra = await context.newPage(); await otra.goto(s.url + "logos/efectivo.svg");
    s.corta = () => true;
    // Solo llega a copiarse la pieza de Suscripciones.
    context.antes = () => { const de = Cache.prototype.put; Cache.prototype.put = function (q) { return /calendario-subs/.test(q.url || q) ? de.apply(this, arguments) : new Promise(() => {}); }; };
    page = await cierraYabre(page, context, s.url + "index.html");
    s.corta = () => false;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect.poll(() => esperando(page), { timeout: 30_000 }).toBe(true);
    await page.waitForTimeout(3000);
    s.corta = () => true;
    page = await cierraYabre(page, context, s.url + "index.html");
    expect(await esperando(page), "BANCO: el nuevo ha entrado y esto no prueba nada").toBe(true);
    expect(await abierta(page)).toBe("nueva");
    await abreSubs(page);
    await expect(page.getByTestId("gastos-subs").first()).toContainText("Musica sintetica", { timeout: 10_000 });
    await copias(page);
    await expect(page.locator(MEDIAS)).toContainText("Actualización incompleta");
    expect(await page.evaluate(() => typeof window.CopiasVisor), "BANCO: esa pieza ya estaba copiada").toBe("undefined");
    expect(await page.evaluate(() => window.__trozoViejo), "se ha ejecutado un trozo de la anterior").toBeUndefined();
    context.antes = null;
    page = await cierraYabre(page, context, s.url + "index.html");
    await copias(page);
    await expect.poll(() => page.evaluate(() => typeof window.CopiasVisor), { message: "no ha terminado la copia", timeout: 15_000 }).toBe("function");
    await expect(page.locator(MEDIAS)).toHaveCount(0);
    expect(await page.evaluate(() => window.__trozoViejo)).toBeUndefined();
  } finally { await context.close(); await s.cierra(); }
});

/* El almacén no falla ni contesta (Chatin, 25/12/2026): sin tope, ni entraba la nueva ni salía el botón, y volver a avisar no
   cambiaba nada. Se cuelga en los dos sitios de la cadena: al copiar las piezas y al mirar qué versión manda. */
for (const [donde, cuelga] of [
  ["al copiar las piezas", () => { Cache.prototype.put = () => new Promise(() => {}); }],
  ["al mirar qué versión manda", () => { CacheStorage.prototype.keys = () => new Promise(() => {}); }],
]) test("el almacén se cuelga " + donde + ": sale «Actualizar», como en la 4.26.330, y al tocarlo entra", async ({ context }) => {
  test.setTimeout(150_000);
  context.siembra = { expenses: [{ id: "g1", date: new Date().toISOString(), amount: 4, merchant: "Sintetico", category: "super", ent: "e2e", source: "manual" }] };
  const s = await servidor(true);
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
    await expect.poll(() => page.evaluate(() => window.mcMedias)).toBe(true);
    await page.evaluate(cuelga);
    await page.evaluate(() => { window.__laMisma = 1; window.__avisos = 0; window.addEventListener("mc-sw-update", () => { window.__avisos++; }); });
    s.corta = () => false;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect.poll(() => estadoSw(page), { timeout: 30_000 }).toBe("installed,activated");
    await expect.poll(() => page.evaluate(() => window.__avisos), { message: "ni entra ni sale el botón", timeout: 15_000 }).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.__laMisma), "se ha recargado sola").toBe(1);
    // Lo mismo que hace el botón.
    await Promise.all([page.waitForEvent("load", { timeout: 40_000 }), page.evaluate(() => { window.__mcApplyUpdate(); })]);
    await expect.poll(() => estadoSw(page), { timeout: 40_000 }).toBe("activated");
    await expect.poll(() => page.evaluate(() => window.mcMedias), { timeout: 10_000 }).toBe(false);
    expect(await abierta(page)).toBe("nueva");
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3_exp") || "[]").length), "gastos guardados").toBe(1);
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

/* La versión cambia EN MEDIO de recuperar la contraseña (Chatin, 24/12/2026): mientras la nube valida el enlace, o ya
   validado y sin guardar. El aparato lleva la cuenta A con dinero y el enlace es de B. Tiene que acabar pidiendo la
   contraseña de B y guardándola una sola vez, o diciendo que hace falta otro enlace; nunca callado ni tocando a A. */
const A = { email: "a@example.invalid", clave: "clave-inventada-de-a" };
const B = { id: "00000000-0000-4000-8000-0000000000b2", email: "b@example.invalid", clave: "clave-inventada-de-b" }, PUESTA = "contrasena-nueva-inventada";
const cargada = (page) => page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
const hoja = (page) => page.getByTestId("auth-nueva");
const roto = (page) => page.getByText("Este enlace no ha funcionado", { exact: true });
async function altaDeA(page) { // por pantalla, con 80 € en efectivo: así la app los guarda y los sube como suyos
  await crea(page, A.email, A.clave); await empieza(page); await cierraAvisos(page);
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  const raiz = page.locator(".page-scroll-host");
  await raiz.getByTestId("cartera-mas").click(); await raiz.getByRole("button", { name: "+ Efectivo" }).click();
  await page.locator(".tabsheet input").last().fill("80"); await page.locator(".tabsheet button").last().click();
}
async function apunta(page, cuando) { // qué portada y qué worker hay en cada apertura
  const x = await page.evaluate(async () => ({ portada: CONFIG.APP_VERSION, cachés: (await caches.keys()).map((k) => k.replace(/^micartera-|-2026.*$/g, "")).join() }));
  console.log("   " + cuando + ": portada " + x.portada + " · worker " + await estadoSw(page) + " · cachés " + x.cachés);
  return x.portada;
}
// Solo se cuenta: si falla, el mensaje no enseña qué se quedó ni dónde estaba escrito.
async function sinCredenciales(page, secretos) {
  const { entries } = await (await page.context().newCDPSession(page)).send("Page.getNavigationHistory");
  expect(entries.filter((e) => /access_token|refresh_token/.test(e.url) || secretos.some((x) => e.url.includes(x))).length, "en el historial").toBe(0);
  const n = await page.evaluate(async (secretos) => {
    const lleva = (x) => secretos.some((k) => String(x).includes(k)), o = { cachés: 0, disco: 0, miradas: 0 };
    for (const k of await caches.keys()) { const c = await caches.open(k); for (const q of await c.keys()) { o.miradas++; if (lleva(q.url) || lleva(await (await c.match(q)).text())) o.cachés++; } }
    for (const d of [localStorage, sessionStorage]) for (const k of Object.keys(d)) if (!/auth-token$/.test(k) && lleva(d.getItem(k))) o.disco++;
    return o; }, secretos);
  expect(n.miradas).toBeGreaterThan(5);
  expect([n.cachés, n.disco], "en las cachés y en el disco, fuera de la sesión de la librería").toEqual([0, 0]);
}

for (const cuando of ["validando", "validado"]) for (const donde of ["otra ventana", "la misma ventana"])
test("recuperar la contraseña de B con A dentro y la versión cambiando, enlace " + cuando + ", desde " + donde, async ({ context }) => {
  test.setTimeout(150_000);
  const s = await servidor(true);
  let suelta = () => {};
  try {
    const nube = await nubeFalsa(context), guardados = []; let espera = null, validando = 0;
    nube.usuarios.set(B.email, { ...B });
    const deA = () => JSON.stringify((nube.tablas.app_state || []).filter((f) => f.user_id === nube.usuarios.get(A.email).id).map((f) => (f.data.accounts || []).map((c) => c.ent + ":" + c.value)));
    await context.route("**/auth/v1/user", async (r) => {
      const q = r.request();
      if (q.method() === "PUT") guardados.push([JSON.parse(Buffer.from(q.headers().authorization.split(".")[1], "base64url").toString()).sub, q.postDataJSON().password === PUESTA]);
      else if (q.method() === "GET") { validando++; if (espera) await espera; }
      return r.fallback();
    });
    // A entra con la versión anterior, y la nueva se queda bajada y esperando.
    const a = await context.newPage(); await a.goto(s.url); await cargada(a);
    await expect.poll(() => estadoSw(a), { timeout: 20_000 }).toBe("activated");
    await altaDeA(a);
    await expect.poll(deA, { timeout: 20_000 }).toBe('[["efectivo:80"]]');
    s.nueva = true; await a.reload(); await cargada(a);
    await expect.poll(() => estadoSw(a), { timeout: 20_000 }).toBe("installed,activated");
    await apunta(a, "A, con la nueva esperando");

    if (cuando === "validando") espera = new Promise((ok) => { suelta = ok; });
    const antes = validando, exp = Math.floor(Date.now() / 1000) + 3600;
    const pase = [b64({ alg: "HS256", typ: "JWT" }), b64({ sub: B.id, exp, role: "authenticated", email: B.email }), "firma-inventada"].join(".");
    const b = await context.newPage();
    await b.goto(s.url + "#access_token=" + pase + "&expires_at=" + exp + "&expires_in=3600&refresh_token=r-" + B.id + "&token_type=bearer&type=recovery");
    if (cuando === "validando") await expect.poll(() => validando, { timeout: 15_000 }).toBeGreaterThan(antes);
    else { await cargada(b); await expect(hoja(b)).toContainText(B.email, { timeout: 15_000 }); }
    await apunta(b, "B, enlace " + cuando);

    // B ya es la versión nueva y el worker que manda, el de antes: el nuevo entra solo, sin recargar ninguna ventana ni
    // soltar el enlace (24/12/2026; antes esperaba al botón).
    for (const p of [a, b]) await p.evaluate(() => { window.__sinRecargar = true; });
    await expect.poll(() => estadoSw(b), { timeout: 20_000 }).toBe("activated");
    if (cuando === "validado") await expect(hoja(b)).toContainText(B.email);
    for (const p of [a, b]) expect(await p.evaluate(() => window.__sinRecargar === true), "se ha recargado sola").toBe(true);
    // Y el botón «Actualizar» de la app, con el cambio ya hecho, recarga esa ventana.
    const pulsa = donde === "otra ventana" ? a : b, vuelve = pulsa.waitForEvent("load", { timeout: 20_000 });
    await pulsa.evaluate(() => { window.__mcApplyUpdate(); }); await vuelve;
    await expect.poll(() => estadoSw(pulsa), { timeout: 20_000 }).toBe("activated");
    suelta(); espera = null;
    await cargada(b); await cargada(a);
    expect(await apunta(b, "B, tras el cambio")).toBe("9.99.999");

    await expect(hoja(b).or(roto(b)), "ni la contraseña de B ni un aviso: el enlace se ha perdido callado").toBeVisible({ timeout: 15_000 });
    const pide = await hoja(b).count();
    // Recargada a media validación, del enlace ya no queda nada: toca decirlo. En los demás casos sigue valiendo.
    expect(pide).toBe(cuando === "validando" && donde === "la misma ventana" ? 0 : 1);
    await expect(roto(a), "la otra ventana no lo dice").toHaveCount(0);
    console.log("   acaba en: " + (pide ? "contraseña nueva" : "aviso de pedir otro enlace"));
    if (pide) {
      await expect(hoja(b)).toContainText(B.email);
      await b.locator('input[autocomplete="new-password"]').fill(PUESTA);
      await b.getByRole("button", { name: "Guardar contraseña" }).click();
      await expect(hoja(b)).toHaveCount(0); await expect(hoja(a)).toHaveCount(0);
    }
    await b.waitForTimeout(4000);
    expect(guardados, "un solo guardado, y de B").toEqual(pide ? [[B.id, true]] : []);
    await b.reload(); await cargada(b); await b.waitForTimeout(3000);
    expect(await apunta(b, "B, al reabrir")).toBe("9.99.999");
    await expect(hoja(b), "no se vuelve a pedir").toHaveCount(0);
    await expect(roto(b), "se dice una sola vez").toHaveCount(0);
    expect(guardados.length).toBe(pide ? 1 : 0);
    expect(deA(), "la nube de A sigue igual").toBe('[["efectivo:80"]]');
    expect(nube.tablas.app_state.filter((f) => f.user_id === B.id && JSON.stringify(f.data.accounts || []).includes("efectivo")).length, "ni a B le llega lo de A").toBe(0);
    await sinCredenciales(b, [pase, "r-" + B.id, PUESTA]); await sinCredenciales(a, [pase, "r-" + B.id, PUESTA]);
  } finally { suelta(); await context.close(); await s.cierra(); }
});

/* LA UNIÓN DE LAS METAS VA EN UN TROZO (metas-nube.js, 26/12/2026) Y PUEDE NO LLEGAR. Aquí con el `trozoCarga` de verdad, un
   cambio de este móvil sin subir y otro del otro móvil en la nube. Mientras falta no se sube nada ni se pierde lo de aquí, y al
   llegar se juntan los dos. El worker de la 4.26.330 no lo lleva en su lista: es el que no lo tiene guardado. */
const METAS = "/metas-nube.js";
async function conMetaSinSubir(context, s) {
  const nube = await nubeFalsa(context), n = { escritas: 0, corta: false };
  await context.route("**/rest/v1/app_state**", (r) => {
    if (n.corta) return r.abort();
    if (!["GET", "OPTIONS"].includes(r.request().method())) n.escritas++;
    return r.fallback();
  });
  n.fila = () => (nube.tablas.app_state || [])[0];
  n.meta = () => { const g = ((n.fila() || { data: {} }).data.goals || [])[0]; return g ? g.name + ":" + g.saved : ""; };
  // Con la app cerrada, sobre lo que dejó guardado: es quien apunta y cierra antes de que suba.
  n.toca = async (que) => { const p = await context.newPage(); await p.goto(s.url + "release-notes.json"); const r = await p.evaluate(que); await p.close(); return r; };
  const page = await context.newPage(); await page.goto(s.url); await cargada(page);
  await altaDeA(page);
  await expect.poll(() => JSON.stringify((n.fila() || { data: {} }).data.accounts || []), { timeout: 20_000 }).toContain("80");
  await page.close();
  await n.toca(() => { const e = JSON.parse(localStorage.micartera_v3); e.goals = [{ id: "g1", name: "Meta sintetica", target: 1000, saved: 100, done: false }]; e._savedAt = Date.now(); localStorage.micartera_v3 = JSON.stringify(e); });
  const otra = await context.newPage(); await otra.goto(s.url); await cargada(otra);
  await expect.poll(n.meta, { timeout: 20_000 }).toBe("Meta sintetica:100");
  await otra.waitForTimeout(2500); await otra.close();
  n.cambia = async () => {
    await n.toca(() => { const e = JSON.parse(localStorage.micartera_v3); e.goals[0].saved = 150; e._savedAt = Date.now(); localStorage.micartera_v3 = JSON.stringify(e); });
    const f = n.fila(); f.data = JSON.parse(JSON.stringify(f.data)); f.data.goals[0].name = "Meta del otro"; f.data._savedAt = Date.now(); f.updated_at = new Date().toISOString();
    n.escritas = 0;
  };
  return n;
}
const metaAqui = (page) => page.evaluate(() => { const g = (loadState().goals || [])[0]; return g ? g.name + ":" + g.saved : ""; });
const olvidaTrozo = (n) => n.toca(async () => { for (const k of await caches.keys()) await (await caches.open(k)).delete("./metas-nube.js"); });
const LLEGA = {
  "cortado": (s) => { s.corta = (r) => r === METAS; },
  "a medias": (s) => { s.cambia = (r, x) => (r === METAS ? x.slice(0, x.length >> 1) : x); },
  "con una página en su lugar": (s) => { s.cambia = (r, x) => (r === METAS ? Buffer.from("<!doctype html><title>404</title>") : x); },
};
for (const conWorker of [true, false]) test.describe("metas sin su trozo, " + (conWorker ? "con el worker de la 4.26.330" : "sin worker"), () => {
  test.use({ serviceWorkers: conWorker ? "allow" : "block" });
  for (const como of Object.keys(LLEGA)) test("llega " + como + ": no se sube ni se pierde nada, se sigue pidiendo y al final se juntan", async ({ context }) => {
    test.setTimeout(200_000);
    const s = await servidor(true), pedidas = () => s.dadas.concat(s.cortadas).filter((r) => r === METAS).length;
    try {
      const n = await conMetaSinSubir(context, s);
      await n.cambia(); if (conWorker) await olvidaTrozo(n);
      s.dadas = []; s.cortadas = []; LLEGA[como](s);
      let page = await context.newPage(); await page.goto(s.url); await cargada(page);
      await expect.poll(pedidas, { timeout: 15_000 }).toBeGreaterThan(1);
      await page.waitForTimeout(9000);
      expect(await page.evaluate(() => typeof window.goalSyncPull)).toBe("undefined");
      // Volver a la app lo pide otra vez, las veces que haga falta.
      for (let i = 0; i < 2; i++) {
        const antes = pedidas(); await page.evaluate(() => { window.__laMisma = 1; document.dispatchEvent(new Event("visibilitychange")); });
        await expect.poll(pedidas, { timeout: 15_000 }).toBeGreaterThan(antes);
        await page.waitForTimeout(9000);
      }
      expect([n.escritas, n.meta(), await metaAqui(page)]).toEqual([0, "Meta del otro:100", "Meta sintetica:150"]);
      s.corta = () => false; s.cambia = null;
      const vuelve = () => page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
      if (conWorker && como !== "cortado") {
        /* El worker de la 330 guarda lo que llegue con un 200, también lo roto, y con cada `?v=` una copia más: da siempre la primera.
           Con él no se cura aunque el servidor ya esté bien; sigue sin subir ni perder nada. Lo cura el worker nuevo, que estrena caché. */
        s.nueva = true; await page.reload(); await cargada(page);
        await expect.poll(() => estadoSw(page), { timeout: 30_000 }).toBe("installed,activated");
        await vuelve(); await page.waitForTimeout(9000);
        expect([n.escritas, n.meta(), await metaAqui(page)]).toEqual([0, "Meta del otro:100", "Meta sintetica:150"]);
        await page.close(); await new Promise((ok) => setTimeout(ok, 2000));
        page = await context.newPage(); await page.goto(s.url); await cargada(page);
        await expect.poll(n.meta, { timeout: 20_000 }).toBe("Meta del otro:150");
        expect(await metaAqui(page)).toBe("Meta del otro:150");
        return;
      }
      await expect.poll(async () => { if (n.meta() !== "Meta del otro:150") await vuelve(); return n.meta(); }, { timeout: 60_000, intervals: [9000] }).toBe("Meta del otro:150");
      expect([await metaAqui(page), await page.evaluate(() => window.__laMisma)]).toEqual(["Meta del otro:150", 1]);
    } finally { await context.close(); await s.cierra(); }
  });
  test("falla una vez: el reintento lo trae solo", async ({ context }) => {
    test.setTimeout(120_000);
    const s = await servidor(true);
    try {
      const n = await conMetaSinSubir(context, s);
      await n.cambia(); if (conWorker) await olvidaTrozo(n);
      s.cortadas = []; s.corta = (r) => r === METAS && !s.cortadas.length;
      const page = await context.newPage(); await page.goto(s.url); await cargada(page);
      await expect.poll(n.meta, { timeout: 20_000 }).toBe("Meta del otro:150");
      expect([s.cortadas, await metaAqui(page)]).toEqual([[METAS], "Meta del otro:150"]);
    } finally { await context.close(); await s.cierra(); }
  });
});

test("se actualiza la app con una meta sin subir: sube con la versión nueva, y su trozo sale del paquete", async ({ context }) => {
  test.setTimeout(150_000);
  const s = await servidor(true);
  try {
    const n = await conMetaSinSubir(context, s);
    await n.cambia(); n.corta = true;
    let page = await context.newPage(); await page.goto(s.url); await cargada(page);
    s.nueva = true; await page.reload(); await cargada(page);
    await expect.poll(() => estadoSw(page), { timeout: 30_000 }).toBe("installed,activated");
    expect([n.escritas, n.meta(), await metaAqui(page)]).toEqual([0, "Meta del otro:100", "Meta sintetica:150"]);
    await page.close(); await new Promise((ok) => setTimeout(ok, 2000));
    s.corta = (r) => r === METAS; n.corta = false;
    page = await context.newPage(); await page.goto(s.url); await cargada(page);
    expect(await page.evaluate(() => CONFIG.APP_VERSION)).toBe("9.99.999");
    await expect.poll(n.meta, { timeout: 20_000 }).toBe("Meta del otro:150");
    expect(await metaAqui(page)).toBe("Meta del otro:150");
  } finally { await context.close(); await s.cierra(); }
});

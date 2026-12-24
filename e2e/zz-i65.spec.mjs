import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { comprobarCsp, sellarCsp } from "../scripts/csp-sellar.mjs";
import { nubeFalsa } from "./helpers/nube-falsa.mjs";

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
    // El sello de `stamp-version` en la nueva. La anterior es de antes del sello, y uno de sus trozos deja rastro si se ejecuta.
    if (de330 && ruta === "/index.html") cuerpo = cuerpo.replace(/<html([^>]*?)(?: data-mc="[^"]*")?>/, s.nueva ? '<html$1 data-mc="9.99.999-x">' : "<html$1>");
    else if (de330 && /^\/[\w-]+\.js$/.test(ruta) && ruta !== "/sw.js") cuerpo = (!s.nueva && ruta === "/ardilla.js" ? "window.__trozoViejo=1;" : "") +
      cuerpo.toString("utf8").replace(/\n\/\*mc:[^*]*\*\/\n$/, "") + (s.nueva ? "\n/*mc:9.99.999-x*/\n" : "");
    else if (de330 && ruta.startsWith("/i18n/")) cuerpo = JSON.stringify({ ...JSON.parse(cuerpo), _v: s.nueva ? "mc:9.99.999-x" : undefined });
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
  await seedLoggedInDashboard(page, { __seedOnce: true, settings: { lang: "es", autoPrices: false } });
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

async function abreCompartido(page) {
  await page.locator('[data-tour="cartera"]').click();
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-shared")));
}

for (const modo of ["hueco", "sana"]) test("sonda " + modo, async ({ context }) => {
  test.setTimeout(170_000);
  const s = await servidor(true), di = (...a) => console.log("R|" + modo + "|" + a.join(" "));
  try {
    let page = await primeraVez(context, s.url);
    s.nueva = true; s.corta = modo === "hueco" ? (r) => r !== "/index.html" : () => false;
    for (const puerta of ["", "index.html"]) { page = await cierraYabre(page, context, s.url + puerta); await page.waitForTimeout(5000); }
    s.corta = () => true;
    page = await cierraYabre(page, context, s.url + "index.html"); di("ve", await abierta(page), "mcMedias", await page.evaluate(() => window.mcMedias));
    await page.locator(".botnav-fab").click(); await page.waitForTimeout(700);
    for (const n of ["7", "3"]) await page.locator(".v4-keys button").filter({ hasText: new RegExp("^" + n + "$") }).first().click();
    await page.locator(".v4-exp-sheet > .v4-cta").click(); await page.waitForTimeout(2500);
    page = await cierraYabre(page, context, s.url);
    await page.evaluate(() => {
      window.__paso = "reabierta"; window.__e = []; const t0 = performance.now(), de = Storage.prototype.setItem, pilas = []; Error.stackTraceLimit = 40;
      const j = (x) => { try { return JSON.parse(x); } catch (e) { return x; } };
      Storage.prototype.setItem = function (k, v) {
        if (/^micartera/.test(k)) {
          const a = j(this.getItem(k)), b = j(v), c = [];
          if (a && b && typeof a === "object" && !Array.isArray(b)) for (const q of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = JSON.stringify(a[q]), y = JSON.stringify(b[q]); if (x !== y) c.push(q + ": " + String(x).slice(0, 160) + " => " + String(y).slice(0, 160)); }
          else if (this.getItem(k) !== v) c.push("cambia " + String(v).length);
          window.__e.push(Math.round(performance.now() - t0) + "ms [" + window.__paso + "] " + k + " CAMBIA {" + c.join(" ; ") + "} PILA " + new Error().stack.split("\n").slice(2, 14).map((l) => l.trim().replace(/^at /, "").replace(/\(?http.*$/, "")).join("<"));
        }
        return de.apply(this, arguments);
      };
    });
    const paso = (n) => page.evaluate((n) => { window.__paso = n; }, n);
    await page.waitForTimeout(4000);
    await paso("gastos"); await page.locator('.botnav-tab[data-tour="gastos"]').click(); await page.waitForTimeout(4000);
    await paso("subs"); await page.locator('[data-gx-tab="subs"]').first().click(); await page.waitForTimeout(5000);
    if (modo === "hueco") { await paso("reintentar"); await page.getByTestId("gastos-subs-falta").getByRole("button", { name: "Reintentar" }).click(); await page.waitForTimeout(4000); }
    await paso("cartera"); await page.locator('[data-tour="cartera"]').click(); await page.waitForTimeout(4000);
    await paso("compartido"); await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-shared"))); await page.waitForTimeout(5000);
    if (modo === "hueco") { await paso("cerrar"); await page.getByTestId("trozo-medias").getByRole("button", { name: "Cerrar" }).click(); await page.waitForTimeout(3000); await paso("otra vez"); await abreCompartido(page); await page.waitForTimeout(5000); }
    for (const l of await page.evaluate(() => window.__e)) di(l);
    di("FIN");
  } finally { await context.close(); await s.cierra(); }
});

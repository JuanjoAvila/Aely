import { test, expect } from "@playwright/test";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* IMPORTAR EL FICHERO DE UN BRÓKER VA APARTE DEL INDEX (28/12/2026): src/lazy/importar-broker.js → public/importar-broker.js.
   Lo que hacen las dos pantallas ya lo cubren revolut-csv-import y broker-api. Aquí, lo que podía romper sacarlas: que sus
   dos puertas (el CSV de Revolut y la vista previa de la conexión de IBKR) abran con red, sin red tras la primera visita y
   con un service worker que no conoce el fichero, y que, si la pieza no está, lo digan, dejen reintentar y no escriban nada.
   Datos inventados: el XML es el de los tests del lector. */
const XML = fs.readFileSync(path.resolve("tests/fixtures/brokers/ibkr-flex.xml"), "utf8");
const CSV = ["Tipo,Producto,Fecha de inicio,Fecha de finalización,Descripción,Importe,Comisión,Divisa,State,Saldo",
  "Cambio,Actual,2025-08-28 15:56:48,2025-08-28 15:56:48,Conversión a XAU,0.033804,0.000338,XAU,COMPLETADO,0.033466"].join("\n");
const SIEMBRA = { __seedOnce: true,
  investments: [{ id: "oro", ent: "revolut", name: "Oro (XAU)", ticker: "XAU", shares: 0.03, cost: 100, value: 110 },
    { id: "vwce", ent: "ibkr", src: "api:ibkr", name: "VANGUARD FTSE ALL-WORLD", isin: "IE00BK5BQT80", fileSym: "VWCE", shares: 15, value: 1700, cost: 1500, costEur: 1500, cur: "EUR" }],
  settings: { brokersOn: ["ibkr", "revolut"], autoPrices: false },
  brokerApi: { ibkr: { known: ["IE00BK5BQT80"], pend: [], at: 0, asOf: "2024-11-14" } },
  __cloudRows: { broker_links: [{ broker: "ibkr", status: "active", last_sync: "2024-11-15T18:00:00Z", last_code: null, meta: { accounts: 1 } }] },
  __cloudFns: { "broker-sync": { data: { ok: true, broker: "ibkr", asOf: "2024-11-15", snapshot: true, flexXml: XML }, error: null } } };

const falta = (page) => page.getByTestId("broker-falta");
const enCache = (page) => page.evaluate(async () => {
  let n = 0;
  for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (r.url.endsWith("/importar-broker.js")) n++;
  return n;
});
const estado = (page) => page.evaluate(() => localStorage.getItem("micartera_v3"));
async function lista(page) {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}
// Hasta que la lectura de IBKR deja sus dos posiciones nuevas por revisar: sin ellas no hay vista previa que abrir.
async function entra(page, url = "/") {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await seedLoggedInDashboard(page, SIEMBRA);
  await page.goto(url);
  await lista(page);
  await page.waitForFunction(() => {
    const b = (JSON.parse(localStorage.getItem("micartera_v3") || "{}").brokerApi || {}).ibkr;
    return b && b.pend && b.pend.length === 2;
  }, null, { timeout: 15_000 });
  await page.waitForFunction(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: 30_000 });
  return errores;
}
async function bancos(page) {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: null } })));
  await expect(page.locator(".v4-banks-push")).toHaveClass(/open/, { timeout: 10_000 });
}
// Lo pintado sale del trozo: si la pantalla volviera al index, estos tests no estarían probando nada.
const delTrozo = (page, hoja) => page.evaluate((h) => typeof window[h] === "function", hoja);
const PUERTAS = {
  "el fichero de Revolut": {
    abre: (page) => page.locator('.v4-banks-push .bk-row[data-broker="revolut"]').click({ timeout: 10_000 }),
    async pinta(page) {
      const f = page.locator('.bk-ficha [data-broker-file="revolut"]');
      await f.locator("textarea").fill(CSV);
      await f.getByRole("button", { name: /Analizar/i }).click();
      await expect(f).toContainText("0.033466 onzas");
      expect(await delTrozo(page, "BrokerImportHoja")).toBe(true);
    },
  },
  "la vista previa de IBKR": {
    async abre(page) {
      const c = page.locator('[data-broker-api="ibkr"]');
      await c.locator(".bx-card-h").click();
      await c.locator('[data-act="bx-review"]').click();
    },
    async pinta(page) {
      await expect(page.locator('[data-broker-api="ibkr"] [data-bf-row]')).toHaveCount(2, { timeout: 10_000 });
      expect(await delTrozo(page, "BrokerFilePreviewHoja")).toBe(true);
    },
  },
};

for (const [nombre, puerta] of Object.entries(PUERTAS)) {
  test(nombre + ": con red abre, y su pantalla no va en el index", async ({ page }) => {
    const errores = await entra(page);
    const html = await page.evaluate(async () => (await fetch("./index.html")).text());
    expect(/function Broker(Import|FilePreview)Hoja\(/.test(html)).toBe(false);
    expect(await page.evaluate(() => typeof window.BrokerImportHoja)).toBe("undefined");
    await bancos(page);
    await puerta.abre(page);
    await puerta.pinta(page);
    await expect(falta(page)).toHaveCount(0);
    expect(errores).toEqual([]);
  });

  test(nombre + ": sin red tras la primera visita abre igual", async ({ page, context }) => {
    const errores = await entra(page);
    await expect.poll(() => enCache(page), { timeout: 30_000 }).toBeGreaterThan(0);
    await context.setOffline(true);
    await page.reload();
    await lista(page);
    await bancos(page);
    await puerta.abre(page);
    await puerta.pinta(page);
    expect(errores).toEqual([]);
  });

  test(nombre + ": con el trozo cortado lo dice, deja reintentar, no escribe nada y abre al volver la red", async ({ page, context }) => {
    // Sin el aviso de «ha vuelto la red», que lo reintenta solo: aquí se mira el botón.
    await page.addInitScript(() => window.addEventListener("online", (e) => e.stopImmediatePropagation(), true));
    const errores = await entra(page);
    await expect.poll(() => enCache(page), { timeout: 30_000 }).toBeGreaterThan(0);
    await page.evaluate(async () => { for (const k of await caches.keys()) await (await caches.open(k)).delete("./importar-broker.js"); });
    expect(await enCache(page)).toBe(0);
    await context.setOffline(true);
    await page.reload();
    await lista(page);
    await bancos(page);
    const antes = await estado(page), f = falta(page);
    await puerta.abre(page);
    await expect(f).toBeVisible({ timeout: 15_000 });
    await expect(f).toContainText("Tus datos siguen guardados");
    const boton = f.getByRole("button", { name: "Reintentar" }), cerrar = f.getByRole("button", { name: "Cerrar" });
    // La ficha de Revolut ya se cierra por su cabecera; la vista previa solo tiene esta salida.
    if (nombre === "la vista previa de IBKR") {
      await cerrar.click();
      await expect(f).toHaveCount(0);
      await page.locator('[data-broker-api="ibkr"] [data-act="bx-review"]').click();
      await expect(f).toBeVisible({ timeout: 15_000 });
    } else await expect(cerrar).toHaveCount(0);
    await boton.click();
    await expect(boton).toBeEnabled({ timeout: 15_000 });
    await expect(f).toBeVisible();
    expect(await estado(page), "nada escrito").toBe(antes);
    await context.setOffline(false);
    await boton.click();
    await puerta.pinta(page);
    await expect(f).toHaveCount(0);
    // Sin red, el worker contesta la portada a lo que no tiene, y la etiqueta del trozo la lee como código.
    expect(errores.filter((m) => !/Unexpected token/.test(m))).toEqual([]);
  });
}

/* El móvil que ya estaba: su worker es el de la 4.26.330, que no lleva este fichero en su lista. Servidor propio, porque
   `page.route` no ve lo que pide el worker al instalarse. */
test("con el service worker de una versión anterior: las dos puertas abren con red, y al entrar el nuevo, también sin ella", async ({ context }) => {
  test.setTimeout(90_000);
  const raiz = path.resolve("public"), viejo = fs.readFileSync(path.resolve("tests/fixtures/sw-4.26.330.txt"), "utf8");
  expect(viejo).not.toContain("importar-broker.js");
  let sw = viejo, corta = false;
  const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
  const srv = http.createServer((req, res) => {
    if (corta) { req.socket.destroy(); return; }
    let ruta = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (ruta === "/") ruta = "/index.html";
    const f = path.join(raiz, ruta);
    if (!f.startsWith(raiz) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": TIPOS[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(ruta === "/sw.js" ? sw : fs.readFileSync(f));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const url = `http://127.0.0.1:${srv.address().port}/`;
  const abreLasDos = async (page) => {
    await bancos(page);
    await PUERTAS["la vista previa de IBKR"].abre(page);
    await PUERTAS["la vista previa de IBKR"].pinta(page);
    await PUERTAS["el fichero de Revolut"].abre(page);
    await PUERTAS["el fichero de Revolut"].pinta(page);
    await expect(falta(page)).toHaveCount(0);
  };
  try {
    const page = await context.newPage(), errores = await entra(page, url);
    expect(await enCache(page), "el worker viejo no lo guarda por su cuenta").toBe(0);
    await abreLasDos(page);
    // Llega el worker nuevo. Se borra lo que dejó la visita de antes: lo tiene que traer él.
    await page.evaluate(async () => { for (const k of await caches.keys()) await (await caches.open(k)).delete("./importar-broker.js"); });
    sw = fs.readFileSync(path.join(raiz, "sw.js"), "utf8");
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
    await expect.poll(() => enCache(page), { timeout: 30_000 }).toBeGreaterThan(0);
    await page.close();
    await new Promise((ok) => setTimeout(ok, 2000));   // el worker que esperaba toma el mando un instante después, no en el acto
    corta = true;
    const otra = await context.newPage();
    otra.on("pageerror", (e) => errores.push(e.message));
    await seedLoggedInDashboard(otra, SIEMBRA);
    await otra.goto(url);
    await lista(otra);
    await abreLasDos(otra);
    expect(errores).toEqual([]);
  } finally { await context.close(); srv.closeAllConnections(); await new Promise((ok) => srv.close(ok)); }
});

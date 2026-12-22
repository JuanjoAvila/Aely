/* Capturas REALES de la app en sus cinco temas: la carga con la ardilla, la ardilla en el aire sobre Inicio e Inicio con ella en
   su botón. Con las quince, lamina.png. Uso: `node .github/nube/capturas.mjs <salida>` desde la raíz, con public/ construido.
   Cartera inventada. Si un momento no sale, lo dice y acaba con error: nada de láminas a medias. */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { seedLoggedInDashboard, estadoHeredado } from "../../e2e/fixtures.mjs";

const SALIDA = path.resolve(process.argv[2] || "test-results"), PUBLICO = path.resolve("public"), ANCHO = 412, ALTO = 915;
const TEMAS = [["green", "Verde", "#0B140F"], ["dark", "Oscuro", "#0A0A0C"], ["blue", "Azul", "#0A1320"], ["cyber", "Cyberpunk", "#0A0612"], ["light", "Claro", "#F2F6F2"]];
const FILAS = [["1-carga", "Al abrir"], ["2-aire", "La ardilla, en el aire"], ["3-inicio", "Inicio, con ella en su botón"]];
const AIRE = 250;                                                 // ms: se agacha hasta 140 y llega a 600. Aquí la cortina ya se ha ido y ella aún se reconoce
const ACLARA = [440, 480, 500, 520, 540, 560, 580, 599, 600];     // en claro llega oscura y se queda blanca
const css = (hex) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
const capas = (id) => (id === "light" ? ["ardilla-cola-oscura.webp", "ardilla-cuerpo-oscura.webp"] : ["ardilla-cola.webp", "ardilla-cuerpo.webp"]);
function exige(que, hay, toca) { if (JSON.stringify(hay) !== JSON.stringify(toca)) throw new Error(`${que}: sale ${JSON.stringify(hay)} y toca ${JSON.stringify(toca)}`); }

const TIPO = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2", ".wasm": "application/wasm" };
const servidor = http.createServer((q, r) => {
  const ruta = decodeURIComponent(new URL(q.url, "http://x").pathname), f = path.join(PUBLICO, ruta === "/" ? "index.html" : ruta);
  if (!f.startsWith(PUBLICO + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { "content-type": TIPO[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
});

const TIENDAS = ["Mercado", "Panadería", "Cafetería", "Farmacia", "Librería"];
function cartera(tema) {
  const s = JSON.parse(JSON.stringify(estadoHeredado(new Date().toISOString().slice(0, 10))).replace(/ sintétic[ao]/g, ""));
  s.expenses.forEach((m, i) => { if (m.category === "super") m.merchant = TIENDAS[i % 5]; });
  return { ...s, settings: { ...s.settings, theme: tema, lang: "es", globito: true } };
}

/** Dentro de la página: en cuanto despega, la deja parada en el milisegundo `t`. `__aire(t)` la mueve y `__aire()` la suelta. */
function vigila(t) {
  const mira = () => {
    const f = document.querySelector("body > .ard"), boton = document.querySelector(".ardilla");
    if (!f || !boton || !f.getAnimations().some((a) => Math.round(a.effect.getTiming().duration) === 460)) { requestAnimationFrame(mira); return; }
    const todas = [f, boton].flatMap((n) => n.getAnimations({ subtree: true })).filter((a) => a.constructor === Animation);
    window.__aire = (ms) => todas.forEach((a) => { if (ms == null) a.play(); else { a.pause(); a.currentTime = ms; } });
    window.__aire(t);
  };
  requestAnimationFrame(mira);
}
const imagenes = (page, sitio) => page.evaluate((s) => [...document.querySelectorAll(s)].map((i) => (i.complete && i.naturalWidth ? i.getAttribute("src") : "rota")), sitio);

async function saca(nav, [id, , hex], tira) {
  const ctx = await nav.newContext({ viewport: { width: ANCHO, height: ALTO }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "es-ES", timezoneId: "Europe/Madrid" });
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  // Esta sesión no sabe que el móvil es a 2x (lo emula la de Playwright): el doble se le pide en `scale`.
  const toma = async (clip = { x: 0, y: 0, width: ANCHO, height: ALTO, scale: 2 }) => Buffer.from((await cdp.send("Page.captureScreenshot", { format: "png", clip })).data, "base64");
  const guarda = async (fila) => {
    const png = await toma();
    exige(`a 2x (${fila})`, [png.readUInt32BE(16), png.readUInt32BE(20)], [ANCHO * 2, ALTO * 2]);
    fs.writeFileSync(path.join(SALIDA, `${id}-${fila}.png`), png);
  };
  const espera = (que, f, ms = 15_000) => page.waitForFunction(f, null, { timeout: ms }).catch(() => { throw new Error(que); });
  try {
    await seedLoggedInDashboard(page, cartera(id));
    await page.addInitScript(vigila, AIRE);
    await page.addInitScript(() => Object.defineProperty(window, "__mcEmail", { get: () => "alba@example.com", set() {} })); // el nombre del saludo
    let suelta;
    const libre = new Promise((ok) => { suelta = ok; });
    await page.route("**/vendor/supabase.min.js", async (r) => { await libre; await r.continue(); });

    await page.goto(BASE, { waitUntil: "commit" });
    await espera("la ardilla no sale en la carga", () => { const l = document.getElementById("mc-load"); return !!(l && l.mcArd); });
    await page.evaluate(() => document.getElementById("mc-load").mcArd.anims.forEach((a) => { a.pause(); a.currentTime = 1300; }));
    exige("tema y fondo de la carga", await page.evaluate(() => [document.documentElement.dataset.theme, getComputedStyle(document.getElementById("mc-load")).backgroundColor]), [id, css(hex)]);
    exige("la ardilla de la carga", await imagenes(page, "#mc-load img"), capas(id));
    await guarda("1-carga");

    suelta();
    await espera("no la he pillado en el aire", () => !!window.__aire);
    await espera("la cortina no se va", () => !document.getElementById("mc-load"));
    await page.waitForTimeout(1500); // la cifra de arriba acaba de subir
    exige("la ardilla en el aire", (await imagenes(page, "body > .ard img")).slice(0, 1).concat((await imagenes(page, "body > .ard .ard-cuerpo")).slice(0, 1)), capas(id));
    await guarda("2-aire");
    if (id === "light") {
      for (const t of ACLARA) {
        const [x, y] = await page.evaluate((ms) => {
          window.__aire(ms);
          const r = document.querySelector(ms < 600 ? "body > .ard" : ".ardilla .ard").getBoundingClientRect();
          return [r.left + r.width / 2, r.top + r.height / 2];
        }, t);
        const lado = 84, dentro = (v, max) => Math.min(Math.max(0, v - lado / 2), max - lado);
        tira.push([t, await toma({ x: dentro(x, ANCHO), y: dentro(y, ALTO), width: lado, height: lado, scale: 2 })]);
      }
      await page.evaluate((ms) => window.__aire(ms), AIRE); // al final, `play` la mandaría otra vez al principio
    }

    await page.evaluate(() => window.__aire());
    await espera("no llega a su botón", () => {
      const b = document.querySelector(".page-live .ardilla");
      return !document.querySelector("#mc-load,.mcl-tapa,body > .ard") && !!document.querySelector(".botnav") && !!b && !b.getAnimations({ subtree: true }).some((a) => a.playState === "running");
    });
    exige("la ardilla de su botón", await imagenes(page, ".page-live .ardilla img"), capas("green"));
    exige("tema y fondo de Inicio", await page.evaluate(() => [document.documentElement.dataset.theme, getComputedStyle(document.documentElement).getPropertyValue("--bg").trim().toUpperCase()]), [id, hex]);
    await guarda("3-inicio");
  } catch (e) {
    fs.writeFileSync(path.join(SALIDA, `fallo-${id}.png`), await toma().catch(() => Buffer.alloc(0)));
    throw e;
  } finally { await ctx.close(); }
}

/** Monta una página con las imágenes dentro y la captura entera. */
async function monta(nav, nombre, ancho, html) {
  const page = await nav.newPage({ viewport: { width: ancho, height: 100 } });
  await page.setContent(`<meta charset="utf-8"><style>*{box-sizing:border-box;margin:0}body{background:#66706B;color:#fff;font:600 27px/1.2 system-ui,"DejaVu Sans",sans-serif}
    main{display:grid;gap:14px 24px;padding:26px 30px 34px;text-align:center}img{display:block;width:100%;border-radius:22px}h2{font-size:23px;grid-column:1/-1;text-align:left;padding-top:16px}</style>${html}`, { waitUntil: "load" });
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  await page.screenshot({ path: path.join(SALIDA, nombre), fullPage: true });
  await page.close();
}
const dato = (b) => `data:image/png;base64,${b.toString("base64")}`;

fs.mkdirSync(SALIDA, { recursive: true });
await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${servidor.address().port}/`;
const nav = await chromium.launch(), fallos = [], tira = [];
for (const t of TEMAS) {
  try { await saca(nav, t, tira); console.log(`${t[1]}: las tres`); } catch (e) { fallos.push(`${t[1]}: ${e.message}`); console.log("NO " + fallos.at(-1)); }
}
if (tira.length) await monta(nav, "claro-aclara.png", 1900, `<main style="grid-template-columns:repeat(${tira.length},1fr)">${tira.map(([t, b]) => `<div>${t} ms<img src="${dato(b)}"></div>`).join("")}</main>`);
if (!fallos.length) await monta(nav, "lamina.png", 2000, `<main style="grid-template-columns:repeat(5,1fr)">${TEMAS.map(([, n]) => `<div>${n}</div>`).join("")}${FILAS.map(([f, rotulo]) =>
  `<h2>${rotulo}</h2>${TEMAS.map(([id]) => `<img src="${dato(fs.readFileSync(path.join(SALIDA, `${id}-${f}.png`)))}">`).join("")}`).join("")}</main>`);
await nav.close(); servidor.close();
console.log(fallos.length ? `SIN LÁMINA, faltan ${fallos.length} temas:\n${fallos.join("\n")}` : "lamina.png, con las quince");
process.exit(fallos.length ? 1 : 0);

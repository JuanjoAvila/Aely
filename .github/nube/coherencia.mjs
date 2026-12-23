/* ¿Tras una actualización cortada, lo que abre sin red es UNA versión entera? (Chatin, 23/12/2026)
   Dos paquetes de verdad, construidos y sellados como en deploy.yml: PKG_A = la publicada, PKG_B = la candidata.
   Nada se simula en los ficheros: solo se corta la red. La identidad es el SHA-256 de lo que sirve el service worker. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { createHash } from "node:crypto";
const A = path.resolve(process.env.PKG_A), B = path.resolve(process.env.PKG_B);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const lee = (raiz, f) => { const p = path.join(raiz, f); return p.startsWith(raiz) && fs.existsSync(p) && fs.statSync(p).isFile() ? fs.readFileSync(p) : null; };
const sha = (b) => b && createHash("sha256").update(b).digest("hex");
const shell = (raiz) => Array.from(lee(raiz, "sw.js").toString("utf8").split("const SHELL")[1].split("];")[0].matchAll(/"\.\/([^"]+)"/g), (m) => m[1]);
const TODOS = Array.from(new Set([...shell(A), ...shell(B)])).filter((f) => f !== "index.html");
const CAMBIAN = TODOS.filter((f) => sha(lee(A, f)) !== sha(lee(B, f)));
// Pantallas y textos deciden; las notas y los avisos son datos que se piden aparte, y solo se cuentan.
const DECIDEN = CAMBIAN.filter((f) => /\.js$|^i18n\//.test(f));
// SALTO=real: A es la 337 tal cual y manda su worker viejo, así que en C2 aún puede mezclar; se exige que no haya claves crudas.
// SALTO=siguiente: A lleva ya el sw.js nuevo; ahí no puede haber ni una mezcla.
const REAL = process.env.SALTO === "real", ES = (raiz) => JSON.parse(lee(raiz, "i18n/es.json").toString("utf8"));
// Con respaldo en el código: quien las usa mira antes si están y si no enseña el texto de siempre, así que `t(k)` a secas no es lo que se ve.
const CON_RESPALDO = ["bk_issue_corto", "bk_issue_corto_sub", "bk_noren", "cat_sinonimos", "bank_error_cartera"];
const NUEVAS = Object.keys(ES(B)).filter((k) => !(k in ES(A)) && !CON_RESPALDO.includes(k));
const di = (k, v) => console.log("DATO", k, JSON.stringify(v));

async function servidor() {
  const s = { raiz: A, corta: () => false, dadas: [], cortadas: [] };
  const srv = http.createServer((req, res) => {
    let r = decodeURIComponent(new URL(req.url, "http://x").pathname); if (r.endsWith("/")) r += "index.html";
    if (s.corta(r)) { s.cortadas.push(r); req.socket.destroy(); return; }
    const b = lee(s.raiz, r); if (!b) { res.writeHead(404); res.end(); return; }
    s.dadas.push(r); res.writeHead(200, { "content-type": TIPOS[path.extname(r)] || "application/octet-stream", "cache-control": "no-store" }); res.end(b);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); s.url = `http://127.0.0.1:${srv.address().port}/`;
  s.cierra = () => { srv.closeAllConnections(); return new Promise((ok) => srv.close(ok)); }; return s;
}
async function abre(context, url) {
  const page = await context.newPage(); await seedLoggedInDashboard(page, { __seedOnce: true, budget: 900, settings: { lang: "es", autoPrices: false } });
  await page.goto(url); await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 }); await dismissNews(page);
  await expect(page.locator(".botnav")).toBeVisible(); return page;
}
const estadoSw = (page) => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r ? [r.installing, r.waiting, r.active].filter(Boolean).map((w) => w.state).join() : ""; });
const actualiza = (page) => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); });
async function primera(context, s) { const page = await abre(context, s.url); await expect.poll(() => estadoSw(page), { timeout: 20_000 }).toBe("activated"); return page; }
async function reabre(page, context, s) { await page.close(); await new Promise((ok) => setTimeout(ok, 2000)); return abre(context, s.url); }
// La portada se pide como al abrir, «./»: el worker guarda «./» y «./index.html» por separado, y pueden no ser la misma.
// Lo que tiene de verdad el móvil sin red: el index y cada fichero que cambia, por su contenido.
async function identidad(page, caso) {
  const vistos = await page.evaluate(async (fs) => { const o = {}; for (const f of fs) { const r = await fetch(f === "index.html" ? "./" : "./" + f).catch(() => null), b = r && r.ok && await r.arrayBuffer();
    o[f] = b ? Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", b)), (x) => x.toString(16).padStart(2, "0")).join("") : null; } return o; }, ["index.html", ...CAMBIAN]);
  const de = (f) => { const h = vistos[f], a = h && h === sha(lee(A, f)), b = h && h === sha(lee(B, f)); return a ? "A" : b ? "B" : h && h === vistos["index.html"] ? "falta" : h ? "otro" : "falta"; };
  const portada = de("index.html"), ficheros = Object.fromEntries(CAMBIAN.map((f) => [f, de(f)]));
  const corre = await page.evaluate(() => CONFIG.APP_VERSION), raiz = portada === "B" ? B : A;
  const ajenos = DECIDEN.filter((f) => lee(raiz, f) && ficheros[f] !== portada);
  const claves = await page.evaluate((ks) => ks.filter((k) => t(k) === k), portada === "B" ? [...NUEVAS, "help_send"] : ["help_send"]);
  di(caso, { portada, corre, ajenos, ficheros, clavesCrudas: claves }); return { portada, ajenos, claves };
}
async function ayudaAbre(page) { await page.locator(".page-live .ardilla").tap(); const h = page.locator('[data-sheet="help"]'); await expect(h).toHaveCount(1, { timeout: 10_000 }); await expect(h.locator(".aely-help-send")).toBeVisible(); }
async function caso(context, nombre, corta, espera) {
  test.setTimeout(120_000); const s = await servidor();
  try { const page = await primera(context, s); s.raiz = B; s.dadas = []; await corta(s, page); s.corta = () => true;
    const otra = await reabre(page, context, s), i = await identidad(otra, nombre); await ayudaAbre(otra);
    expect.soft(i.claves, "claves crudas a la vista").toEqual([]);
    if (REAL && nombre === "C2") di("C2 salto real, mezcla del worker viejo (no se exige)", i.ajenos);
    else expect.soft(i.ajenos, "ficheros de otra versión junto a la portada " + i.portada).toEqual([]); if (espera) expect.soft(i.portada).toBe(espera);
  } finally { await context.close(); await s.cierra(); }
}
test("C0 hay de verdad ficheros con el mismo nombre que cambian", () => { di("C0", { SALTO: process.env.SALTO, CAMBIAN, DECIDEN, NUEVAS }); expect(DECIDEN.some((f) => lee(A, f))).toBe(true); });
test("C1 llega la portada nueva y nada más", ({ context }) => caso(context, "C1", async (s, page) => {
  s.corta = (r) => r === "/sw.js" || s.dadas.includes("/index.html"); await page.reload(); await page.waitForTimeout(6000); di("se pidió la portada nueva", s.dadas.includes("/index.html")); }, "A"));
test("C2 llegan la portada y los trozos que faltaban; ni el worker nuevo ni los textos", ({ context }) => caso(context, "C2", async (s, page) => {
  s.corta = (r) => r === "/sw.js" || r.startsWith("/i18n/"); await page.reload(); await page.waitForTimeout(7000); di("se pidió la portada nueva", s.dadas.includes("/index.html")); }, REAL ? undefined : "A"));
test("C3 se corta un trozo mientras se instala la nueva", ({ context }) => caso(context, "C3", async (s, page) => {
  const f = "/" + DECIDEN.find((x) => /\.js$/.test(x)); s.corta = (r) => r === f; await actualiza(page); await expect.poll(() => s.cortadas, { timeout: 15_000 }).toContain(f); await page.waitForTimeout(4000); }, "A"));
test("C4 se cortan los textos mientras se instala la nueva", ({ context }) => caso(context, "C4", async (s, page) => {
  s.corta = (r) => r === "/i18n/es.json"; await actualiza(page); await expect.poll(() => s.cortadas, { timeout: 15_000 }).toContain("/i18n/es.json"); await page.waitForTimeout(4000); }, "A"));
test("C5 sin cortes entra la nueva entera", ({ context }) => caso(context, "C5", async (s, page) => {
  await actualiza(page); await expect.poll(() => estadoSw(page), { timeout: 30_000 }).toBe("installed,activated"); }, "B"));
test("C6 tras el corte vuelve la red: a la segunda apertura está la nueva entera", async ({ context }) => {
  test.setTimeout(150_000); const s = await servidor();
  try { let page = await primera(context, s); s.raiz = B; s.dadas = []; s.corta = (r) => r === "/sw.js"; await page.reload(); await page.waitForTimeout(4000); s.corta = () => true;
    page = await reabre(page, context, s); s.corta = () => false; page = await reabre(page, context, s); await actualiza(page); await expect.poll(() => estadoSw(page), { timeout: 30_000 }).toMatch(/^installed,activated$/);
    page = await reabre(page, context, s); await page.waitForTimeout(1500); s.corta = () => true; page = await reabre(page, context, s);
    const i = await identidad(page, "C6"); expect(i).toEqual({ portada: "B", ajenos: [], claves: [] }); await ayudaAbre(page);
    // Mes correcto: el informe del mes en curso se rotula con el mes de hoy.
    const mes = await page.evaluate(() => new Date().toLocaleDateString("es-ES", { month: "long" })); expect((await page.locator("body").innerText()).toLowerCase()).toContain(mes.slice(0, 3));
  } finally { await context.close(); await s.cierra(); }
});

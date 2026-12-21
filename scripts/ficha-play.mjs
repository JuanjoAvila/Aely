#!/usr/bin/env node
/**
 * FICHA DE GOOGLE PLAY: capturas (es/en/ca), gráfico de cabecera, icono y hoja de contacto.
 *
 * Las capturas salen de la app de verdad (`public/index.html`) con un estado INVENTADO entero:
 * el repo es público y una captura con cifras de alguien no se puede retirar de una tienda. Por eso
 * también los bancos son de mentira: enseñar el logo de uno real diría que se puede conectar, y hoy
 * eso no vale para cualquiera (lista de salida, fila 3).
 * Las imágenes NO van al repo: se pasa la carpeta de salida.
 *
 *   node scripts/ficha-play.mjs --out <carpeta> [--solo es/inicio,grafico]
 *   node scripts/ficha-play.mjs --textos        (solo cuenta los caracteres de docs/play/FICHA.md)
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, padTeclea } from "../e2e/fixtures.mjs";

const raiz = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PUB = path.join(raiz, "public");
const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };

/* ---------- 1. Textos: límites de Play ---------- */
const LIMITES = { titulo: 30, corta: 80, larga: 4000 };
function cuentaTextos() {
  const md = fs.readFileSync(path.join(raiz, "docs", "play", "FICHA.md"), "utf8").replace(/\r\n/g, "\n");
  let mal = 0;
  for (const l of ["es", "en", "ca"]) for (const [campo, max] of Object.entries(LIMITES)) {
    const m = md.match(new RegExp("<!-- " + l + ":" + campo + " -->\\n```text\\n([\\s\\S]*?)\\n```"));
    const n = m ? [...m[1]].length : 0;
    const ok = n > 0 && n <= max;
    if (!ok) mal++;
    console.log((ok ? "OK " : "MAL") + " " + l + " " + campo + ": " + n + "/" + max);
  }
  return mal;
}

/* ---------- 2. Estado inventado ---------- */
const AHORA = Date.parse("2026-09-18T10:30:00Z");
const T = {
  es: { locale: "es-ES", banco: "Banco Norte", ahorro: "Banco Faro", broker: "Bróker Ejemplo", cuenta: "Cuenta corriente", hucha: "Cuenta de ahorro", nomina: "Nómina",
    super: "Mercado Central", pan: "Horno La Espiga", bar: "Café de la Plaza", tren: "Abono de tren", cine: "Cine Aurora", farma: "Farmacia del Parque", ropa: "Tienda Lino",
    auto: "Coche", alquiler: "Alquiler", luz: "Luz", net: "Internet y móvil", gym: "Gimnasio", coche: "Préstamo del coche", viaje: "Viaje a Lisboa", fondo: "Fondo de emergencia",
    idx: "Fondo indexado global", bonos: "Fondo de bonos", pregunta: "¿Cuánto me queda este mes?" },
  en: { locale: "en-GB", banco: "North Bank", ahorro: "Beacon Bank", broker: "Sample Broker", cuenta: "Current account", hucha: "Savings account", nomina: "Salary",
    super: "Central Market", pan: "Wheatsheaf Bakery", bar: "Square Café", tren: "Train pass", cine: "Aurora Cinema", farma: "Park Pharmacy", ropa: "Linen Shop",
    auto: "Car", alquiler: "Rent", luz: "Electricity", net: "Internet and mobile", gym: "Gym", coche: "Car loan", viaje: "Trip to Lisbon", fondo: "Emergency fund",
    idx: "Global index fund", bonos: "Bond fund", pregunta: "How much do I have left this month?" },
  ca: { locale: "ca-ES", banco: "Banc Nord", ahorro: "Banc Far", broker: "Bròquer Exemple", cuenta: "Compte corrent", hucha: "Compte d'estalvi", nomina: "Nòmina",
    super: "Mercat Central", pan: "Forn L'Espiga", bar: "Cafè de la Plaça", tren: "Abonament de tren", cine: "Cinema Aurora", farma: "Farmàcia del Parc", ropa: "Botiga Lli",
    auto: "Cotxe", alquiler: "Lloguer", luz: "Llum", net: "Internet i mòbil", gym: "Gimnàs", coche: "Préstec del cotxe", viaje: "Viatge a Lisboa", fondo: "Fons d'emergència",
    idx: "Fons indexat global", bonos: "Fons de bons", pregunta: "Quant em queda aquest mes?" },
};
const YM = 2026 * 12 + 8; // septiembre de 2026, como lo guarda la app
function estado(l) {
  const x = T[l], B = x.banco;
  const exp = [];
  const g = (d, amount, category, merchant, h = 9) => exp.push({ id: "f" + exp.length, date: d + "T" + String(h).padStart(2, "0") + ":15:00.000Z", amount, category, merchant, ent: B, source: "manual" });
  const btx = [];
  /* Los cargos fijos van con su apunte del banco contabilizado: sin esa prueba la app los enseña en
     «Para revisar», que es verdad para quien no los ha pagado pero aquí contaría un impago inventado. */
  const banco = (d, amount, merchant, category, extra) => {
    const id = "b" + btx.length;
    btx.push({ id, ent: B, date: d, amount, merchant, concept: merchant, status: "BOOK" });
    exp.push(Object.assign({ id: "x" + id, extId: id, date: d + "T06:00:00.000Z", amount, category, merchant, obName: merchant, ent: B, source: "ob", status: "BOOK" }, extra || {}));
  };
  for (const m of ["06", "07", "08", "09"]) {
    // `k` descuadra cada mes: con importes calcados la app los propone como suscripciones.
    const y = "2026-" + m + "-", k = (Number(m) * 7) % 11;
    g(y + "01", -1950, "ingreso", x.nomina, 7);
    banco(y + "01", 640, x.alquiler, "vivienda", { reciboId: "r1" }); banco(y + "05", 180, x.coche, "deudas", { debtId: "d1" });
    g(y + "02", 52.4 + k, "super", x.super); g(y + "0" + (3 + k % 4), 9.5 + k / 2, "cine", x.cine, 18); g(y + "05", 24.9 + k, "transporte", x.tren);
    g(y + "09", 41.15 + k, "super", x.super); g(y + "11", 17.8 + k, "bares", x.bar, 13); g(y + "14", 29.95 + 2 * k, "ropa", x.ropa, 16);
    g(y + "16", 5.6 + k, "salud", x.farma, 11); g(y + "17", 53.3 + k, "super", x.super, 17); g(y + "17", 3.4, "pan", x.pan, 7); g(y + "18", 4.2, "bares", x.bar, 8);
    if (m !== "09") { g(y + "21", 47.75 + k, "super", x.super); g(y + "24", 25.2 + k, "bares", x.bar, 20); g(y + "27", 39.1 + k, "super", x.super); }
  }
  return {
    settings: { autoPrices: false, theme: "green", lang: l, currency: "EUR", simpleMode: false, expenseBanks: [B], profile: { fullName: "Alex", handle: "alex" } },
    budget: 600, fx: 0.92,
    accounts: [{ id: "c1", ent: B, name: x.cuenta, value: 2140.35, role: "diario", spendFrom: true }, { id: "c2", ent: x.ahorro, name: x.hucha, value: 6200, role: "ahorro" }],
    investments: [{ id: "i1", ent: x.broker, name: x.idx, value: 4380, cost: 3900, cur: "EUR" }, { id: "i2", ent: x.broker, name: x.bonos, value: 1215, cost: 1200, cur: "EUR" }],
    fixed: [{ id: "r1", name: x.alquiler, amount: 640, freq: "mes", day: 1, account: B }, { id: "r2", name: x.luz, amount: 48, freq: "mes", day: 22, account: B },
      { id: "r3", name: x.net, amount: 39, freq: "mes", day: 25, account: B }, { id: "r4", name: x.gym, amount: 29.9, freq: "mes", day: 28, account: B }],
    flows: [{ id: "n1", kind: "income", name: x.nomina, amount: 1950, to: B, day: 1 }],
    debts: [{ id: "d1", ent: "familia", name: x.coche, value: 5400, original: 9000, monthly: 180, months: 30, day: 5, asOf: YM, account: B }],
    goals: [{ id: "g1", name: x.viaje, emoji: "✈️", target: 1200, saved: 780, deadline: "2027-04" }, { id: "g2", name: x.fondo, emoji: "🛟", target: 6000, saved: 3900 }],
    aportaciones: [{ id: "a1", name: x.idx, amount: 150, ent: x.broker }],
    assets: [{ id: "a1", name: x.auto, kind: "coche", value: 7500 }],
    expenses: exp, bankTx: btx, oneoffs: [], reservaLog: [],
    __cloudRows: { app_state: [], expenses: [] },
  };
}

/* ---------- 3. Pantallas ---------- */
const tab = async (p, id) => { await p.locator('.botnav-tab[data-tour="' + id + '"]').click(); };
const PANTALLAS = {
  inicio: async () => {},
  gastos: async (p) => tab(p, "gastos"),
  plan: async (p) => tab(p, "plan"),
  cartera: async (p) => tab(p, "cartera"),
  apuntar: async (p, l) => {
    await p.locator(".botnav-fab").click();
    const hoja = p.locator(".v4-sheet");
    await hoja.waitFor();
    await p.waitForTimeout(700);
    await padTeclea(hoja, "24,90");
    const c = hoja.locator(".v4-ficha-concept");
    await c.fill(T[l].super);
    await p.waitForTimeout(400);
    await c.blur();
  },
  asistente: async (p, l) => {
    await p.locator(".aely-help-entry-mini").first().click();
    const d = p.getByRole("dialog");
    await d.waitFor();
    await d.locator("input,textarea").first().fill(T[l].pregunta);
    await d.locator(".aely-help-send").click();
    await d.getByRole("status").waitFor();
    await p.evaluate(() => document.activeElement && document.activeElement.blur());
  },
};
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".svg": "image/svg+xml" };
/* Los bancos inventados entran en el catálogo SOLO de la copia servida: fuera del catálogo la app pinta
   «··» en vez de iniciales, y aquí tienen que verse como se ve cualquier banco de la lista. */
const ANCLA = '  efectivo:       { label:"Efectivo"';
function htmlFicha() {
  const h = fs.readFileSync(path.join(PUB, "index.html"), "utf8");
  if (h.split(ANCLA).length !== 2) throw Error("El catálogo ENT ha cambiado de forma: revisa ANCLA");
  const mono = (n) => n.split(" ").map((w) => w[0]).join("").toUpperCase();
  const filas = Object.values(T).flatMap((x) => [[x.banco, "var(--blue)"], [x.ahorro, "var(--tan)"], [x.broker, "var(--mint)"]]);
  return h.replace(ANCLA, () => filas.map(([n, c]) => "  " + JSON.stringify(n) + ": { label:" + JSON.stringify(n) + ", mono:" + JSON.stringify(mono(n)) + ", color:" + JSON.stringify(c) + " },\n").join("") + ANCLA);
}
function sirve() {
  const portada = htmlFicha();
  const s = http.createServer((q, r) => {
    const f = path.join(PUB, path.normalize(decodeURIComponent(new URL(q.url, "http://x").pathname)).replace(/[\\/]$/, "/index.html"));
    if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    if (f === path.join(PUB, "index.html")) { r.writeHead(200, { "Content-Type": TIPOS[".html"] }); return r.end(portada); }
    r.writeHead(200, { "Content-Type": TIPOS[path.extname(f)] || "application/octet-stream" });
    fs.createReadStream(f).pipe(r);
  });
  return new Promise((ok) => s.listen(0, "127.0.0.1", () => ok(s)));
}
async function captura(nav, base, l, nombre, out) {
  // 432×768 a 2,5 = 1080×1920 justos: 9:16, lo que pide Play para poder destacar la ficha.
  const ctx = await nav.newContext({ viewport: { width: 432, height: 768 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true, locale: T[l].locale, timezoneId: "Europe/Madrid", serviceWorkers: "block" });
  const p = await ctx.newPage();
  await p.route("**/*", (r) => (new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort()));
  await installFixtureClock(p, AHORA);
  // El saludo sale del correo de la sesión de pruebas («Hola, E2e»): aquí, una persona inventada.
  await seedLoggedInDashboard({ addInitScript: (f, a) => p.addInitScript("(" + String(f).replace("e2e@test.local", "alex@example.com") + ")(" + JSON.stringify(a) + ")") }, estado(l));
  await p.goto(base + "/index.html");
  await p.locator(".botnav").waitFor({ timeout: 30_000 });
  await p.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(p);
  await p.waitForTimeout(2500);
  await PANTALLAS[nombre](p, l);
  await p.waitForTimeout(2500); // anillos, gráficas y hojas terminan de entrar
  await p.evaluate(() => document.fonts.ready);
  const f = path.join(out, l + "-" + nombre + ".png");
  await p.screenshot({ path: f });
  await ctx.close();
}

/* ---------- 4. Gráfico de cabecera, icono y hoja de contacto ---------- */
// Colores y letras salen de la app (tema verde de shell.html y public/fonts), nunca escritos aquí a mano.
function tokens() {
  const m = fs.readFileSync(path.join(raiz, "src", "shell.html"), "utf8").match(/:root, html\[data-theme="green"\]\{([\s\S]*?)\n\s*\}/);
  if (!m) throw Error("No encuentro los tokens del tema verde en shell.html");
  const b64 = (f) => fs.readFileSync(path.join(PUB, "fonts", f)).toString("base64");
  return ":root{" + m[1] + "}" + [["Fraunces", "fraunces-latin.woff2", "100 900"], ["Manrope", "manrope-latin.woff2", "200 800"]]
    .map(([n, f, w]) => "@font-face{font-family:" + n + ";font-weight:" + w + ";src:url(data:font/woff2;base64," + b64(f) + ")}").join("") + "*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text)}";
}
const FRASE = { es: "Tus gastos, tu plan y tu patrimonio, claros.", en: "Your spending, plan and net worth, made clear.", ca: "Les despeses, el pla i el patrimoni, clars." };
const dataPng = (f) => "data:image/png;base64," + fs.readFileSync(f).toString("base64");
async function pinta(nav, w, h, html, f, opc = {}) {
  const p = await nav.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await p.setContent("<!doctype html><meta charset=utf-8><style>" + tokens() + "</style>" + html);
  await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  await p.screenshot({ path: f, ...opc });
  await p.close();
}
const grafico = (l, out) => `<style>
 .g{position:relative;width:1024px;height:500px;overflow:hidden;background:linear-gradient(120deg,var(--bg),var(--surface-2))}
 .t{position:absolute;left:72px;top:0;height:500px;width:480px;display:flex;flex-direction:column;justify-content:center}
 b{font:600 116px/1 Fraunces;letter-spacing:-.03em}p{font:600 34px/1.3 Manrope;color:var(--muted);margin:24px 0 0}
 i{display:block;width:72px;height:6px;border-radius:3px;background:var(--mint);margin-top:30px}
 img{position:absolute;right:88px;top:52px;width:330px;border-radius:30px;border:6px solid var(--line);box-shadow:var(--shadow)}</style>
 <div class=g><div class=t><b>Fuvy</b><p>${FRASE[l]}</p><i></i></div><img src="${dataPng(path.join(out, l + "-inicio.png"))}"></div>`;
/* PROVISIONAL: es el dibujo de `public/icon-512.png` (una cartera) a sangre, que Play ya redondea.
   No es un diseño nuevo; el icono de Fuvy está por decidir. */
const ICONO = `<svg width=512 height=512 viewBox="0 0 512 512" style="display:block;background:var(--bg)"><rect x=106 y=160 width=301 height=193 rx=24 fill=none stroke="var(--mint)" stroke-width=20 /><rect x=296 y=224 width=149 height=73 rx=22 fill="var(--mint)"/><circle cx=358.5 cy=260.5 r=15.5 fill="var(--bg)"/></svg>`;
async function contacto(nav, out) {
  const ls = Object.keys(T), img = (f, w) => `<img width=${w} src="${dataPng(path.join(out, f))}">`;
  await pinta(nav, 1320, 400, "<style>div{display:flex;gap:12px;padding:8px 12px}img{display:block}</style>" +
    ls.map((l) => "<div>" + Object.keys(PANTALLAS).map((n) => img(l + "-" + n + ".png", 204)).join("") + "</div>").join("") +
    "<div>" + ls.map((l) => img("grafico-" + l + ".png", 370)).join("") + img("icono-512.png", 150) + "</div>", path.join(out, "contacto.png"), { fullPage: true });
}
// Lo que exige Play, leído de la cabecera del PNG y no de lo que creemos haber pedido.
function compruebaMedidas(out) {
  let mal = 0;
  const mira = (f, vale, maxKb) => {
    const b = fs.readFileSync(path.join(out, f)), w = b.readUInt32BE(16), h = b.readUInt32BE(20), alfa = b[25] === 6;
    const ok = vale(w, h, alfa) && b.length <= maxKb * 1024;
    if (!ok) mal++;
    console.log((ok ? "OK " : "MAL") + " " + f + " " + w + "x" + h + (alfa ? " RGBA " : " RGB ") + Math.round(b.length / 1024) + " KB");
  };
  for (const l of Object.keys(T)) {
    for (const n of Object.keys(PANTALLAS)) mira(l + "-" + n + ".png", (w, h, a) => w >= 1080 && h >= 1920 && h / w <= 2 && !a, 8192);
    mira("grafico-" + l + ".png", (w, h, a) => w === 1024 && h === 500 && !a, 15360);
  }
  mira("icono-512.png", (w, h) => w === 512 && h === 512, 1024);
  return mal;
}

async function main() {
  if (process.argv.includes("--textos")) process.exit(cuentaTextos() ? 1 : 0);
  const out = arg("--out");
  if (!out) { console.error("Falta --out <carpeta> (fuera del repo)"); process.exit(2); }
  fs.mkdirSync(out, { recursive: true });
  const solo = arg("--solo") && arg("--solo").split(",");
  const toca = (id) => !solo || solo.includes(id);
  const s = await sirve(), base = "http://127.0.0.1:" + s.address().port;
  const nav = await chromium.launch({ headless: true });
  try {
    for (const l of Object.keys(T)) for (const n of Object.keys(PANTALLAS)) if (toca(l + "/" + n)) {
      try { await captura(nav, base, l, n, out); console.log("captura", l, n); }
      catch (e) { process.exitCode = 1; console.error("FALLA", l, n, String(e.message).split("\n").slice(0, 4).join(" | ")); }
    }
    for (const l of Object.keys(T)) if (toca("grafico")) await pinta(nav, 1024, 500, grafico(l, out), path.join(out, "grafico-" + l + ".png"));
    if (toca("grafico")) {
      await pinta(nav, 512, 512, ICONO, path.join(out, "icono-512.png"), { omitBackground: true });
      await contacto(nav, out);
      if (compruebaMedidas(out)) process.exitCode = 1;
    }
  } finally { await nav.close(); s.close(); }
}
main();

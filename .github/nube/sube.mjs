import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
import { sellarCsp } from "../scripts/csp-sellar.mjs";
const T = process.env.RUNNER_TEMP, SAL = process.env.SALIDA;
const R = { p330: T + "/p330/public", p343: T + "/p343/public", p356: T + "/p356/public", esta: path.resolve("public"), p330sw: T + "/p330/public", p343sw: T + "/p343/public" };
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
async function servidor() {
  const s = { v: "1.0.1", raiz: R.p330, corta: () => false, dadas: [], cortadas: [], swDeEsta: false };
  const srv = http.createServer((req, res) => {
    let ruta = decodeURIComponent(new URL(req.url, "http://x").pathname); if (ruta.endsWith("/")) ruta += "index.html";
    if (ruta === "/__ls.html") { res.writeHead(200, { "content-type": "text/html", "cache-control": "no-store" }); res.end("<!doctype html><title>ls</title>"); return; }
    if (s.corta(ruta)) { s.cortadas.push(ruta); req.socket.destroy(); return; }
    const f = s.swDeEsta && ruta === "/sw.js" ? path.resolve("public/sw.js") : path.join(s.raiz, ruta);
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
    let c = fs.readFileSync(f);
    if (ruta === "/sw.js" || ruta === "/index.html") {
      c = c.toString("utf8").replace(/const VERSION ?= ?"[^"]+";/, `const VERSION = "${s.v}-2026-12-24-abc123def";`).replace(/APP_VERSION: ?"[^"]*"/, `APP_VERSION: "${s.v}"`);
      if (ruta === "/index.html") c = sellarCsp(c).html;
    }
    s.dadas.push(ruta); res.writeHead(200, { "content-type": TIPOS[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" }); res.end(c);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  s.url = `http://127.0.0.1:${srv.address().port}/`; s.cierra = () => { srv.closeAllConnections(); return new Promise((ok) => srv.close(ok)); };
  return s;
}
const duerme = (ms) => new Promise((ok) => setTimeout(ok, ms));
const linea = (e) => String(e && e.message || e).replace(/\u001b\[[0-9;]*m/g, "").split("\n")[0].slice(0, 160);
const dias = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10) + "T12:00:00Z";
const SIEMBRA = {
  __seedOnce: true, settings: { lang: "es", autoPrices: false, theme: "green" },
  accounts: [{ id: "sab", ent: "sabadell", name: "Cuenta sintetica", value: 1234.56, role: "diario", spendFrom: true }, { id: "efe", ent: "efectivo", name: "Efectivo", value: 77.7, role: "fijos" }],
  expenses: Array.from({ length: 60 }, (_, i) => ({ id: "s" + i, date: dias(i), amount: 1 + i / 100, merchant: "Sintetico " + i, category: "super", ent: "sabadell", source: "manual" })),
  goals: [{ id: "m1", name: "Meta sintetica", target: 500, saved: 50 }],
};
// Pestana nueva. No lanza: cuenta lo que ve la persona. El guardo va ANTES de sembrar: sin el, cada pestana (sessionStorage vacio) resembraba y los datos «sobrevivian» siempre.
async function abre(context, url, errores) {
  const page = await context.newPage(); page.on("pageerror", (e) => errores.push(linea(e)));
  await page.addInitScript(() => { try { if (localStorage.getItem("zz_sembrado")) sessionStorage.setItem("_e2eSeeded", "1"); } catch (e) {} });
  await seedLoggedInDashboard(page, { ...SIEMBRA });
  let fallo = "";
  try { await page.goto(url, { timeout: 30_000 }); await listo(page); } catch (e) { fallo = linea(e); }
  return { page, fallo };
}
async function listo(page) {
  await page.waitForFunction(() => !document.getElementById("mc-load") && document.querySelector(".botnav"), null, { timeout: 20_000 });
  await dismissNews(page); await expect(page.locator(".botnav")).toBeVisible({ timeout: 8000 });
}
const version = (page) => page.evaluate(() => (document.documentElement.outerHTML.match(/APP_VERSION: ?"([^"]*)"/) || [])[1]).catch(() => "?");
const estadoSw = (page) => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r ? [r.installing && "installing", r.waiting && "waiting", r.active && "active:" + r.active.state].filter(Boolean).join() : "sin registro"; }).catch(() => "?");
const queSeVe = (page) => page.evaluate(() => ({ url: location.protocol, carga: !!document.getElementById("mc-load"), botnav: !!document.querySelector(".botnav"), texto: (document.body && document.body.innerText || "").replace(/\s+/g, " ").trim().slice(0, 220) })).catch((e) => ({ err: String(e.message).slice(0, 80) }));
const cachesDe = (page) => page.evaluate(async () => { const o = []; for (const k of await caches.keys()) { const c = await caches.open(k); o.push(k.slice(10, 15) + " ./=" + +!!(await c.match("./")) + " idx=" + +!!(await c.match("./index.html")) + " n=" + (await c.keys()).length); } return o.join(" ; "); }).catch(() => "?");
// Lectura de localStorage sin la app: una pagina vacia del mismo origen.
async function enLs(context, s, fn, arg) {
  const p = await context.newPage();
  try { await p.goto(s.url + "__ls.html", { timeout: 15_000 }); if ((await p.title()) !== "ls") return null; return await p.evaluate(fn, arg); }
  catch (e) { return null; } finally { await p.close(); }
}
const leeRetrato = () => {
  const o = { claves: [], gastos: [], cuentas: [], metas: [], marca: localStorage.getItem("zz_i62_marca") };
  for (const k of Object.keys(localStorage)) {
    if (!k.startsWith("micartera")) continue; o.claves.push(k + ":" + localStorage.getItem(k).length);
    if (/bak|copia|backup|prev|antes/i.test(k)) continue;
    let v; try { v = JSON.parse(localStorage.getItem(k)); } catch (e) { continue; }
    const g = Array.isArray(v) ? v : (v && v.expenses) || [];
    for (const x of g) if (x && x.merchant) o.gastos.push(x.merchant + "|" + x.amount + "|" + String(x.date).slice(0, 10));
    for (const x of (v && v.accounts) || []) o.cuentas.push(x.id + "|" + x.value);
    for (const x of (v && v.goals) || []) o.metas.push(x.name + "|" + x.target);
  }
  for (const c of ["gastos", "cuentas", "metas"]) o[c] = [...new Set(o[c])].sort();
  return o;
};
function compara(base, now) {
  if (!now) return "NO LEIDO";
  const p = [];
  for (const c of ["gastos", "cuentas", "metas"]) {
    const menos = base[c].filter((x) => !now[c].includes(x)), mas = now[c].filter((x) => !base[c].includes(x));
    if (menos.length || mas.length) p.push(c + " -" + menos.length + " +" + mas.length + " (" + menos.concat(mas).slice(0, 3).join(" ; ") + ")");
  }
  if (now.marca !== "intacta") p.push("MARCA PERDIDA");
  return p.length ? "CAMBIADOS " + p.join(" / ") : "intactos g=" + now.gastos.length;
}
// Cada trozo que el sw de esa version guarda, pedido sin red desde la pagina: ¿es el de la version que se ve, o mezcla?
const sha = (b) => crypto.createHash("sha1").update(b).digest("hex");
function trozos(dir) {
  const sw = fs.readFileSync(path.join(dir, "sw.js"), "utf8"), lista = sw.slice(sw.indexOf("const SHELL"), sw.indexOf("];", sw.indexOf("const SHELL")));
  return [...lista.matchAll(/"\.\/([^"]+\.(?:js|json))"/g)].map((m) => m[1]).filter((f) => /^(vendor\/|i18n\/)?[\w.-]+$/.test(f) && f !== "manifest.json" && !/^(release-notes|avisos)/.test(f) && fs.existsSync(path.join(dir, f)));
}
async function mezcla(page, dir) {
  const lista = trozos(dir);
  const hay = await page.evaluate(async (l) => { const o = {}; for (const f of l) { try { const r = await fetch("./" + f); if (!r.ok) { o[f] = null; continue; } const d = await crypto.subtle.digest("SHA-1", await r.arrayBuffer()); o[f] = [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join(""); } catch (e) { o[f] = null; } } return o; }, lista).catch(() => null);
  if (!hay) return "trozos ?";
  const faltan = lista.filter((f) => !hay[f]), otros = lista.filter((f) => hay[f] && hay[f] !== sha(fs.readFileSync(path.join(dir, f))));
  return "trozos " + lista.length + (faltan.length ? " FALTAN " + faltan.length + " " + faltan.slice(0, 4).join(",") : "") + (otros.length ? " MEZCLA " + otros.length + " " + otros.slice(0, 4).join(",") : "") + (!faltan.length && !otros.length ? " todos suyos" : "");
}
const PANTALLAS = {
  ayuda: async (page) => { await page.locator(".page-live .ardilla").click({ timeout: 8000 }); await expect(page.locator('[data-sheet="help"]')).toBeVisible({ timeout: 10_000 }); },
  conversor: async (page) => {
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
    const a = page.locator(".settings-push.open");
    await a.locator("button.set-row").filter({ hasText: /Dinero/ }).first().click({ timeout: 8000 });
    await a.locator("button.set-row").filter({ hasText: /Conversor/ }).first().click({ timeout: 8000 });
    await expect(page.getByRole("button", { name: "€ EUR", exact: true }).first()).toBeVisible({ timeout: 10_000 });
  },
  informe: async (page) => {
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
    const fila = page.locator(".set-row", { hasText: "Informe del mes" }).first();
    if (!(await fila.isVisible().catch(() => false))) await page.locator(".settings-push.open button.set-row").filter({ hasText: /Dinero|Datos/ }).first().click({ timeout: 5000 }).catch(() => {});
    await fila.click({ timeout: 8000 });
    await expect(page.locator(".askback.ask-preview img.ask-img")).toBeVisible({ timeout: 10_000 });
  },
};
async function pantallas(page) {
  const o = [];
  for (const [n, f] of Object.entries(PANTALLAS)) {
    try { await page.reload({ timeout: 20_000 }); await listo(page); await f(page); o.push(n + "=si"); } catch (e) { o.push(n + "=NO(" + linea(e).slice(0, 60) + ")"); }
  }
  return o.join(" ");
}
const casos = [];
for (const corte of ["antes", "instala"]) for (const entrada of ["", "index.html"]) {
  for (const de of ["p330", "p343", "p356"]) casos.push({ grupo: "IDA", pasos: [de, "esta"], corte, entrada });
  for (const a of ["p356", "p343", "p330", "p343sw", "p330sw"]) casos.push({ grupo: "VUELTA", pasos: ["p330", "esta", a], corte, entrada });
  for (const a of ["p343", "p330"]) casos.push({ grupo: "CONTROL", pasos: ["p330", "p356", a], corte, entrada });
}
const G = Number(String(process.env.SPEC).replace("g", ""));
casos.forEach((c, i) => {
  if (i % 4 !== G) return;
  const nombre = `${c.grupo} ${c.pasos.join(">")} corte=${c.corte} ./${c.entrada}`;
  test(nombre, async ({ context }) => {
    test.setTimeout(360_000);
    const s = await servidor(), url = s.url + c.entrada, errores = [], di = (...a) => console.log("R|" + nombre + "|" + a.join(" "));
    try {
      s.raiz = R[c.pasos[0]];
      let { page, fallo } = await abre(context, url, errores); if (fallo) throw new Error("BANCO: la primera no abre " + fallo);
      await expect.poll(() => estadoSw(page), { timeout: 25_000 }).toBe("active:activated");
      await page.evaluate(() => { localStorage.setItem("zz_sembrado", "1"); localStorage.setItem("zz_i62_marca", "intacta"); });
      await duerme(3000); await page.close(); await duerme(1000);
      // Centinela puesto con la app cerrada: si una pestana resiembra, desaparece y se ve.
      expect(await enLs(context, s, () => {
        for (const k of ["micartera_v3_exp", "micartera_v3"]) { let v; try { v = JSON.parse(localStorage.getItem(k)); } catch (e) { continue; }
          const g = Array.isArray(v) ? v : v && v.expenses; if (g && g.length) { g.push({ ...g[0], id: "zz-centinela", merchant: "Centinela", amount: 4.44 }); localStorage.setItem(k, JSON.stringify(v)); return k; } }
        return null;
      }), "BANCO: no se pudo poner el centinela").toBeTruthy();
      ({ page, fallo } = await abre(context, url, errores)); if (fallo) throw new Error("BANCO: no reabre " + fallo);
      await duerme(3000);
      const base = await enLs(context, s, leeRetrato);
      expect(base.gastos.some((x) => x.startsWith("Centinela|")), "BANCO: resembrado").toBe(true);
      expect(base.gastos.length).toBe(61);
      di("BASE", "g=" + base.gastos.length, "cuentas=" + base.cuentas.length, "metas=" + base.metas.length, base.claves.join(" "));

      // Pasos intermedios, con red: se deja cada version entera y activada.
      for (let k = 1; k < c.pasos.length - 1; k++) {
        s.v = "1.0." + (k + 1); s.raiz = R[c.pasos[k]]; let n = 0;
        do { await page.close(); await duerme(2000); ({ page, fallo } = await abre(context, url, errores)); n++; if (fallo) throw new Error("con red, a " + c.pasos[k] + " no abre: " + fallo); await expect.poll(() => estadoSw(page), { timeout: 25_000 }).toMatch(/^(waiting,)?active:activated$/); await duerme(3000); } while (await version(page) !== s.v && n < 4);
        di("PREVIO", c.pasos[k], "entra a la apertura", n, "ve", await version(page), "datos", compara(base, await enLs(context, s, leeRetrato)));
        await expect.poll(() => estadoSw(page), { timeout: 25_000 }).toBe("active:activated");
      }

      const destino = c.pasos.at(-1), nv = "1.0." + c.pasos.length, antes = "1.0." + (c.pasos.length - 1);
      const dirDe = (v) => (v === nv ? R[destino] : R[c.pasos[Number(String(v).split(".")[2]) - 1]] || R[destino]);
      s.v = nv; s.raiz = R[destino]; s.swDeEsta = /sw$/.test(destino); s.dadas = []; s.cortadas = [];
      const trasSw = () => { const i = s.dadas.indexOf("/sw.js"); return i >= 0 && s.dadas.slice(i).includes("/index.html"); };
      s.corta = c.corte === "antes" ? (r) => r === "/sw.js" || s.dadas.includes("/index.html") : (r) => r !== "/sw.js" && trasSw();
      await page.reload().catch(() => {}); await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); }).catch(() => {});
      const hecho = () => (c.corte === "antes" ? s.cortadas.includes("/sw.js") : trasSw() && s.cortadas.length > 0);
      for (let k = 0; k < 40 && !hecho(); k++) await duerme(500);
      await duerme(2500);
      di("CORTE", hecho() ? "hecho" : "NO OCURRIO", "dadas=" + s.dadas.length + " sw.js=" + +s.dadas.includes("/sw.js") + " index=" + +s.dadas.includes("/index.html"), "cortadas=" + s.cortadas.length, s.cortadas.slice(0, 4).join(","), "| sw", await estadoSw(page), "|", await cachesDe(page));

      s.corta = () => true; await page.close(); await duerme(2000);
      ({ page, fallo } = await abre(context, url, errores));
      const noAbre = !!fallo;
      if (noAbre) {
        di("SINRED NO ABRE", fallo, JSON.stringify(await queSeVe(page)), "sw", await estadoSw(page), "|", await cachesDe(page));
        await page.screenshot({ path: path.join(SAL, nombre.replace(/[^\w]+/g, "-") + ".png") }).catch(() => {});
      } else {
        const v = await version(page);
        di("SINRED abre", v, v === antes ? "(la de antes)" : v === nv ? "(la nueva)" : "(OTRA)", "sw", await estadoSw(page), await mezcla(page, dirDe(v)));
        di("SINRED pantallas", await pantallas(page));
      }
      di("SINRED datos", compara(base, await enLs(context, s, leeRetrato)));

      s.corta = () => false;
      if (noAbre) {
        let solo = false; try { await page.waitForFunction(() => !document.getElementById("mc-load") && document.querySelector(".botnav"), null, { timeout: 20_000 }); solo = true; } catch (e) {}
        di("VUELVE LA RED sin tocar:", solo ? "abre sola " + await version(page) : "sigue igual " + JSON.stringify(await queSeVe(page)));
      }
      let n = 0, v = "";
      do {
        await page.close(); await duerme(2000); ({ page, fallo } = await abre(context, url, errores)); n++;
        if (fallo) { di("CONRED apertura", n, "NO ABRE", fallo, JSON.stringify(await queSeVe(page))); v = ""; await duerme(5000); continue; }
        await expect.poll(() => estadoSw(page), { timeout: 25_000 }).toMatch(/activated/).catch(() => {});
        await duerme(3000); v = await version(page); di("CONRED apertura", n, "ve", v, "sw", await estadoSw(page));
      } while (v !== nv && n < 4);
      di("CONRED", v === nv ? "entra la nueva a la apertura " + n : "NO ENTRA en 4 aperturas, ve " + v);
      di("CONRED datos", compara(base, await enLs(context, s, leeRetrato)));
      s.corta = () => true; await page.close(); await duerme(2000); ({ page, fallo } = await abre(context, url, errores));
      if (fallo) di("FINAL sinred NO ABRE", fallo, JSON.stringify(await queSeVe(page)), await cachesDe(page));
      else { const w = await version(page); di("FINAL sinred ve", w, await mezcla(page, w === nv ? R[destino] : dirDe(w)), await pantallas(page)); }
      di("FINAL datos", compara(base, await enLs(context, s, leeRetrato)));
      di("ERRORES", [...new Set(errores)].slice(0, 4).join(" ~ ") || "ninguno");
    } finally { await context.close(); await s.cierra(); }
  });
});

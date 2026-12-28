#!/usr/bin/env node
/* Lo ya guardado no se mueve (cuarta tanda, corrección 28/12/2026). autoCategory y resolveCategory
   quedan idénticas a la base 2e56c7034, y los gastos antiguos (sin la marca de los avisos nuevos)
   se leen igual que en la base, también con algo enseñado como «otros» por variante.
   Datos inventados. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createLogicSandbox } from "../scripts/load-pure-logic.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const BASE = "2e56c7034f6fa70113b828c82fbcae4f5e70a32f";
const leer = (p) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");   // en Windows, git saca CRLF
const enBase = (p) => execFileSync("git", ["show", BASE + ":" + p], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
function app(leerF, motor) {
  const orden = JSON.parse(leerF("src/build-order.json"));
  let js = orden.map((f) => leerF("src/modules/" + f)).join("\n");
  js = js.slice(0, js.search(/\nclass ErrorBoundary\b/));
  const sb = createLogicSandbox(); vm.createContext(sb);
  vm.runInContext(js, sb);
  if (motor) {
    vm.runInContext(leer("supabase/functions/_shared/categorias_catalogo.js"), sb);
    vm.runInContext(leer("supabase/functions/_shared/categorias_motor.js"), sb);
  }
  return sb;
}
const funcion = (src, nombre) => { const i = src.indexOf("function " + nombre + "("); assert.ok(i >= 0, nombre); return src.slice(i, src.indexOf("\n}\n", i) + 2); };

let base;
try { base = app(enBase, false); } catch (e) { console.error("no se pudo leer la base " + BASE + ": " + e.message); process.exit(1); }
const ahora = app(leer, true);

let ok = 0, failed = 0;
function t(name, fn) { try { fn(); ok++; console.log("  ✓ " + name); } catch (e) { failed++; console.error("  ✗ " + name + "\n      " + e.message); } }
const ensena = (sb, pares) => { const o = {}; for (const [k, v] of pares) o[sb.catKey(k)] = v; sb.__o = o; vm.runInContext("USER_OVERRIDES = __o", sb); };
console.log("categorias-motor-v4-guardado");

t("autoCategory y resolveCategory son idénticas a la base 2e56c7034", () => {
  const b = enBase("src/modules/00-core.js"), h = leer("src/modules/00-core.js");
  for (const n of ["autoCategory", "resolveCategory", "autoCategoryKw"]) assert.equal(funcion(h, n), funcion(b, n), n);
});

const comercios = ["Vips 5678", "Vips", "CLOUDFLARE 123", "cloudflare", "Decathlon 5678", "Ikea 5678", "Taller Manolo 2", "Forn de Dalt",
  "MERCADONA 5678", "REPSOL E1234", "CAJERO AUTOMATICO", "WALLAPOP ENVIO", "REST. CASA LOLA", "SUMA", "Bizum de Ana", "Bar Pepe", "Desconocido"];
const ensenados = [[], [["Vips 1234", "otros"]], [["cloudflare", "otros"]], [["Cloudflare", "ocio"]], [["Decathlon 1234", "otros"]],
  [["Ikea 1234", "compras"]], [["Vips 5678", "otros"]], [["MERCADONA 1234", "super"]], [["Vips 1234", "otros"], ["Decathlon 1234", "otros"]]];
const cats = ["otros", "", null, "bares", "super", "traspaso", "inversion", "ingreso", "deudas", "bizum"];
const fuentes = ["macrodroid", "native:trade_republic#eabc#t1797000000000#n1", "manual", "ob:sabadell", "ob:trade_republic#dup", "wallet"];

t("gastos antiguos sin marca: misma categoría que en la base al leerlos de la nube", () => {
  let n = 0;
  for (const ens of ensenados) {
    ensena(base, ens); ensena(ahora, ens);
    for (const c of comercios) for (const cat of cats) for (const src of fuentes) for (const ob of [undefined, null]) {
      const fila = { id: "x", fecha: "2026-11-03T10:00:00.000Z", comercio: c, importe: 9.9, cat, source: src };
      if (ob !== undefined) fila.ob_name = ob;
      assert.equal(ahora.expenseFromRow(fila).category, base.expenseFromRow(fila).category, JSON.stringify([ens, c, cat, src]));
      n++;
    }
    for (const c of comercios) for (const cat of cats) {
      assert.equal(ahora.resolveCategory(cat, c), base.resolveCategory(cat, c));
      assert.equal(ahora.autoCategory(c), base.autoCategory(c));
    }
  }
  console.log("      " + n + " filas antiguas comparadas");
});

t("filas del banco con ob_name = comercio (lo que dijo el banco) no cuentan como marca", () => {
  for (const ens of ensenados) {
    ensena(base, ens); ensena(ahora, ens);
    for (const c of comercios) for (const src of ["ob:sabadell", "ob-hist:sabadell", "ob:trade_republic#dup"]) {
      const fila = { id: "x", fecha: "2026-11-03T10:00:00.000Z", comercio: c, importe: 9.9, cat: "otros", source: src, ob_name: c };
      assert.equal(ahora.expenseFromRow(fila).category, base.expenseFromRow(fila).category, JSON.stringify([ens, c, src]));
    }
  }
});

t("aviso nuevo marcado: lo enseñado como «otros» (exacta o variante) se ve «otros»", () => {
  const casos = [[["Vips 1234", "otros"], "Vips 5678"], [["cloudflare", "otros"], "CLOUDFLARE 123"], [["Vips 5678", "otros"], "Vips 5678"], [["Decathlon 1234", "otros"], "Decathlon 5678"]];
  for (const [ens, c] of casos) {
    ensena(ahora, [ens]);
    for (const src of ["macrodroid", "native:trade_republic#eabc#t1797000000000#n1"]) {
      const fila = { id: "x", fecha: "2026-12-20T10:00:00.000Z", comercio: c, importe: 9.9, cat: "otros", source: src, ob_name: c };
      assert.equal(ahora.expenseFromRow(fila).category, "otros", c + " " + src);
    }
    // La misma fila sin marca (guardada antes) se lee como la base.
    ensena(base, [ens]);
    const vieja = { id: "x", fecha: "2026-11-03T10:00:00.000Z", comercio: c, importe: 9.9, cat: "otros", source: "macrodroid" };
    assert.equal(ahora.expenseFromRow(vieja).category, base.expenseFromRow(vieja).category, c + " vieja");
  }
  // Si él ya no lo enseña como «otros», la marca no manda: se lee como siempre.
  ensena(ahora, [["Vips 1234", "ocio"]]); ensena(base, [["Vips 1234", "ocio"]]);
  const f = { id: "x", fecha: "2026-12-20T10:00:00.000Z", comercio: "Vips 5678", importe: 9.9, cat: "otros", source: "macrodroid", ob_name: "Vips 5678" };
  assert.equal(ahora.expenseFromRow(f).category, base.expenseFromRow(f).category);
  // Una categoría guardada distinta de «otros» no cambia aunque haya marca.
  ensena(ahora, [["Vips 1234", "otros"]]);
  assert.equal(ahora.expenseFromRow(Object.assign({}, f, { cat: "ocio" })).category, "ocio");
});

t("el servidor marca solo el aviso nuevo guardado como «otros» enseñado", () => {
  const ingest = leer("supabase/functions/ingest/index.ts");
  assert.match(ingest, /if \(aprendida === "otros" && !obName\) filaMarcaOtros = true;/);
  assert.match(ingest, /else if \(filaMarcaOtros\) fila\.ob_name = comercio;/);
});

console.log("categorias-motor-v4-guardado: " + ok + " ok, " + failed + " fallos");
if (failed) process.exit(1);

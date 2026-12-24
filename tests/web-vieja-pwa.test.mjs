#!/usr/bin/env node
/* La web con la ventana abierta se entera de que hay versión nueva (orden 82, 23/12/2026).
   Ejecuta el bloque REAL del service worker con un registro de mentira. Sale de src/ y no de public/index.html:
   con la página sellada en el disco no quedan los comentarios que lo delimitan, y caía sin probar nada (24/12/2026).
   Lo que se ve en pantalla lo prueba e2e/web-version-nueva.spec.mjs. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const boot = fs.readFileSync(path.join(root, "src", "modules", "12-boot.js"), "utf8");
const desde = boot.indexOf("if('serviceWorker' in navigator");
const hasta = boot.indexOf("/* PINTAR EL SPLASH ANTES DE MONTAR");
assert.ok(desde > 0 && hasta > desde, "no se encontró el bloque del service worker en src/modules/12-boot.js");
const bloque = boot.slice(desde, hasta);
const MIN = 60_000;

async function ta(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); }
  catch (e) { console.error(`  ✗ ${name}`); throw e; }
}
const respira = () => new Promise((ok) => setImmediate(ok));

async function pagina({ nativo = false, controlada = true, esperando = null } = {}) {
  const w = { ahora: 1_800_000_000_000, miradas: 0, recargas: 0, avisos: 0, registros: 0, sinRed: false, oyentes: {}, alControlar: null };
  const reg = {
    active: { state: "activated" }, waiting: esperando, installing: null, alEncontrar: null,
    addEventListener(ev, fn) { if (ev === "updatefound") this.alEncontrar = fn; },
    update() { w.miradas++; return w.sinRed ? Promise.reject(new TypeError("Failed to fetch")) : Promise.resolve(reg); },
  };
  w.reg = reg;
  // Una versión nueva instalada que se queda esperando, como la deja el navegador.
  w.publica = () => {
    const nw = { state: "installing", mensajes: [], postMessage(m) { this.mensajes.push(m); }, addEventListener(_e, fn) { this.cambia = fn; } };
    reg.installing = nw; reg.alEncontrar();
    nw.state = "installed"; reg.installing = null; reg.waiting = nw; nw.cambia();
    return nw;
  };
  const caja = {
    Math, Promise, _mcNative: nativo, Date: { now: () => w.ahora },
    CustomEvent: function (tipo) { this.type = tipo; },
    location: { protocol: "https:", reload: () => { w.recargas++; } },
    addEventListener: (ev, fn) => { w.oyentes[ev] = fn; },
    dispatchEvent: (e) => { if (e.type === "mc-sw-update") w.avisos++; },
    navigator: { serviceWorker: {
      controller: controlada ? {} : null,
      addEventListener: (_e, fn) => { w.alControlar = fn; },
      register: () => { w.registros++; return Promise.resolve(reg); },
    } },
  };
  caja.window = caja;
  vm.runInNewContext(bloque, caja, { filename: "index:sw" });
  if (w.oyentes.load) { w.oyentes.load(); await respira(); }
  w.mira = caja._mcCheckSwUpdate; w.aplica = caja.__mcApplyUpdate;
  return w;
}

console.log("web-vieja-pwa");

await ta("con la ventana abierta pregunta cada media hora y no más", async () => {
  const w = await pagina();
  assert.equal(typeof w.mira, "function", "la web no tiene cómo preguntar por una versión nueva");
  assert.equal(w.mira(), false);
  assert.equal(w.miradas, 0, "recién cargada ya ha mirado el navegador");
  w.ahora += 10 * MIN; w.mira();
  assert.equal(w.miradas, 0, "volver a primer plano a los 10 min no pregunta");
  w.ahora += 20 * MIN; w.mira(); w.mira();
  assert.equal(w.miradas, 1);
  w.ahora += 30 * MIN - 5; w.mira();
  assert.equal(w.miradas, 2, "el tic de 30 min no se salta por unos milisegundos");
});

await ta("versión nueva: un solo aviso, sin recargar hasta que se toca", async () => {
  const w = await pagina();
  w.ahora += 31 * MIN; w.mira();
  const nw = w.publica();
  assert.equal(w.avisos, 1);
  assert.equal(w.mira(), true);
  w.ahora += 31 * MIN; assert.equal(w.mira(), true);
  assert.equal(w.avisos, 1, "el aviso no se repite cada media hora");
  w.alControlar(); assert.equal(w.recargas, 0, "otra pestaña la activa: esta no se recarga sola");
  w.aplica(); assert.deepEqual(nw.mensajes, ["skipWaiting"]);
  assert.equal(w.recargas, 0);
  w.alControlar(); w.alControlar(); assert.equal(w.recargas, 1);
});

await ta("abierta desde la primera visita también se entera", async () => {
  const w = await pagina({ controlada: false });
  w.publica(); assert.equal(w.avisos, 0, "la primera instalación no es una versión nueva");
  const v = await pagina({ controlada: false });
  v.ahora += 31 * MIN; v.mira(); v.publica();
  assert.equal(v.avisos, 1);
});

await ta("cargada sin control y con una ya esperando: avisa en el siguiente turno", async () => {
  const w = await pagina({ controlada: false, esperando: { state: "installed" } });
  assert.equal(w.avisos, 0);
  w.ahora += 31 * MIN; assert.equal(w.mira(), true);
  assert.equal(w.avisos, 1);
});

await ta("sin red: ni error ni aviso, y se reintenta al volver sin esperar otra media hora", async () => {
  const w = await pagina(); const sueltos = []; const oye = (e) => sueltos.push(e);
  process.on("unhandledRejection", oye);
  w.sinRed = true; w.ahora += 31 * MIN;
  assert.equal(w.mira(), false); await respira(); await respira();
  process.off("unhandledRejection", oye);
  assert.deepEqual(sueltos, []); assert.equal(w.avisos, 0); assert.equal(w.recargas, 0);
  w.sinRed = false; w.ahora += 1000; w.mira();
  assert.equal(w.miradas, 2);
});

await ta("en la APK no cambia nada: ni registro ni pregunta", async () => {
  const w = await pagina({ nativo: true });
  assert.equal(w.mira, undefined); assert.equal(w.aplica, undefined);
  assert.equal(w.registros, 0); assert.equal(w.miradas, 0);
});

console.log("web-vieja-pwa: OK");

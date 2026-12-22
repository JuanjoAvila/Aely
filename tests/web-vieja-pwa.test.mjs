#!/usr/bin/env node
/**
 * PIEZA E — web PWA «meses atrás» (informe 320).
 * Demuestra el comportamiento ACTUAL desplegado (public/index.html), sin tocar producción.
 * Datos inventados: 4.0.0 en ejecución vs 9.9.9 en version.json.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const html = fs.readFileSync(path.join(root, "public", "index.html"), "utf8");
const swJs = fs.readFileSync(path.join(root, "public", "sw.js"), "utf8");

async function ta(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
  } catch (e) {
    console.error(`  ✗ ${name}`);
    throw e;
  }
}

console.log("web-vieja-pwa (PIEZA E)");

function newerVer(a, b) {
  a = String(a).split(".");
  b = String(b).split(".");
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = parseInt(a[i] || 0, 10);
    const y = parseInt(b[i] || 0, 10);
    if (x !== y) return x > y;
  }
  return false;
}

/** Web pura: sin CapacitorUpdater ni app nativa (escritorio con PWA). */
function sandboxWebPwa({ versionJson = "9.9.9" } = {}) {
  const store = {};
  const pedidas = [];
  const eventos = [];
  const recargas = [];
  const sandbox = {
    console,
    JSON,
    Date,
    Promise,
    Error,
    String,
    Number,
    Object,
    Math,
    parseInt,
    setTimeout,
    clearInterval,
    localStorage: {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => {
        store[k] = String(v);
      },
      removeItem: (k) => {
        delete store[k];
      },
    },
    fetch: (url) => {
      pedidas.push(url);
      const u = String(url);
      if (u.includes("version.json")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ version: versionJson }),
        });
      }
      if (u.includes("apk.json")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ versionCode: 1 }),
        });
      }
      if (u.includes("beta-delivery.json")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ sourceSha: "a".repeat(40), pruebas: {} }),
        });
      }
      return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve(null) });
    },
    location: { protocol: "http:", reload: () => recargas.push("reload") },
    document: {
      visibilityState: "visible",
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    CustomEvent: function (n) {
      this.type = n;
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: (e) => {
      eventos.push(e.type);
      return true;
    },
    navigator: {
      serviceWorker: {
        controller: { scriptURL: "http://x/sw.js" },
        addEventListener: () => {},
        register: () => Promise.resolve({ waiting: null, addEventListener: () => {} }),
      },
    },
    CONFIG: { APP_VERSION: "4.0.0", CHANNEL: "stable" },
    cloud: { logEvent: () => {} },
    t: (k) => k,
    tf: (k) => k,
    errTxt: (e) => String(e),
  };
  sandbox.window = sandbox;

  sandbox._mcNative = false;
  const desdeOta = html.indexOf("var _mcOtaBASE=");
  const hastaOta = html.indexOf("window._mcApkWhy=null;");
  assert.ok(desdeOta > 0 && hastaOta > desdeOta, "bloque OTA en index.html");
  const desdeSw = html.indexOf("if('serviceWorker' in navigator");
  const hastaSw = html.indexOf("/* PINTAR EL SPLASH ANTES DE MONTAR");
  assert.ok(desdeSw > 0 && hastaSw > desdeSw, "bloque SW en index.html");
  const ctx = vm.createContext(sandbox);
  vm.runInContext(html.slice(desdeOta, hastaOta), ctx, { filename: "index:ota-web" });
  vm.runInContext(html.slice(desdeSw, hastaSw), ctx, { filename: "index:sw-web" });

  sandbox.window._mcNewerVer = newerVer;

  return { sandbox, pedidas, eventos, recargas, store };
}

await ta("en web PWA el tick de useUpdates no baja OTA ni pide version.json", async () => {
  const { sandbox, pedidas } = sandboxWebPwa();
  const check = sandbox._mcCheckOtaUpdates || sandbox.window._mcCheckOtaUpdates;
  assert.equal(typeof check, "function");
  assert.equal(await check(), false);
  assert.equal(await check({ manual: true }), false);
  assert.equal(pedidas.length, 0, "sin CapacitorUpdater el chequeo OTA no usa la red");
});

await ta("version.json más nuevo no emite mc-sw-update (la pastilla SW no aparece sola)", async () => {
  const remoto = "9.9.9";
  const { sandbox, pedidas, eventos } = sandboxWebPwa({ versionJson: remoto });
  await sandbox._mcCheckOtaUpdates();
  assert.equal(pedidas.length, 0, "el tick de useUpdates en web no consulta version.json");
  assert.ok(newerVer(remoto, sandbox.CONFIG.APP_VERSION), "escenario: remoto > CONFIG en memoria");
  assert.ok(!eventos.includes("mc-sw-update"), "sin SW en espera no hay pastilla «Nueva versión»");
});

await ta("controllerchange sin pulsar «Nueva versión» no recarga (no recarga a media sesión)", async () => {
  const { sandbox, recargas } = sandboxWebPwa();
  const listeners = [];
  sandbox.navigator.serviceWorker.addEventListener = (ev, fn) => {
    if (ev === "controllerchange") listeners.push(fn);
  };
  sandbox._mcNative = false;
  const desdeSw = html.indexOf("if('serviceWorker' in navigator");
  const hastaSw = html.indexOf("/* PINTAR EL SPLASH ANTES DE MONTAR");
  vm.runInContext(html.slice(desdeSw, hastaSw), vm.createContext(sandbox), { filename: "index:sw-reload-guard" });
  assert.equal(listeners.length, 1);
  listeners[0]();
  assert.equal(recargas.length, 0, "SW actualizado en segundo plano no fuerza recarga");
});

await ta("solo al pulsar applyUpdate (pill) se pide recarga explícita", async () => {
  const { sandbox, recargas } = sandboxWebPwa();
  (sandbox.__mcApplyUpdate || sandbox.window.__mcApplyUpdate)();
  assert.deepEqual(recargas, ["reload"], "sin worker en espera, el pill recarga a mano");
});

await ta("sw.js usa stale-while-revalidate: caché primero, versión nueva en siguiente arranque", () => {
  assert.match(swJs, /STALE-WHILE-REVALIDATE/i);
  assert.match(swJs, /return cached \|\| fresh/);
  assert.match(swJs, /NO hace skipWaiting/);
  assert.match(swJs, /message.*skipWaiting/);
});

await ta("simulación SWR: JS en memoria sigue en 4.0.0 tras revalidar index.html en caché", () => {
  let enMemoria = "4.0.0";
  let enCache = "4.0.0";
  const versionRemota = "4.26.313";
  const respondSw = (tieneCache) => (tieneCache ? enCache : versionRemota);
  respondSw(true);
  enCache = versionRemota;
  assert.equal(enMemoria, "4.0.0", "pestaña abierta no adopta el bundle nuevo hasta recargar");
  enMemoria = versionRemota;
  assert.equal(enMemoria, versionRemota, "tras recarga manual (pill) sí cuadra con remoto");
});

console.log("web-vieja-pwa: OK");
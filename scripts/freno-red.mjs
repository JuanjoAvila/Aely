/* FRENO DE RED: ninguna prueba puede salir de este PC (orden 287, 26/12/2026).

   En WebKit, con el service worker mandando, `context.route` no intercepta y las peticiones salían a la
   red REAL, o sea, a la nube. Simular con `route` no basta: el navegador arranca SIEMPRE detrás de un
   proxy de este proceso que niega y apunta todo lo que no sea 127.0.0.1 o localhost. Lo que `route`
   contesta no llega a la red, así que sigue igual.

   - Todo arranque de navegador pasa por `conFreno()`; los `playwright*.config*`, además, por
     `frenoRed()` en `use.proxy` (contextos y `request`). Lo vigila tests/freno-red.test.mjs.
   - Si algo intenta salir: dentro de Playwright falla la prueba en curso, y el informe (export por
     defecto) deja la pasada en rojo aunque un reintento salga limpio. En un guion suelto, EXIT 1.
   - La dirección se dice sin usuario, parámetros, ancla ni trozos largos (podrían ser pases).
   - No cubre lo que sale desde Node (`fetch`, `http`): esto frena navegadores. */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

/* `<-loopback>` quita la excepción de serie de Chromium (todo 127.x): «este PC» son solo esos dos
   nombres, y así 127.0.0.2 sirve en las pruebas para hacer de «fuera» sin salir de la máquina. */
const ESTE_PC = "<-loopback>,127.0.0.1,localhost";
const g = (globalThis.__mcFrenoRed ||= { proxy: null, oyentes: new Set(), salidas: [] });
/* La app pide estas dos en casi cada arranque (la versión publicada y el cambio de divisa): lecturas
   públicas que no llevan datos. Se NIEGAN como todo lo demás, pero no hacen fallar la prueba: sin esto
   la suite entera sería roja. El informe dice cuántas van. No se añade ninguna que escriba o lea datos
   de alguien (la nube, el banco): la lista la fija tests/freno-red.test.mjs. */
export const NEGADAS_SIN_FALLAR = ["juanjoavila.github.io:443", "api.frankfurter.dev:443"];
// El proceso principal fija el fichero y los workers lo heredan.
const LOG = (process.env.MC_FRENO_LOG ||= path.join(os.tmpdir(), "mc-freno-red-" + process.pid + ".log"));

export function direccion(metodo, url) {
  if (metodo === "CONNECT") return "CONNECT " + url.replace(/^.*@/, "");
  try {
    const u = new URL(url);
    return metodo + " " + u.protocol + "//" + u.host + u.pathname.split("/").map((t) => (t.length > 24 ? "…" : t)).join("/");
  } catch (e) { return metodo + " (dirección ilegible)"; }
}

function anota(metodo, url) {
  const que = direccion(metodo, url);
  if (g.oyentes.size) { for (const o of g.oyentes) o.push(que); return; }
  if (metodo === "CONNECT" && NEGADAS_SIN_FALLAR.includes(url)) { fs.appendFileSync(LOG, "~" + que + "\n"); return; }
  const aviso = "FRENO DE RED: se intentó salir de este PC → " + que;
  g.salidas.push(que);
  fs.appendFileSync(LOG, que + "\n");
  // Un error sin capturar en el worker hace fallar la prueba en curso sin tocar ningún spec.
  if (process.env.TEST_WORKER_INDEX !== undefined) setImmediate(() => { throw new Error(aviso); });
  else console.error(aviso);
}

function arranca() {
  const servidor = http.createServer((req, res) => {
    anota(req.method, req.url);
    res.writeHead(403, { connection: "close" });
    res.end("freno de red");
  });
  const niega = (req, socket) => {
    socket.on("error", () => {});
    anota(req.method, req.url);
    socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
  };
  servidor.on("connect", niega);
  servidor.on("upgrade", niega);
  // Sin `unref` un guion suelto no terminaría nunca.
  servidor.on("connection", (s) => { s.on("error", () => {}); s.unref(); });
  process.on("exit", () => { if (g.salidas.length && process.env.TEST_WORKER_INDEX === undefined) process.exitCode = 1; });
  return new Promise((ok, mal) => {
    servidor.once("error", mal);
    servidor.listen(0, "127.0.0.1", () => { servidor.unref(); ok("http://127.0.0.1:" + servidor.address().port); });
  });
}

export async function frenoRed() {
  g.proxy ||= arranca();
  return { server: await g.proxy, bypass: ESTE_PC };
}

export async function conFreno(opciones = {}) {
  return { ...opciones, proxy: await frenoRed() };
}

/** Solo para e2e/freno-red.spec.mjs, que intenta salir a propósito: recoge en vez de hacer fallar. */
export function escuchaFreno() {
  const salidas = [];
  g.oyentes.add(salidas);
  return { salidas, cierra: () => (g.oyentes.delete(salidas), salidas) };
}

/** Informe de Playwright: la pasada es roja si algo intentó salir, también si el reintento fue limpio. */
export default class InformeFrenoRed {
  onEnd() {
    let lineas = [];
    try { lineas = fs.readFileSync(LOG, "utf8").split("\n").filter(Boolean); fs.rmSync(LOG, { force: true }); }
    catch (e) { if (e.code !== "ENOENT") throw e; }
    const conocidas = lineas.filter((l) => l[0] === "~"), malas = lineas.filter((l) => l[0] !== "~");
    const cuenta = (ls) => [...new Set(ls)].map((l) => l.replace(/^~/, "") + " (" + ls.filter((x) => x === l).length + ")").join("\n  ");
    if (conocidas.length) console.log("\nFreno de red: negadas sin fallar (la app las pide sola):\n  " + cuenta(conocidas));
    if (!malas.length) return;
    console.log("\nFRENO DE RED: " + malas.length + " intento(s) de salir de este PC:\n  " + cuenta(malas));
    return { status: "failed" };
  }
  printsToStdio() { return false; }
}

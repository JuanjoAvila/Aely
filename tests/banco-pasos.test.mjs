#!/usr/bin/env node
/**
 * LOS PASOS DE CAIXABANK E IMAGIN (26/12/2026): a quién le salen y qué dicen. Lo que se toca va en e2e/banco-pasos.spec.mjs.
 *  · solo esos dos bancos y solo con un navegador de móvil: con «Sitio para ordenador» ya puesto dice ser un ordenador y no sale;
 *  · en los tres idiomas, diez líneas como mucho; en iPhone va primero el ordenador y su menú se dice que no está probado;
 *  · nadie abre el permiso de un banco sin pasar por la puerta.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createLogicSandbox, extractPureLogicSource } from "../scripts/load-pure-logic.mjs";

const lee = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
const cli = createLogicSandbox();
vm.runInNewContext(extractPureLogicSource(lee("public/index.html")), cli, { filename: "pure-logic" });
vm.runInContext("globalThis.__LANG=LANG;globalThis.__idioma=function(l){CURLANG=l;};", cli);
for (const l of ["en", "ca"]) Object.assign(cli.__LANG[l] = cli.__LANG[l] || {}, JSON.parse(lee("public/i18n/" + l + ".json")));
Object.assign(cli.__LANG.es, JSON.parse(lee("public/i18n/es.json")));

const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const ORDENADOR = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const pide = cli.bancoPideOrdenador;
for (const b of ["CaixaBank", "imagin", "Imagin"]) {
  assert.equal(pide(b, ANDROID), true, b + " en Android");
  assert.equal(pide(b, IPHONE), true, b + " en iPhone");
  assert.equal(pide(b, ORDENADOR), false, b + " en un ordenador o con «Sitio para ordenador»");
}
for (const b of ["Banco de Sabadell", "BBVA", "ING", "Revolut", "Trade Republic", "Caixa Popular", "Caja Rural", "", null]) assert.equal(pide(b, ANDROID), false, "no con " + b);

// La pieza, con un React de mentira que solo guarda el árbol.
cli.React = { Fragment: "f", createElement: (t, p, ...h) => typeof t === "function" ? t(p || {}) : { t, p: p || {}, h: h.flat(9).filter((x) => x != null && x !== false) } };
vm.runInContext(lee("src/lazy/banco-pasos.js"), cli, { filename: "banco-pasos" });
const busca = (n, f, out = []) => { if (n && n.t) { if (f(n)) out.push(n); n.h.forEach((x) => busca(x, f, out)); } return out; };
const texto = (n) => n && n.t ? n.h.map(texto).join(" ") : String(n ?? "");
const caminos = (o) => busca(o.nodo, (n) => n.p["data-camino"]).map((n) => n.p["data-camino"]).join();
for (const lang of ["es", "en", "ca"]) {
  cli.__idioma(lang);
  for (const ios of [false, true]) {
    const o = cli.bancoPasosHoja("imagin", ios), todo = [o.title, o.sub, o.ok, o.cancel, texto(o.nodo)].join(" ");
    const lineas = 2 + busca(o.nodo, (n) => n.t === "b" || n.t === "p" || n.t === "li").length;
    assert.ok(lineas <= 10, lang + ": " + lineas + " líneas");
    assert.ok(!/\{|bkp_|undefined/.test(todo), lang + ": sin huecos ni claves a la vista: " + todo);
    assert.ok(!/CaixaBank/.test(todo) && /imagin/.test(todo), "nombra al banco que se toca");
    assert.ok(o.title && o.sub && o.ok && o.cancel);
    assert.equal(caminos(o), ios ? "ordenador,movil" : "movil,ordenador");
    assert.equal(busca(o.nodo, (n) => n.t === "svg").length, ios ? 0 : 1, "el dibujo es el menú de Android: en iPhone no pinta nada");
    // El dibujo y el paso dicen lo mismo, letra por letra: es lo que se busca en el menú.
    if (!ios) assert.ok(texto(busca(o.nodo, (n) => n.t === "ol")[0]).includes(texto(busca(o.nodo, (n) => n.t === "text")[0])), lang + ": mismo rótulo");
  }
}
cli.__idioma("es");
assert.match(texto(cli.bancoPasosHoja("CaixaBank", true).nodo), /aún no lo hemos comprobado/);
// Lo que falla es volver con el enlace de la app: se dice en los tres idiomas (visto en un Android, 26/12).
for (const [l, r] of [["es", /sin usar el enlace de la app/], ["en", /without using the app’s link/], ["ca", /sense fer servir l’enllaç de l’app/]]) {
  cli.__idioma(l); assert.match(texto(cli.bancoPasosHoja("CaixaBank", false).nodo), r);
}

// Los dos sitios que abren un banco pasan por la puerta, y nadie llama a lo de detrás por su cuenta.
const m10 = lee("src/modules/10-app-components.js"), m11 = lee("src/modules/11-app-main.js");
assert.match(m10, /bancoConPasos\(name,function\(\)\{ conecta\(name,country\); \}\)/);
assert.match(m11, /bancoConPasos\(aspsp,function\(\)\{ reconecta\(aspsp\); \}\)/);
assert.equal(m10.split("conecta(name").length - 1, 1);
assert.equal(m11.split("reconecta(aspsp)").length - 1, 1);
console.log("banco-pasos: OK");
